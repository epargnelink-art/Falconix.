// Falconix scene segmenter
export const MAX_SEGMENT_CHARS = 900;
export const MAX_MARKED_SCENE_CHARS = 2500;
export const WORDS_PER_MINUTE = 150;

const MARKER = /^[ \t]*---[ \t]*$/;
const isMarker = (line: string) => MARKER.test(line.replace(/\r$/, ""));

// Splits by length WITHOUT changing a single character.
// Guarantee: segments.join("") === text, otherwise it throws.
function splitByLength(text: string, max: number): string[] {
  const tokens = text.match(/[^.!?]+[.!?]*|[.!?]+/g) ?? [];
  const segs: string[] = [];
  let cur = "";
  for (const tok of tokens) {
    if (tok.length > max) {
      if (cur.trim()) {
        segs.push(cur);
        cur = "";
      }
      let rest = tok;
      while (rest.length > max) {
        let cut = rest.lastIndexOf(" ", max);
        if (cut < max * 0.5) cut = max;
        segs.push(cur + rest.slice(0, cut));
        cur = "";
        rest = rest.slice(cut);
      }
      cur += rest;
      continue;
    }
    if (cur.length + tok.length > max && cur.trim()) {
      segs.push(cur);
      cur = "";
    }
    cur += tok;
  }
  if (cur) {
    if (cur.trim() || segs.length === 0) segs.push(cur);
    else segs[segs.length - 1] += cur;
  }
  if (segs.join("") !== text) throw new Error("Segmentation would change the lesson text. Production stopped.");
  return segs.filter((s) => s.trim().length > 0);
}

// A line containing only --- ends a scene. Without markers, scenes are cut by length.
export function splitIntoSegments(text: string, max = MAX_SEGMENT_CHARS): string[] {
  const lines = text.split("\n");
  const parts: string[] = [];
  let cur: string[] = [];
  let hasMarker = false;
  for (const line of lines) {
    if (isMarker(line)) {
      hasMarker = true;
      parts.push(cur.join("\n"));
      cur = [];
    } else {
      cur.push(line);
    }
  }
  parts.push(cur.join("\n"));
  if (!hasMarker) return splitByLength(text, max);

  const out: string[] = [];
  for (const p of parts) {
    const t = p.trim();
    if (!t) continue;
    if (t.length <= MAX_MARKED_SCENE_CHARS) out.push(t);
    else out.push(...splitByLength(t, max));
  }
  const norm = (s: string) => s.replace(/\s+/g, " ").trim();
  const original = norm(lines.filter((l) => !isMarker(l)).join(" "));
  if (norm(out.join(" ")) !== original) throw new Error("Segmentation would change the lesson text. Production stopped.");
  return out;
}

export function estimateDuration(text: string, targetMin: number) {
  const clean = text.split("\n").filter((l) => !isMarker(l)).join("\n");
  const words = (clean.match(/\S+/g) ?? []).length;
  const minutes = words / WORDS_PER_MINUTE;
  const lo = Math.round(targetMin * 0.75 * WORDS_PER_MINUTE);
  const hi = Math.round(targetMin * 1.25 * WORDS_PER_MINUTE);
  const state: "ok" | "short" | "long" = words < lo ? "short" : words > hi ? "long" : "ok";
  const base = `Your text has ${words} words, about ${minutes.toFixed(1)} minutes of narration at a normal speaking pace.`;
  const message =
    state === "ok"
      ? `${base} That fits a ${targetMin}-minute video.`
      : state === "short"
      ? `${base} A ${targetMin}-minute video usually needs about ${lo} to ${hi} words, so yours is short. Nothing will be added; the video will simply be shorter.`
      : `${base} A ${targetMin}-minute video usually needs about ${lo} to ${hi} words, so yours is long. Nothing will be cut; the video will simply be longer.`;
  return { words, minutes, state, message };
}

// Only removes markdown symbols so they are not read aloud. Words are untouched.
export function toSpeech(narration: string) {
  return narration
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\[\[count:\d+\]\]\s*/g, "")
    .replace(/(\*\*|__|\*|`)/g, "")
    .trim();
}
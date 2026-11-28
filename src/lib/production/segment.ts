export const MAX_SEGMENT_CHARS = 900;
export const WORDS_PER_MINUTE = 150;

// Splits the lesson into narration segments WITHOUT changing a single character.
// Guarantee: segments.join("") === text, otherwise it throws.
export function splitIntoSegments(text: string, max = MAX_SEGMENT_CHARS): string[] {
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

export function estimateDuration(text: string, targetMin: number) {
  const words = (text.match(/\S+/g) ?? []).length;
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
    .replace(/(\*\*|__|\*|`)/g, "")
    .trim();
}

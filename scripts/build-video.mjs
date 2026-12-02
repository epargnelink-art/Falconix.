import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const E = process.env;
const VERTICAL = E.FORMAT === "vertical";
const W = VERTICAL ? 1080 : 1920;
const H = VERTICAL ? 1920 : 1080;
const API = E.SUPABASE_URL;
const KEY = E.SUPABASE_SERVICE_ROLE_KEY;
const hdr = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const dir = "work";
mkdirSync(dir, { recursive: true });

const DEFAULTS = {
  zoom: { enabled: true, amount: 0.12, alternate: true, onBoard: false },
  crossfade: { enabled: true, seconds: 0.4, transitions: ["fade", "slideleft", "circleopen", "wipeleft", "smoothright", "zoomin"] },
  counter: { enabled: false, secondsPerNumber: 0.5, heightFrac: 0.34, centerY: 0.3 },
  subtitles: {
    enabled: true,
    onAvatar: true,
    english: "#0A0585",
    french: "#E00000",
    bar: "#FFEB00",
    barOpacity: 0.92,
    font: "DejaVu Sans",
    fontSize: null,
    maxChars: null,
    englishScale: 1.12,
    centerPanelAlpha: 1.6,
  },
};
function merge(a, b) {
  const o = { ...a };
  for (const k of Object.keys(b || {})) {
    o[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) ? merge(a[k] || {}, b[k]) : b[k];
  }
  return o;
}
let userSettings = {};
try {
  userSettings = JSON.parse(E.BUILD_SETTINGS || "{}");
} catch {
  console.warn("BUILD_SETTINGS is not valid JSON, using defaults.");
}
const S = merge(DEFAULTS, userSettings);

async function rest(path, init = {}) {
  const r = await fetch(`${API}/rest/v1/${path}`, { ...init, headers: { ...hdr, "Content-Type": "application/json", ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`Supabase ${path}: ${r.status} ${await r.text()}`);
  return r.status === 204 ? null : r.json();
}

async function download(bucket, path, out) {
  const enc = path.split("/").map(encodeURIComponent).join("/");
  const r = await fetch(`${API}/storage/v1/object/${bucket}/${enc}`, { headers: hdr });
  if (!r.ok) throw new Error(`Download ${bucket}/${path}: ${r.status}`);
  writeFileSync(out, Buffer.from(await r.arrayBuffer()));
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit" });
  if (r.status !== 0) throw new Error(`${cmd} failed`);
}

function probe(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file], { encoding: "utf8" });
  const d = parseFloat(r.stdout);
  if (!(d > 0)) throw new Error(`Could not read the duration of ${file}`);
  return d;
}

const fit = `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black,setsar=1`;
const cover = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`;
const enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-ar", "44100", "-ac", "2"];

async function brandAsset(role) {
  const rows = await rest(`brand_assets?select=storage_path,metadata&metadata->>role=eq.${role}`);
  if (!rows.length) return null;
  const out = `${dir}/${role}`;
  await download(rows[0].metadata?.bucket ?? "branding", rows[0].storage_path, out);
  return out;
}

function stillClip(img, out, seconds) {
  run("ffmpeg", ["-y", "-loop", "1", "-t", String(seconds), "-i", img, "-f", "lavfi", "-t", String(seconds), "-i", "anullsrc=r=44100:cl=stereo", "-vf", fit, "-shortest", ...enc, out]);
}

const FS = S.subtitles.fontSize ?? Math.round(H * (VERTICAL ? 0.03 : 0.042));
const BAR_H = Math.round(FS * 3.1);
const MAX_CHARS = S.subtitles.maxChars ?? (VERTICAL ? 55 : 90);

function assColor(hex) {
  const h = hex.replace("#", "").padStart(6, "0");
  return `&H${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}&`;
}

function assTime(t) {
  const cs = Math.round(t * 100);
  const h = Math.floor(cs / 360000);
  const m = Math.floor(cs / 6000) % 60;
  const s = Math.floor(cs / 100) % 60;
  const c = cs % 100;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(c).padStart(2, "0")}`;
}

function words(text) {
  const out = [];
  let cur = "";
  let en = false;
  let curEn = false;
  const push = () => {
    if (cur) out.push({ t: cur, en: curEn });
    cur = "";
  };
  for (const ch of text) {
    if (ch === '"') { en = !en; continue; }
    if ("\u201C\u00AB".includes(ch)) { en = true; continue; }
    if ("\u201D\u00BB".includes(ch)) { en = false; continue; }
    if (/\s/.test(ch)) { push(); continue; }
    if (!cur) curEn = en;
    cur += ch;
  }
  push();
  return out;
}

function chunks(ws, maxChars) {
  const res = [];
  let cur = [];
  let len = 0;
  const flush = () => {
    if (cur.length) res.push(cur);
    cur = [];
    len = 0;
  };
  for (const w of ws) {
    if (len && len + 1 + w.t.length > maxChars) flush();
    cur.push(w);
    len += (len ? 1 : 0) + w.t.length;
    if (len >= 18 && /[.!?\u2026]$/.test(w.t)) flush();
  }
  flush();
  return res;
}

function cleanText(t) {
  return String(t || "")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\[\[count:\d+\]\]\s*/g, "")
    .replace(/(\*\*|__|\*|`)/g, "");
}

function findCounter(text) {
  const raw = String(text || "").replace(/^\s{0,3}#{1,6}\s+/gm, "").replace(/^\s*[-*]\s+/gm, "").replace(/(\*\*|__|\*|`)/g, "");
  const m = raw.match(/\[\[count:(\d+)\]\]/);
  if (!m) return null;
  const n = Number(m[1]);
  if (n < 2 || n > 10) throw new Error(`Invalid marker [[count:${n}]]. Use a number from 2 to 10.`);
  const before = raw.slice(0, m.index).replace(/\[\[count:\d+\]\]\s*/g, "");
  const total = raw.replace(/\[\[count:\d+\]\]\s*/g, "").length || 1;
  return { n, frac: Math.min(1, before.length / total) };
}

const numberFiles = {};
async function numberAsset(k) {
  if (!numberFiles[k]) {
    numberFiles[k] = await brandAsset(`xom_number_${k}`);
    if (!numberFiles[k]) throw new Error(`The asset xom_number_${k} is not registered.`);
  }
  return numberFiles[k];
}

function addCounter(inFile, outFile, files, start) {
  const per = Number(S.counter.secondsPerNumber);
  const hn = Math.round(H * Number(S.counter.heightFrac));
  const cy = Math.round(H * Number(S.counter.centerY));
  const m = 70;
  const inputs = [];
  const fc = [];
  let last = "[0:v]";
  files.forEach((f, j) => {
    const t0 = start + j * per;
    const k = j + 1;
    inputs.push("-framerate", "30", "-loop", "1", "-t", String(per), "-i", f);
    fc.push(
      `[${k}:v]format=rgba,scale=-2:${hn},pad=iw+${2 * m}:ih+${2 * m}:${m}:${m}:color=black@0,split[a${k}][b${k}]`,
      `[b${k}]colorchannelmixer=rr=0:gg=0:bb=0:aa=0.6,gblur=sigma=30[g${k}]`,
      `[g${k}][a${k}]overlay=format=auto,format=rgba,fade=t=in:st=0:d=0.12:alpha=1,fade=t=out:st=${(per - 0.1).toFixed(2)}:d=0.1:alpha=1,setpts=PTS+${t0.toFixed(3)}/TB[c${k}]`,
      `${last}[c${k}]overlay=x=(W-w)/2:y='${cy}-h/2+max(0,${(t0 + 0.15).toFixed(3)}-t)*400':eof_action=pass:enable='between(t,${t0.toFixed(3)},${(t0 + per).toFixed(3)})'[o${k}]`
    );
    last = `[o${k}]`;
  });
  run("ffmpeg", ["-y", "-i", inFile, ...inputs, "-filter_complex", fc.join(";"), "-map", last, "-map", "0:a", "-c:a", "copy", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-r", "30", outFile]);
}

function writeAss(file, text, dur, yFrac = 0.5) {
  const sub = S.subtitles;
  const cs = chunks(words(cleanText(text)), MAX_CHARS);
  const plain = (c) => c.map((w) => w.t).join(" ");
  const total = cs.reduce((n, c) => n + plain(c).length, 0) || 1;
  const en = assColor(sub.english);
  const fr = assColor(sub.french);
  const fsEn = Math.round(FS * Number(sub.englishScale || 1));
  const marginLR = Math.round(W * 0.04);
  const marginV = Math.round(FS * 0.55);
  let t = 0;
  const events = [];
  for (const c of cs) {
    const d = dur * (plain(c).length / total);
    let line = "";
    let last = null;
    for (const w of c) {
      if (w.en !== last) {
        line += `{\\c${w.en ? en : fr}\\fs${w.en ? fsEn : FS}}`;
        last = w.en;
      }
      line += w.t.replace(/[{}\\]/g, "") + " ";
    }
    const pos = `{\\an5\\pos(${Math.round(W / 2)},${Math.round(H * yFrac)})\\fscx88\\fscy88\\fad(80,60)\\t(0,140,\\fscx100\\fscy100)}`;
    events.push(`Dialogue: 0,${assTime(t)},${assTime(t + d)},Default,,0,0,0,,${pos}${line.trim()}`);
    t += d;
  }
  const head = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${W}`,
    `PlayResY: ${H}`,
    "WrapStyle: 0",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Default,${sub.font},${FS},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,2,${marginLR},${marginLR},${marginV},1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  writeFileSync(file, [...head, ...events].join("\n"));
}

function withPanel(args, panel, ass, aIdx, alpha = 1) {
  const i = args.indexOf("-vf");
  const vf = args[i + 1];
  const n = args.slice(0, i).filter((x) => x === "-i").length;
  const boost = alpha !== 1 ? `,colorchannelmixer=aa=${alpha}` : "";
  const g = `[0:v]${vf}[bg];[${n}:v]scale=${W}:${H},format=rgba${boost}[p];[bg][p]overlay=0:0:shortest=1,subtitles=${ass}[v]`;
  return [...args.slice(0, i), "-loop", "1", "-i", panel, "-filter_complex", g, "-map", "[v]", "-map", `${aIdx}:a`, ...args.slice(i + 2)];
}

function plainSubs(args, ass) {
  const i = args.indexOf("-vf");
  const a = [...args];
  a[i + 1] = `${a[i + 1]},subtitles=${ass}`;
  return a;
}

function encodeCaptioned(makeArgs, panel, ass, aIdx, subOn, alpha = 1) {
  if (!subOn) {
    run("ffmpeg", makeArgs(false));
    return;
  }
  try {
    run("ffmpeg", panel ? withPanel(makeArgs(false), panel, ass, aIdx, alpha) : plainSubs(makeArgs(false), ass));
  } catch (e) {
    console.warn("Captions failed for this scene, retrying without them.");
    run("ffmpeg", makeArgs(false));
  }
}

function joinOnce(parts, outFile, f, d, trans) {
  const fc = [];
  parts.forEach((_, i) => {
    fc.push(`[${i}:v]settb=AVTB,fps=30,format=yuv420p[v${i}]`);
    fc.push(`[${i}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`);
  });
  let cum = d[0];
  let vl = "v0";
  let al = "a0";
  for (let i = 1; i < parts.length; i++) {
    fc.push(`[${vl}][v${i}]xfade=transition=${trans(i)}:duration=${f.toFixed(3)}:offset=${(cum - f).toFixed(3)}[xv${i}]`);
    fc.push(`[${al}][a${i}]acrossfade=d=${f.toFixed(3)}[xa${i}]`);
    vl = `xv${i}`;
    al = `xa${i}`;
    cum = cum + d[i] - f;
  }
  run("ffmpeg", ["-y", ...parts.flatMap((p) => ["-i", p]), "-filter_complex", fc.join(";"), "-map", `[${vl}]`, "-map", `[${al}]`, ...enc, "-movflags", "+faststart", outFile]);
}

function joinParts(parts, outFile) {
  const f0 = S.crossfade.enabled ? Number(S.crossfade.seconds) : 0;
  if (!(f0 > 0) || parts.length < 2) {
    writeFileSync(`${dir}/list.txt`, parts.map((p) => `file '${p.replace(`${dir}/`, "")}'`).join("\n"));
    run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", `${dir}/list.txt`, "-c", "copy", outFile]);
    return;
  }
  const d = parts.map(probe);
  const f = Math.min(f0, Math.min(...d) / 3);
  const list = S.crossfade.transitions?.length ? S.crossfade.transitions : ["fade"];
  try {
    joinOnce(parts, outFile, f, d, (i) => list[(i - 1) % list.length]);
  } catch (e) {
    console.warn("Varied transitions failed, retrying with plain fades.");
    joinOnce(parts, outFile, f, d, () => "fade");
  }
}

async function main() {
  const scenes = await rest(`lesson_scenes?select=*&lesson_id=eq.${E.LESSON_ID}&order=position`);
  if (!scenes.length) throw new Error("This lesson has no scenes.");
  const notDone = scenes.filter((s) => s.status !== "done");
  if (notDone.length) throw new Error(`Scenes not finished: ${notDone.map((s) => s.position).join(", ")}`);

  const parts = [];

  if (E.INTRO === "true") {
    const a = await brandAsset("xom_logo");
    if (!a) throw new Error("Intro requested but the asset with role xom_logo is not registered.");
    stillClip(a, `${dir}/intro.mp4`, 3);
    parts.push(`${dir}/intro.mp4`);
  }

  let board = null;
  let panelBottom = null;
  let panelCenter = null;
  for (const s of scenes) {
    const out = `${dir}/scene-${s.position}.mp4`;
    const ass = `${dir}/sub-${s.position}.ass`;
    const text = s.subtitle_text || s.narration;
    const counter = S.counter.enabled ? findCounter(s.narration || text) : null;

    if (s.mode === "board") {
      const [m] = await rest(`media_assets?select=bucket,storage_path&id=eq.${s.audio_asset_id}`);
      if (!m) throw new Error(`Scene ${s.position}: audio record not found.`);
      const audio = `${dir}/a-${s.position}.mp3`;
      await download(m.bucket, m.storage_path, audio);
      let img = `${dir}/i-${s.position}`;
      let chosen = false;
      if (s.image_path) {
        await download("media", s.image_path, img);
        chosen = true;
      } else if (E.MISSING_IMAGE === "stop") {
        throw new Error(`Scene ${s.position} has no chosen image.`);
      } else {
        board = board ?? (await brandAsset("xom_teaching_board"));
        if (!board) throw new Error("The xom_teaching_board asset is not registered.");
        img = board;
      }
      const dur = probe(audio);
      const subOn = !!S.subtitles.enabled;
      if (subOn) writeAss(ass, text, dur);
      const useZoom = S.zoom.enabled && (chosen || S.zoom.onBoard);
      const makeArgs = (withSubs) => {
        if (useZoom) {
          const frames = Math.ceil(dur * 30) + 1;
          const amt = Number(S.zoom.amount);
          const zoomOut = S.zoom.alternate && s.position % 2 === 0;
          const z = zoomOut ? `${1 + amt}-${amt}*on/${frames}` : `1+${amt}*on/${frames}`;
          const vf = [
            `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase`,
            `crop=${W * 2}:${H * 2}`,
            `zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${H}:fps=30`,
            "setsar=1",
          ].join(",");
          return ["-y", "-i", img, "-i", audio, "-vf", vf, "-t", String(dur), ...enc, out];
        }
        return ["-y", "-loop", "1", "-i", img, "-i", audio, "-vf", cover, "-shortest", "-tune", "stillimage", ...enc, out];
      };
      if (chosen && subOn) panelCenter = panelCenter ?? (await brandAsset("xom_caption_panel_center"));
      if (chosen && subOn && !panelCenter) throw new Error("The xom_caption_panel_center asset is not registered.");
      encodeCaptioned(makeArgs, chosen ? panelCenter : null, ass, 1, subOn, S.subtitles.centerPanelAlpha);
    } else {
      const src = `${dir}/v-${s.position}.mp4`;
      await download("exports", s.video_path, src);
      const dur = probe(src);
      const subOn = !!S.subtitles.enabled && !!S.subtitles.onAvatar;
      if (subOn) writeAss(ass, text, dur, 0.868);
      const makeArgs = (withSubs) => ["-y", "-i", src, "-vf", fit, ...enc, out];
      if (subOn) panelBottom = panelBottom ?? (await brandAsset("xom_caption_panel_bottom"));
      if (subOn && !panelBottom) throw new Error("The xom_caption_panel_bottom asset is not registered.");
      encodeCaptioned(makeArgs, panelBottom, ass, 0, subOn);
    }

    if (counter) {
      const dur = probe(out);
      const per = Number(S.counter.secondsPerNumber);
      const files = [];
      for (let k = 1; k <= counter.n; k++) files.push(await numberAsset(k));
      const start = Math.max(0, Math.min(counter.frac * dur, dur - counter.n * per));
      const tmp = `${dir}/scene-${s.position}-count.mp4`;
      try {
        addCounter(out, tmp, files, start);
        run("mv", [tmp, out]);
      } catch (e) {
        console.warn(`Counter failed on scene ${s.position}, continuing without it.`);
      }
    }
    parts.push(out);
  }

  if (E.OUTRO === "true") {
    const a = await brandAsset("vivez_anglais_logo");
    if (!a) throw new Error("Closing requested but the asset with role vivez_anglais_logo is not registered.");
    stillClip(a, `${dir}/outro.mp4`, 3);
    parts.push(`${dir}/outro.mp4`);
  }

  joinParts(parts, `${dir}/final.mp4`);

  const key = `lessons/${E.LESSON_ID}/final-${Date.now()}.mp4`;
  const r = spawnSync("aws", ["s3", "cp", `${dir}/final.mp4`, `s3://${E.R2_BUCKET}/${key}`, "--endpoint-url", `https://${E.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`], {
    stdio: "inherit",
    env: { ...process.env, AWS_ACCESS_KEY_ID: E.R2_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY: E.R2_SECRET_ACCESS_KEY, AWS_DEFAULT_REGION: "auto" },
  });
  if (r.status !== 0) throw new Error("Upload to R2 failed.");

  await rest(`lessons?id=eq.${E.LESSON_ID}`, { method: "PATCH", body: JSON.stringify({ final_status: "done", final_video_key: key, final_error: null }) });
}

main().catch(async (e) => {
  console.error(e.message);
  try {
    await rest(`lessons?id=eq.${E.LESSON_ID}`, { method: "PATCH", body: JSON.stringify({ final_status: "error", final_error: e.message.slice(0, 500) }) });
  } catch {}
  process.exit(1);
});

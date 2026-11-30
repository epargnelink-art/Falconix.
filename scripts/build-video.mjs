import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const E = process.env;
const W = E.FORMAT === "vertical" ? 1080 : 1920;
const H = E.FORMAT === "vertical" ? 1920 : 1080;
const API = E.SUPABASE_URL;
const KEY = E.SUPABASE_SERVICE_ROLE_KEY;
const hdr = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const dir = "work";
mkdirSync(dir, { recursive: true });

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

const fit = `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black,setsar=1`;
const cover = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`;
const enc = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-ar", "44100", "-ac", "2"];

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
  for (const s of scenes) {
    const out = `${dir}/scene-${s.position}.mp4`;
    if (s.mode === "board") {
      const [m] = await rest(`media_assets?select=bucket,storage_path&id=eq.${s.audio_asset_id}`);
      if (!m) throw new Error(`Scene ${s.position}: audio record not found.`);
      await download(m.bucket, m.storage_path, `${dir}/a-${s.position}.mp3`);
      let img = `${dir}/i-${s.position}`;
      if (s.image_path) {
        await download("media", s.image_path, img);
      } else if (E.MISSING_IMAGE === "stop") {
        throw new Error(`Scene ${s.position} has no chosen image.`);
      } else {
        board = board ?? (await brandAsset("xom_teaching_board"));
        if (!board) throw new Error("The xom_teaching_board asset is not registered.");
        img = board;
      }
      run("ffmpeg", ["-y", "-loop", "1", "-i", img, "-i", `${dir}/a-${s.position}.mp3`, "-vf", cover, "-shortest", "-tune", "stillimage", ...enc, out]);
    } else {
      await download("exports", s.video_path, `${dir}/v-${s.position}.mp4`);
      run("ffmpeg", ["-y", "-i", `${dir}/v-${s.position}.mp4`, "-vf", fit, ...enc, out]);
    }
    parts.push(out);
  }

  if (E.OUTRO === "true") {
    const a = await brandAsset("vivez_anglais_logo");
    if (!a) throw new Error("Closing requested but the asset with role vivez_anglais_logo is not registered.");
    stillClip(a, `${dir}/outro.mp4`, 3);
    parts.push(`${dir}/outro.mp4`);
  }

  writeFileSync(`${dir}/list.txt`, parts.map((p) => `file '${p.replace(`${dir}/`, "")}'`).join("\n"));
  run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", `${dir}/list.txt`, "-c", "copy", `${dir}/final.mp4`]);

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

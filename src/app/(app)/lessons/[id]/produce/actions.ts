"use server";
import { createClient } from "@/lib/supabase/server";
import { estimateDuration, splitIntoSegments, toSpeech } from "@/lib/production/segment";
import { getVoiceProvider } from "@/lib/production/providers/voice";
import { getAvatarProvider, type AvatarConfig } from "@/lib/production/providers/avatar";
import { CUES, type ActionResult, type ProductionState } from "@/lib/production/types";

type SB = Awaited<ReturnType<typeof createClient>>;

// Server actions hide thrown messages in production, so every action returns { ok, ... }.
async function wrap<T>(fn: (sb: SB) => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn(await createClient()) };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? String(e) };
  }
}

async function loadScene(sb: SB, id: string) {
  const { data, error } = await sb.from("lesson_scenes").select("*").eq("id", id).single();
  if (error || !data) throw new Error(error?.message ?? "Scene not found");
  return data as any;
}

async function setScene(sb: SB, id: string, patch: Record<string, unknown>) {
  const { error } = await sb.from("lesson_scenes").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
}

async function loadLesson(sb: SB, lessonId: string) {
  const { data: lesson, error } = await sb.from("lessons").select("id,title,description,target_duration,department_id").eq("id", lessonId).single();
  if (error || !lesson) throw new Error(error?.message ?? "Lesson not found");
  const { data: dept } = await sb.from("departments").select("name,visual_settings").eq("id", lesson.department_id).single();
  return { lesson, dept: dept as { name: string; visual_settings: any } | null };
}

function avatarConfig(dept: { name: string; visual_settings: any } | null): AvatarConfig | null {
  const vs = dept?.visual_settings ?? {};
  if (!vs.heygen_avatar_id) return null;
  return { avatarId: String(vs.heygen_avatar_id), avatarType: vs.heygen_avatar_type === "avatar" ? "avatar" : "talking_photo" };
}

// Looks up a registered brand asset by its role (brand_assets.metadata.role) and signs a URL for it.
async function brandAssetUrl(sb: SB, role: string): Promise<string | null> {
  const { data: row } = await sb.from("brand_assets").select("storage_path,metadata").filter("metadata->>role", "eq", role).maybeSingle();
  if (!row) return null;
  const bucket = (row as any).metadata?.bucket ?? "branding";
  const { data } = await sb.storage.from(bucket).createSignedUrl((row as any).storage_path, 3600);
  return data?.signedUrl ?? null;
}

export async function getProductionState(lessonId: string) {
  return wrap<ProductionState>(async (sb) => {
    const { lesson, dept } = await loadLesson(sb, lessonId);
    const { data: rows, error } = await sb.from("lesson_scenes").select("*").eq("lesson_id", lessonId).order("position");
    if (error) throw new Error(error.message);
    const boardUrl = await brandAssetUrl(sb, "xom_teaching_board");
    const scenes = await Promise.all(
      (rows ?? []).map(async (r: any) => {
        let videoUrl: string | null = null;
        if (r.status === "done" && r.video_path) {
          const { data } = await sb.storage.from("exports").createSignedUrl(r.video_path, 3600);
          videoUrl = data?.signedUrl ?? null;
        }
        let audioUrl: string | null = null;
        if (r.mode === "board" && r.status === "done" && r.audio_asset_id) {
          const { data: a } = await sb.from("media_assets").select("bucket,storage_path").eq("id", r.audio_asset_id).single();
          if (a) {
            const { data } = await sb.storage.from((a as any).bucket).createSignedUrl((a as any).storage_path, 3600);
            audioUrl = data?.signedUrl ?? null;
          }
        }
        return {
          id: r.id,
          position: r.position,
          title: r.title,
          narration: r.narration,
          status: r.status ?? "pending",
          error_message: r.error_message ?? null,
          videoUrl,
          mode: r.mode === "board" ? ("board" as const) : ("avatar" as const),
          cue: r.cue ?? null,
          seconds: Number(r.duration) || 0,
          audioUrl,
          imageUrl: r.image_path ? (await sb.storage.from("media").createSignedUrl(r.image_path, 3600)).data?.signedUrl ?? null : null,
        };
      })
    );
    return {
      lesson: { id: lesson.id, title: lesson.title, description: lesson.description, target_duration: lesson.target_duration, department: dept?.name ?? "" },
      avatarConfigured: !!avatarConfig(dept),
      estimate: estimateDuration(lesson.description, lesson.target_duration),
      boardUrl,
      scenes,
    };
  });
}

// Creates one scene per narration segment. The lesson text is never edited.
export async function prepareScenes(lessonId: string) {
  return wrap<null>(async (sb) => {
    const { lesson } = await loadLesson(sb, lessonId);
    const { count } = await sb.from("lesson_scenes").select("id", { count: "exact", head: true }).eq("lesson_id", lessonId);
    if ((count ?? 0) > 0) return null;
    const segs = splitIntoSegments(lesson.description);
    if (segs.length === 0) throw new Error("The lesson text is empty.");
    const rows = segs.map((s, i) => {
      const text = s.trim();
      const words = (text.match(/\S+/g) ?? []).length;
      return {
        lesson_id: lessonId,
        title: `Scene ${i + 1}`,
        narration: text,
        subtitle_text: text,
        visual_description: "",
        duration: Math.max(1, Math.round(words / 2.5)),
        position: i + 1,
        mode: "board",
        status: "pending",
      };
    });
    const { error } = await sb.from("lesson_scenes").insert(rows);
    if (error) throw new Error(error.message);
    return null;
  });
}

// Sets how a scene is produced. "board" scenes only get a voice track and never call HeyGen.
export async function setSceneMode(sceneId: string, mode: string, cue: string) {
  return wrap<null>(async (sb) => {
    if (mode !== "avatar" && mode !== "board") throw new Error("Unknown mode.");
    if (!CUES.some((c) => c.value === cue)) throw new Error("Unknown cue.");
    const scene = await loadScene(sb, sceneId);
    if ((scene.status ?? "pending") !== "pending") throw new Error("The mode can only be changed before the scene is produced.");
    await setScene(sb, sceneId, { mode, cue: cue || null });
    return null;
  });
}

export async function voiceScene(sceneId: string) {
  return wrap<null>(async (sb) => {
    const scene = await loadScene(sb, sceneId);
    try {
      const out = await getVoiceProvider().synthesize(toSpeech(scene.narration));
      const path = `lessons/${scene.lesson_id}/scene-${scene.position}-${Date.now()}.${out.ext}`;
      const body = Buffer.from(out.audio);
      const up = await sb.storage.from("media").upload(path, body, { contentType: out.contentType, upsert: true });
      if (up.error) throw new Error(`Storage: ${up.error.message}`);
      const { data: asset, error } = await sb
        .from("media_assets")
        .insert({ file_name: `scene-${scene.position}.${out.ext}`, file_type: "audio", bucket: "media", storage_path: path, file_size: body.length })
        .select("id")
        .single();
      if (error || !asset) throw new Error(error?.message ?? "Could not save audio record");
      // Board scenes are complete once the voice exists: no HeyGen call.
      await setScene(sb, sceneId, { audio_asset_id: asset.id, status: scene.mode === "board" ? "done" : "voiced", error_message: null });
      return null;
    } catch (e: any) {
      await setScene(sb, sceneId, { status: "error", error_message: `Voice: ${e.message}` }).catch(() => {});
      throw e;
    }
  });
}

export async function startScene(sceneId: string) {
  return wrap<null>(async (sb) => {
    const scene = await loadScene(sb, sceneId);
    try {
      if (scene.mode === "board") throw new Error("Board scenes do not use HeyGen.");
      const { lesson, dept } = await loadLesson(sb, scene.lesson_id);
      const avatar = avatarConfig(dept);
      if (!avatar) throw new Error(`No HeyGen avatar ID set for "${dept?.name ?? lesson.title}". Add it in departments.visual_settings.`);
      if (!scene.audio_asset_id) throw new Error("This scene has no audio yet.");
      const { data: asset } = await sb.from("media_assets").select("bucket,storage_path").eq("id", scene.audio_asset_id).single();
      if (!asset) throw new Error("Audio record not found");
      const { data: signed, error } = await sb.storage.from(asset.bucket).createSignedUrl(asset.storage_path, 3600);
      if (error || !signed) throw new Error(error?.message ?? "Could not create audio link");
      const { jobId } = await getAvatarProvider().start({ audioUrl: signed.signedUrl, avatar });
      await setScene(sb, sceneId, { status: "rendering", provider_job_id: jobId, error_message: null });
      return null;
    } catch (e: any) {
      await setScene(sb, sceneId, { status: "error", error_message: `Avatar: ${e.message}` }).catch(() => {});
      throw e;
    }
  });
}

export async function pollScene(sceneId: string) {
  return wrap<string>(async (sb) => {
    const scene = await loadScene(sb, sceneId);
    if (!scene.provider_job_id) throw new Error("No render job for this scene");
    const st = await getAvatarProvider().status(scene.provider_job_id);
    if (st.state === "failed") {
      await setScene(sb, sceneId, { status: "error", error_message: `Render failed: ${st.error ?? "unknown"}` });
      throw new Error(`Scene ${scene.position} render failed: ${st.error ?? "unknown"}`);
    }
    if (st.state === "completed") await setScene(sb, sceneId, { status: "rendered" });
    return st.state;
  });
}

export async function saveScene(sceneId: string) {
  return wrap<null>(async (sb) => {
    const scene = await loadScene(sb, sceneId);
    const st = await getAvatarProvider().status(scene.provider_job_id);
    if (st.state !== "completed" || !st.videoUrl) throw new Error("The video is not ready yet.");
    const res = await fetch(st.videoUrl);
    if (!res.ok) throw new Error(`Could not download the clip (${res.status})`);
    const buf = Buffer.from(await res.arrayBuffer());
    const path = `lessons/${scene.lesson_id}/scene-${scene.position}.mp4`;
    const up = await sb.storage.from("exports").upload(path, buf, { contentType: "video/mp4", upsert: true });
    if (up.error) throw new Error(`Storage: ${up.error.message}`);
    await setScene(sb, sceneId, { status: "done", video_path: path, error_message: null });
    return null;
  });
}

export async function resetScene(sceneId: string) {
  return wrap<null>(async (sb) => {
    await setScene(sb, sceneId, { status: "pending", provider_job_id: null, video_path: null, error_message: null });
    return null;
  });
}
export async function searchImages(q: string) {
  return wrap<import("@/lib/production/pixabay").PixabayHit[]>(async () => {
    const { searchPixabay } = await import("@/lib/production/pixabay");
    if (!q.trim()) throw new Error("Type a keyword first.");
    return searchPixabay(q.trim());
  });
}

export async function chooseImage(sceneId: string, url: string) {
  return wrap<null>(async (sb) => {
    const { downloadImage } = await import("@/lib/production/pixabay");
    const scene = await loadScene(sb, sceneId);
    const img = await downloadImage(url);
    const ext = img.type.includes("png") ? "png" : "jpg";
    const path = `lessons/${scene.lesson_id}/scene-${scene.position}-image-${Date.now()}.${ext}`;
    const up = await sb.storage.from("media").upload(path, img.buf, { contentType: img.type, upsert: true });
    if (up.error) throw new Error(`Storage: ${up.error.message}`);
    await setScene(sb, sceneId, { image_path: path });
    return null;
  });
}

export async function startFinalBuild(lessonId: string, format: string, intro: boolean, outro: boolean, missingImage: string) {
  return wrap<null>(async (sb) => {
    const token = process.env.GITHUB_DISPATCH_TOKEN;
    if (!token) throw new Error("GITHUB_DISPATCH_TOKEN is missing on the server.");
    if (format !== "landscape" && format !== "vertical") throw new Error("Unknown format.");
    if (missingImage !== "board" && missingImage !== "stop") throw new Error("Unknown option.");
    await loadLesson(sb, lessonId);
    const { error } = await sb.from("lessons").update({ final_status: "building", final_error: null }).eq("id", lessonId);
    if (error) throw new Error(error.message);
    const res = await fetch("https://api.github.com/repos/epargnelink-art/Falconix./actions/workflows/build-video.yml/dispatches", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      body: JSON.stringify({ ref: "main", inputs: { lesson_id: lessonId, format, intro: String(intro), outro: String(outro), missing_image: missingImage } }),
    });
    if (!res.ok) {
      await sb.from("lessons").update({ final_status: "error", final_error: `GitHub dispatch failed (${res.status})` }).eq("id", lessonId);
      throw new Error(`GitHub dispatch failed (${res.status})`);
    }
    return null;
  });
}

export async function getFinalState(lessonId: string) {
  return wrap<{ status: string | null; error: string | null; url: string | null }>(async (sb) => {
    const { data, error } = await sb.from("lessons").select("final_status,final_error,final_video_key").eq("id", lessonId).single();
    if (error || !data) throw new Error(error?.message ?? "Lesson not found");
    let url: string | null = null;
    if (data.final_status === "done" && data.final_video_key) {
      const { r2DownloadUrl } = await import("@/lib/production/r2");
      url = await r2DownloadUrl(data.final_video_key, "xom-lesson.mp4");
    }
    return { status: data.final_status ?? null, error: data.final_error ?? null, url };
  });
}

export async function deleteLessonFiles(lessonId: string) {
  return wrap<null>(async (sb) => {
    const { data: lesson } = await sb.from("lessons").select("final_video_key").eq("id", lessonId).single();
    if (lesson?.final_video_key) {
      const { r2Delete } = await import("@/lib/production/r2");
      await r2Delete(lesson.final_video_key);
    }
    const { data: scenes } = await sb.from("lesson_scenes").select("video_path,image_path,audio_asset_id").eq("lesson_id", lessonId);
    const exportsPaths = (scenes ?? []).map((s: any) => s.video_path).filter(Boolean);
    if (exportsPaths.length) await sb.storage.from("exports").remove(exportsPaths);
    const mediaPaths = (scenes ?? []).map((s: any) => s.image_path).filter(Boolean);
    const audioIds = (scenes ?? []).map((s: any) => s.audio_asset_id).filter(Boolean);
    if (audioIds.length) {
      const { data: assets } = await sb.from("media_assets").select("id,storage_path").in("id", audioIds);
      for (const a of assets ?? []) mediaPaths.push((a as any).storage_path);
    }
    if (mediaPaths.length) await sb.storage.from("media").remove(mediaPaths);
    await sb.from("lessons").update({ final_status: null, final_video_key: null, final_error: null }).eq("id", lessonId);
    await sb.from("lesson_scenes").update({ status: "pending", provider_job_id: null, video_path: null, image_path: null, audio_asset_id: null }).eq("lesson_id", lessonId);
    return null;
  });
}

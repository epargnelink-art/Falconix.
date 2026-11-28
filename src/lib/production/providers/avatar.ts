export interface AvatarConfig {
  avatarId: string;
  avatarType: "talking_photo" | "avatar";
}

export interface AvatarProvider {
  name: string;
  start(input: { audioUrl: string; avatar: AvatarConfig }): Promise<{ jobId: string }>;
  status(jobId: string): Promise<{ state: "processing" | "completed" | "failed"; videoUrl?: string; error?: string }>;
}

function key() {
  const k = process.env.HEYGEN_API_KEY;
  if (!k) throw new Error("HEYGEN_API_KEY is missing on the server.");
  return k;
}

function errText(body: any) {
  return JSON.stringify(body?.error ?? body).slice(0, 300);
}

// HeyGen v3: POST /v3/videos with audio_url, then GET /v3/videos/{id}.
const heygen: AvatarProvider = {
  name: "heygen",
  async start({ audioUrl, avatar }) {
    const res = await fetch("https://api.heygen.com/v3/videos", {
      method: "POST",
      headers: { "x-api-key": key(), "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "avatar",
        avatar_id: avatar.avatarId,
        audio_url: audioUrl,
        aspect_ratio: "16:9",
        resolution: process.env.HEYGEN_RESOLUTION || "1080p",
        title: "Falconix scene",
      }),
    });
    const body: any = await res.json().catch(() => ({}));
    const jobId = body?.data?.video_id ?? body?.data?.id;
    if (!res.ok || !jobId) throw new Error(`HeyGen rejected the request (${res.status}): ${errText(body)}`);
    return { jobId };
  },
  async status(jobId) {
    const res = await fetch(`https://api.heygen.com/v3/videos/${encodeURIComponent(jobId)}`, {
      headers: { "x-api-key": key() },
    });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`HeyGen status error ${res.status}: ${errText(body)}`);
    const d = body?.data ?? {};
    if (d.status === "completed" && d.video_url) return { state: "completed", videoUrl: d.video_url };
    if (d.status === "failed") return { state: "failed", error: String(d.failure_message ?? d.failure_code ?? "unknown").slice(0, 300) };
    return { state: "processing" };
  },
};

const registry: Record<string, AvatarProvider> = { heygen };

export function getAvatarProvider(): AvatarProvider {
  const name = process.env.AVATAR_PROVIDER || "heygen";
  const p = registry[name];
  if (!p) throw new Error(`Unknown avatar provider: ${name}`);
  return p;
}

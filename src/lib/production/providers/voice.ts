export interface VoiceProvider {
  name: string;
  synthesize(text: string): Promise<{ audio: ArrayBuffer; contentType: string; ext: string }>;
}

const elevenlabs: VoiceProvider = {
  name: "elevenlabs",
  async synthesize(text) {
    const key = process.env.ELEVENLABS_API_KEY;
    const voice = process.env.ELEVENLABS_VOICE_ID;
    if (!key || !voice) throw new Error("ELEVENLABS_API_KEY or ELEVENLABS_VOICE_ID is missing on the server.");
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_MODEL_ID || "eleven_multilingual_v2" }),
    });
    if (!res.ok) throw new Error(`ElevenLabs error ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return { audio: await res.arrayBuffer(), contentType: "audio/mpeg", ext: "mp3" };
  },
};

const registry: Record<string, VoiceProvider> = { elevenlabs };

// VOICE_PROVIDER=elevenlabs (default). Add another provider here to replace it.
export function getVoiceProvider(): VoiceProvider {
  const name = process.env.VOICE_PROVIDER || "elevenlabs";
  const p = registry[name];
  if (!p) throw new Error(`Unknown voice provider: ${name}`);
  return p;
}

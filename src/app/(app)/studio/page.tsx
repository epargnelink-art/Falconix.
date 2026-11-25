"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const ENGINE = "http://127.0.0.1:8765";
type Asset = { kind: string; name: string; size_mb: number; seconds: number | null; check: string; added: string };
type Settings = { has_key: boolean; voice_id: string; model_id: string; chars_this_month: number; version: string };
const LABEL: Record<string, string> = { voice: "Voice", video: "Video", image: "Image" };

const card = "rounded-xl bg-white p-5 shadow-sm";
const field = "mt-1 w-full rounded-lg border border-slate-300 p-2 text-slate-900";
const button = "rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(ENGINE + path, { cache: "no-store", ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Engine error " + res.status);
  return data as T;
}

function sendFile(kind: string, file: File, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", ENGINE + "/upload?kind=" + kind + "&name=" + encodeURIComponent(file.name));
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = "Upload failed (" + xhr.status + ")";
      try {
        msg = JSON.parse(xhr.responseText).error || msg;
      } catch {
        /* keep default message */
      }
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error("Cannot reach the engine"));
    xhr.send(file);
  });
}

function fmt(sec: number | null) {
  if (sec === null || sec === undefined) return "-";
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}

function UploadCard(props: { kind: string; title: string; hint: string; accept: string; disabled: boolean; onDone: () => void }) {
  const { kind, title, hint, accept, disabled, onDone } = props;
  const [pct, setPct] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      setMsg("Uploading " + file.name + "...");
      setPct(0);
      try {
        await sendFile(kind, file, setPct);
        setMsg("Saved " + file.name);
      } catch (e) {
        setMsg((e as Error).message);
      }
    }
    setPct(null);
    if (input.current) input.current.value = "";
    onDone();
  }

  return (
    <div className={card}>
      <h3 className="font-semibold">{title}</h3>
      <p className="mb-3 text-sm text-slate-500">{hint}</p>
      <input
        ref={input}
        type="file"
        multiple
        accept={accept}
        disabled={disabled || pct !== null}
        onChange={(e) => onFiles(e.target.files)}
        className="block w-full text-sm text-slate-500 file:mr-4 file:rounded-lg file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white disabled:opacity-50"
      />
      {pct !== null && (
        <div className="mt-3 h-2 overflow-hidden rounded bg-slate-200">
          <div className="h-2 bg-slate-900" style={{ width: pct + "%" }} />
        </div>
      )}
      {msg && <p className="mt-2 text-sm text-slate-600">{msg}</p>}
    </div>
  );
}

export default function StudioPage() {
  const [online, setOnline] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [apiKey, setApiKey] = useState("");
  const [voiceId, setVoiceId] = useState("");
  const [modelId, setModelId] = useState("eleven_multilingual_v2");
  const [saveMsg, setSaveMsg] = useState("");
  const [heygenKey, setHeygenKey] = useState("");
  const [heygenAvatar, setHeygenAvatar] = useState("");
  const [testText, setTestText] = useState("Hello everybody! Je suis Francis Dabou, your English coach from Xom.");
  const [testMsg, setTestMsg] = useState("");
  const [testing, setTesting] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      await api("/health");
      setOnline(true);
      const s = await api<Settings>("/settings");
      setSettings(s);
      const a = await api<{ assets: Asset[] }>("/assets");
      setAssets(a.assets);
      return s;
    } catch {
      setOnline(false);
      return undefined;
    }
  }, []);

  useEffect(() => {
    refresh().then((s) => {
      if (s) {
        setVoiceId(s.voice_id);
        setModelId(s.model_id);
      }
    });
    const t = setInterval(() => {
      refresh();
    }, 15000);
    return () => clearInterval(t);
  }, [refresh]);

  async function saveSettings() {
    setSaveMsg("Saving...");
    try {
      const s = await api<Settings>("/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: apiKey, voice_id: voiceId, model_id: modelId, heygen_key: heygenKey, heygen_avatar: heygenAvatar }),
      });
      setSettings(s);
      setApiKey("");
      setSaveMsg("Saved on this PC only.");
    } catch (e) {
      setSaveMsg((e as Error).message);
    }
  }

  async function testVoice() {
    setTesting(true);
    setTestMsg("Generating...");
    try {
      const res = await fetch(ENGINE + "/voice/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: testText }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Engine error " + res.status);
      }
      const blob = await res.blob();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(URL.createObjectURL(blob));
      setTestMsg(res.headers.get("X-Cache") === "HIT" ? "Played from cache (no credits used)." : "Generated.");
      refresh();
    } catch (e) {
      setTestMsg((e as Error).message);
    }
    setTesting(false);
  }

  async function remove(a: Asset) {
    if (!confirm("Delete " + a.name + " from this PC?")) return;
    try {
      await api("/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: a.kind, name: a.name }),
      });
    } catch (e) {
      alert((e as Error).message);
    }
    refresh();
  }

  const off = online !== true;

  return (
    <div className="max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold">My Studio</h1>
        <p className="text-slate-500">Your voice, videos and images. Files stay on this PC.</p>
      </header>

      {online === false && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <p className="font-semibold">The engine is not running on this PC.</p>
          <p className="mt-1">
            Download the setup file, double-click it once, and it installs and starts the engine automatically. Open this page in
            Chrome on the same PC.
          </p>
        </div>
      )}

      <div className={card}>
        <h2 className="font-semibold">Voice provider (ElevenLabs)</h2>
        <p className="mb-3 text-sm text-slate-500">
          The key stays in a file on this PC. It is never sent to Supabase or GitHub.
          {settings && " Characters used this month: " + settings.chars_this_month.toLocaleString() + " (the Starter plan includes about 30,000 credits)."}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-slate-600">
            API key {settings?.has_key && <span className="text-emerald-600">(saved)</span>}
            <input type="text" name="falconix_eleven_key" data-lpignore="true" data-1p-ignore="true" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={settings?.has_key ? "leave empty to keep the saved key" : "paste your key"} className={field + " [-webkit-text-security:disc]"} autoComplete="off" />
          </label>
          <label className="block text-sm text-slate-600">
            Voice ID
            <input name="falconix_voice_id" data-lpignore="true" data-1p-ignore="true" value={voiceId} onChange={(e) => setVoiceId(e.target.value)} className={field} autoComplete="off" />
          </label>
          <label className="block text-sm text-slate-600 sm:col-span-2">
            Model ID
            <input value={modelId} onChange={(e) => setModelId(e.target.value)} className={field} />
          </label>
        </div>
        <div className="mt-3 flex items-center gap-3">
          
          <label className="block text-sm text-slate-600 sm:col-span-2">
            HeyGen API Key (for Video Avatar)
            <input type="password" value={heygenKey} onChange={(e) => setHeygenKey(e.target.value)} className={field} />
          </label>
          <label className="block text-sm text-slate-600 sm:col-span-2">
            HeyGen Avatar ID
            <input type="text" value={heygenAvatar} onChange={(e) => setHeygenAvatar(e.target.value)} className={field} />
          </label>
<button className={button} disabled={off} onClick={saveSettings}>Save</button>
          {saveMsg && <span className="text-sm text-slate-600">{saveMsg}</span>}
        </div>
        <hr className="my-4" />
        <label className="block text-sm text-slate-600">
          Test sentence (max 600 characters)
          <textarea value={testText} onChange={(e) => setTestText(e.target.value)} rows={2} className={field} />
        </label>
        <div className="mt-3 flex items-center gap-3">
          <button className={button} disabled={off || testing} onClick={testVoice}>Test my voice</button>
          {testMsg && <span className="text-sm text-slate-600">{testMsg}</span>}
        </div>
        {audioUrl && <audio className="mt-3 w-full" src={audioUrl} controls autoPlay />}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <UploadCard kind="voice" title="Voice recordings" hint="French and English, audio or video" accept="audio/*,.m4a,.mp4,.mov" disabled={off} onDone={refresh} />
        <UploadCard kind="video" title="Videos of you" hint="Intros, outros, reactions" accept="video/*,.mov,.mp4" disabled={off} onDone={refresh} />
        <UploadCard kind="image" title="Images" hint="Portraits, backgrounds, logos" accept="image/*" disabled={off} onDone={refresh} />
      </div>

      <div className={card}>
        <h2 className="mb-3 font-semibold">Your files on this PC</h2>
        {assets.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing uploaded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-500">
                <tr><th className="py-1 pr-4">Type</th><th className="pr-4">Name</th><th className="pr-4">Length</th><th className="pr-4">Size</th><th className="pr-4">Check</th><th /></tr>
              </thead>
              <tbody>
                {assets.map((a) => (
                  <tr key={a.kind + a.name} className="border-t border-slate-100">
                    <td className="py-2 pr-4">{LABEL[a.kind] ?? a.kind}</td>
                    <td className="pr-4">{a.name}</td>
                    <td className="pr-4">{fmt(a.seconds)}</td>
                    <td className="pr-4">{a.size_mb} MB</td>
                    <td className="pr-4">{a.check || "-"}</td>
                    <td><button className="text-red-600 underline" onClick={() => remove(a)}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-sm text-slate-500">
        <a className="underline" href="/engine/Falconix-Engine-Setup.bat" download>
          {online ? "Update the engine on this PC" : "Download the engine setup (Windows)"}
        </a>
        {settings && " - engine version " + settings.version}
      </p>
    </div>
  );
}

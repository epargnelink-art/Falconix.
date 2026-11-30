"use client";
import { useState } from "react";
import { searchImages, chooseImage } from "./actions";

type Hit = { id: number; preview: string; large: string; user: string; pageURL: string };

export default function ImagePicker({ sceneId, current, onDone }: { sceneId: string; current: string | null; onDone: () => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function search() {
    setBusy(true);
    setMsg("");
    const r = await searchImages(q);
    setBusy(false);
    if (!r.ok) return setMsg(r.error);
    setHits(r.data);
    if (r.data.length === 0) setMsg("No result. Try another English keyword.");
  }

  async function pick(h: Hit) {
    setBusy(true);
    setMsg("Saving image...");
    const r = await chooseImage(sceneId, h.large);
    setBusy(false);
    if (!r.ok) return setMsg(r.error);
    setHits([]);
    setMsg("");
    onDone();
  }

  return (
    <div className="mt-3 space-y-2 text-sm">
      {current && <img src={current} alt="Scene" className="w-full rounded-lg" />}
      <div className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Image keyword in English, e.g. business meeting"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-1"
        />
        <button type="button" onClick={search} disabled={busy} className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-50">
          Search
        </button>
      </div>
      {msg && <p className="text-xs text-slate-600">{msg}</p>}
      {hits.length > 0 && (
        <>
          <div className="grid grid-cols-3 gap-2">
            {hits.map((h) => (
              <button type="button" key={h.id} onClick={() => pick(h)} disabled={busy} className="overflow-hidden rounded-lg border border-slate-300">
                <img src={h.preview} alt={h.user} className="h-20 w-full object-cover" />
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500">Images from Pixabay</p>
        </>
      )}
    </div>
  );
}

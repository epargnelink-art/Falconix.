"use client";
import { useEffect, useState } from "react";
import { startFinalBuild, getFinalState, deleteLessonFiles } from "./actions";

export default function FinalPanel({ lessonId, onChanged }: { lessonId: string; onChanged: () => void }) {
  const [format, setFormat] = useState("landscape");
  const [intro, setIntro] = useState(false);
  const [outro, setOutro] = useState(false);
  const [missing, setMissing] = useState("board");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  async function refresh() {
    const r = await getFinalState(lessonId);
    if (!r.ok) return setMsg(r.error);
    setStatus(r.data.status);
    setError(r.data.error);
    setUrl(r.data.url);
  }

  useEffect(() => {
    refresh();
  }, [lessonId]);

  useEffect(() => {
    if (status !== "building") return;
    const t = setInterval(refresh, 10000);
    return () => clearInterval(t);
  }, [status]);

  async function build() {
    setMsg("");
    const r = await startFinalBuild(lessonId, format, intro, outro, missing);
    if (!r.ok) return setMsg(r.error);
    setStatus("building");
  }

  async function remove() {
    if (!confirm("Delete the final video, clips, audio and images for this lesson? The lesson text is kept.")) return;
    const r = await deleteLessonFiles(lessonId);
    if (!r.ok) return setMsg(r.error);
    setStatus(null);
    setUrl(null);
    onChanged();
  }

  return (
    <section className="space-y-3 rounded-xl border border-slate-300 bg-white p-4 text-sm">
      <h2 className="text-lg font-semibold">Final video</h2>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2">
          Format
          <select value={format} onChange={(e) => setFormat(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1">
            <option value="landscape">Landscape 1920x1080</option>
            <option value="vertical">Vertical 1080x1920</option>
          </select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={intro} onChange={(e) => setIntro(e.target.checked)} />Xom logo intro</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={outro} onChange={(e) => setOutro(e.target.checked)} />Vivez l'Anglais closing</label>
        <label className="flex items-center gap-2">
          No chosen image
          <select value={missing} onChange={(e) => setMissing(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1">
            <option value="board">Use the Xom board</option>
            <option value="stop">Stop with a warning</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={build} disabled={status === "building"} className="rounded-lg bg-slate-900 px-5 py-2 font-semibold text-white disabled:opacity-50">
          {status === "building" ? "Building..." : "Build final video"}
        </button>
        {url && <a href={url} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold underline">Download final video</a>}
        <button type="button" onClick={remove} className="rounded-lg border border-red-300 px-4 py-2 text-red-700">Delete lesson files</button>
      </div>
      {status === "building" && <p className="text-slate-600">Building on the worker, this takes a few minutes. You can leave this page.</p>}
      {status === "done" && <p className="text-green-700">Final video ready.</p>}
      {status === "error" && error && <p className="text-red-700">{error}</p>}
      {msg && <p className="text-red-700">{msg}</p>}
    </section>
  );
}

"use client";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { splitIntoSegments } from "@/lib/production/segment";
import type { ActionResult, ProductionState } from "@/lib/production/types";
import { getProductionState, prepareScenes, voiceScene, startScene, pollScene, saveScene, resetScene } from "./actions";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const badge: Record<string, string> = {
  pending: "bg-slate-100 text-slate-700",
  voiced: "bg-blue-100 text-blue-800",
  rendering: "bg-amber-100 text-amber-800",
  rendered: "bg-amber-100 text-amber-800",
  done: "bg-green-100 text-green-800",
  error: "bg-red-100 text-red-800",
};
const label: Record<string, string> = {
  pending: "Waiting",
  voiced: "Voice ready",
  rendering: "Rendering avatar",
  rendered: "Saving clip",
  done: "Done",
  error: "Error",
};

async function must<T>(p: Promise<ActionResult<T>>): Promise<T> {
  const r = await p;
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

export default function Page() {
  const { id } = useParams<{ id: string }>();
  const [state, setState] = useState<ProductionState | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const stopRef = useRef(false);

  async function load(): Promise<ProductionState | null> {
    const r = await getProductionState(id);
    if (!r.ok) {
      setError(r.error);
      return null;
    }
    setState(r.data);
    return r.data;
  }

  useEffect(() => {
    load();
  }, [id]);

  async function produce() {
    setBusy(true);
    setError("");
    stopRef.current = false;
    try {
      let st = await load();
      if (!st) return;
      if (st.scenes.length === 0) {
        await must(prepareScenes(id));
        st = await load();
        if (!st) return;
      }
      for (const s of st.scenes.filter((x) => x.status === "error")) await must(resetScene(s.id));
      st = await load();
      if (!st) return;
      for (const s of st.scenes.filter((x) => x.status === "pending")) {
        if (stopRef.current) return;
        await must(voiceScene(s.id));
        await load();
      }
      st = await load();
      if (!st) return;
      for (const s of st.scenes.filter((x) => x.status === "voiced")) {
        if (stopRef.current) return;
        await must(startScene(s.id));
        await load();
      }
      while (!stopRef.current) {
        st = await load();
        if (!st) return;
        const todo = st.scenes.filter((x) => x.status === "rendering" || x.status === "rendered");
        if (todo.length === 0) break;
        for (const s of todo) await must(s.status === "rendered" ? saveScene(s.id) : pollScene(s.id));
        await sleep(8000);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
      await load();
    }
  }

  async function regenerate(sceneId: string) {
    try {
      await must(resetScene(sceneId));
    } catch (e: any) {
      setError(e.message);
      return;
    }
    await produce();
  }

  if (!state) return <div className="p-6">{error ? <p className="text-red-700">{error}</p> : "Loading..."}</div>;

  const total = state.scenes.length;
  const done = state.scenes.filter((s) => s.status === "done").length;
  const segCount = (() => {
    try {
      return splitIntoSegments(state.lesson.description).length;
    } catch {
      return 0;
    }
  })();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href={`/lessons/${id}`} className="text-sm text-slate-600 underline">Back to lesson</Link>
        <h1 className="mt-1 text-2xl font-bold">Produce video</h1>
        <p className="text-slate-600">{state.lesson.title}</p>
      </div>

      {!state.avatarConfigured && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          No HeyGen avatar ID is set for {state.lesson.department || "this domain"} yet. Add it in the setup SQL, then reload this page.
        </p>
      )}

      {total === 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Review your text</h2>
          <p className={`rounded-lg border p-3 text-sm ${state.estimate.state === "ok" ? "border-green-300 bg-green-50 text-green-900" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
            {state.estimate.message}
          </p>
          <p className="text-sm text-slate-600">It will be read exactly as written, in {segCount} narration segments. Nothing is rewritten, added or removed.</p>
          <textarea readOnly value={state.lesson.description} className="h-64 w-full rounded-xl border border-slate-300 p-4 font-mono text-sm" />
        </section>
      )}

      {total > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Scenes ({done}/{total} done)</h2>
          <ul className="space-y-3">
            {state.scenes.map((s) => (
              <li key={s.id} className="rounded-xl border border-slate-300 bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">{s.title}</span>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge[s.status] ?? badge.pending}`}>{label[s.status] ?? s.status}</span>
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-slate-600">{s.narration}</p>
                {s.error_message && <p className="mt-2 text-sm text-red-700">{s.error_message}</p>}
                {s.videoUrl && (
                  <div className="mt-3 space-y-2">
                    <video controls src={s.videoUrl} className="w-full rounded-lg" />
                    <a href={s.videoUrl} download={`scene-${s.position}.mp4`} className="text-sm underline">Download this clip</a>
                  </div>
                )}
                {(s.status === "done" || s.status === "error") && !busy && (
                  <button onClick={() => regenerate(s.id)} className="mt-3 rounded-lg border border-slate-300 px-3 py-1 text-sm">Regenerate this scene</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {error && <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <div className="flex gap-3">
        <button
          onClick={produce}
          disabled={busy || !state.avatarConfigured || done === total && total > 0}
          className="rounded-lg bg-slate-900 px-6 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Producing..." : total === 0 ? (state.estimate.state === "ok" ? "Start production" : "Start production anyway") : "Continue production"}
        </button>
        {busy && (
          <button onClick={() => (stopRef.current = true)} className="rounded-lg border border-slate-300 px-6 py-3 font-semibold">Pause</button>
        )}
      </div>
    </div>
  );
}

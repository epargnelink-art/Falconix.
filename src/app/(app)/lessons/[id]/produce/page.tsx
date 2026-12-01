"use client";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import ImagePicker from "./ImagePicker";
import FinalPanel from "./FinalPanel";
import { splitIntoSegments } from "@/lib/production/segment";
import { CUES, COST_PER_SECOND, type ActionResult, type ProductionState, type SceneRow } from "@/lib/production/types";
import { getProductionState, prepareScenes, setSceneMode, voiceScene, startScene, pollScene, saveScene, resetScene } from "./actions";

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

function cueLabel(value: string | null) {
  return CUES.find((c) => c.value === (value ?? ""))?.label ?? "No cue";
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

  // Step 1: create the scenes so each one can be given a mode before anything is produced.
  async function prepare() {
    setBusy(true);
    setError("");
    try {
      await must(prepareScenes(id));
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function changeMode(s: SceneRow, mode: string, cue: string) {
    setError("");
    try {
      await must(setSceneMode(s.id, mode, cue));
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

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
      for (const s of st.scenes.filter((x) => x.status === "voiced" && x.mode === "avatar")) {
        if (stopRef.current) return;
        await must(startScene(s.id));
        await load();
      }
      while (!stopRef.current) {
        st = await load();
        if (!st) return;
        const todo = st.scenes.filter((x) => x.mode === "avatar" && (x.status === "rendering" || x.status === "rendered"));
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

  const toRender = state.scenes.filter((s) => s.mode === "avatar" && (s.status === "pending" || s.status === "voiced" || s.status === "error"));
  const boardCount = state.scenes.filter((s) => s.mode === "board" && s.status !== "done").length;
  const estCost = toRender.reduce((sum, s) => sum + s.seconds * COST_PER_SECOND, 0);
  const allPending = state.scenes.every((s) => s.status === "pending");
  const needsAvatar = state.scenes.some((s) => s.mode === "avatar" && s.status !== "done");

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href={`/lessons/${id}`} className="text-sm text-slate-600 underline">Back to lesson</Link>
        <h1 className="mt-1 text-2xl font-bold">Produce video</h1>
        <p className="text-slate-600">{state.lesson.title}</p>
      </div>

      {!state.avatarConfigured && needsAvatar && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          No HeyGen avatar ID is set for {state.lesson.department || "this domain"} yet. It is needed for avatar scenes. Board scenes do not need it.
        </p>
      )}

      {total === 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Review your text</h2>
          <p className={`rounded-lg border p-3 text-sm ${state.estimate.state === "ok" ? "border-green-300 bg-green-50 text-green-900" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
            {state.estimate.message}
          </p>
          <p className="text-sm text-slate-600">It will be read exactly as written, in {segCount} narration segments. Nothing is rewritten, added or removed. Next you choose, for each scene, avatar or board.</p>
          <textarea readOnly value={state.lesson.description} className="h-64 w-full rounded-xl border border-slate-300 p-4 font-mono text-sm" />
        </section>
      )}

      {total > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Scenes ({done}/{total} done)</h2>
          <p className="rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-700">
            Avatar scenes to render: {toRender.length}, estimated HeyGen cost about ${estCost.toFixed(2)}. Board scenes to voice: {boardCount} (no HeyGen cost).
          </p>
          <ul className="space-y-3">
            {state.scenes.map((s) => (
              <li key={s.id} className="rounded-xl border border-slate-300 bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">
                    {s.title} <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">{s.mode === "board" ? "Board" : "Avatar"}</span>
                  </span>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge[s.status] ?? badge.pending}`}>{label[s.status] ?? s.status}</span>
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-slate-600">{s.narration}</p>
                {s.mode === "avatar" && s.status === "pending" && (
                  <p className="mt-1 text-xs text-slate-500">About {s.seconds}s of video, roughly ${(s.seconds * COST_PER_SECOND).toFixed(2)} at HeyGen.</p>
                )}

                {s.status === "pending" && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                    <label className="flex items-center gap-2">
                      Mode
                      <select
                        value={s.mode}
                        disabled={busy}
                        onChange={(e) => changeMode(s, e.target.value, s.cue ?? "")}
                        className="rounded-lg border border-slate-300 px-2 py-1"
                      >
                        <option value="avatar">Avatar (HeyGen)</option>
                        <option value="board">Board (voice only)</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-2">
                      Cue
                      <select
                        value={s.cue ?? ""}
                        disabled={busy}
                        onChange={(e) => changeMode(s, s.mode, e.target.value)}
                        className="rounded-lg border border-slate-300 px-2 py-1"
                      >
                        {CUES.map((c) => (
                          <option key={c.value} value={c.value}>{c.label}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
                {s.status !== "pending" && s.cue && <p className="mt-2 text-xs text-slate-500">Cue: {cueLabel(s.cue)} (assign the matching asset in your editor)</p>}

                {s.mode === "board" && s.status === "pending" && <ImagePicker sceneId={s.id} current={s.imageUrl} onDone={load} />}
                {s.error_message && <p className="mt-2 text-sm text-red-700">{s.error_message}</p>}

                {s.mode === "avatar" && s.videoUrl && (
                  <div className="mt-3 space-y-2">
                    <video controls src={s.videoUrl} className="w-full rounded-lg" />
                    <a href={s.videoUrl} download={`scene-${s.position}.mp4`} className="text-sm underline">Download this clip</a>
                  </div>
                )}

                {s.mode === "board" && s.status === "done" && (
                  <div className="mt-3 space-y-2">
                    <div
                      className="relative aspect-video overflow-hidden rounded-lg"
                      style={{ backgroundColor: "#FFEB00", backgroundImage: state.boardUrl ? `url(${state.boardUrl})` : undefined, backgroundSize: "cover", backgroundPosition: "center" }}
                    >
                      <p className="absolute inset-0 flex items-center justify-center overflow-hidden p-10 text-center text-base font-bold" style={{ color: "#0A0585" }}>
                        {s.narration}
                      </p>
                    </div>
                    {!state.boardUrl && <p className="text-xs text-amber-800">The Xom teaching board is not registered, so a plain yellow preview is shown.</p>}
                    {s.audioUrl && (
                      <>
                        <audio controls src={s.audioUrl} className="w-full" />
                        <a href={s.audioUrl} download={`scene-${s.position}.mp3`} className="text-sm underline">Download the narration (MP3)</a>
                      </>
                    )}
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

      {total > 0 && done === total && <FinalPanel lessonId={id} onChanged={load} />}
      {error && <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <div className="flex gap-3">
        {total === 0 ? (
          <button onClick={prepare} disabled={busy} className="rounded-lg bg-slate-900 px-6 py-3 font-semibold text-white disabled:opacity-50">
            {busy ? "Preparing..." : "Prepare scenes"}
          </button>
        ) : (
          <button
            onClick={produce}
            disabled={busy || done === total}
            className="rounded-lg bg-slate-900 px-6 py-3 font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Producing..." : allPending ? "Start production" : "Continue production"}
          </button>
        )}
        {busy && total > 0 && (
          <button onClick={() => (stopRef.current = true)} className="rounded-lg border border-slate-300 px-6 py-3 font-semibold">Pause</button>
        )}
      </div>
    </div>
  );
}
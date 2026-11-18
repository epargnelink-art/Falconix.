"use client";
import { useState } from "react";
import { updateScene, deleteScene } from "@/app/(app)/lessons/[id]/scenes/actions";
import { Trash2, Save, GripVertical, Loader2 } from "lucide-react";

type Scene = {
  id: string;
  title: string;
  narration: string;
  visual_description: string;
  subtitle_text: string;
  duration: number;
  transition: string;
  position: number;
};

export default function SceneCard({ lessonId, scene }: { lessonId: string; scene: Scene }) {
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    const fd = new FormData(e.currentTarget);
    try {
      await updateScene(lessonId, scene.id, fd);
      setSaving(false);
    } catch (err: any) {
      alert(err.message);
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!confirm("Delete this scene?")) return;
    setDeleting(true);
    try {
      await deleteScene(lessonId, scene.id);
    } catch (err: any) {
      alert(err.message);
      setDeleting(false);
    }
  }

  return (
    <div className="rounded-xl bg-white shadow-sm border border-slate-200 overflow-hidden">
      <div 
        className="flex items-center gap-3 p-4 cursor-pointer hover:bg-slate-50 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <GripVertical className="text-slate-400" size={20} />
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">
          {scene.position}
        </div>
        <div className="flex-1">
          <div className="font-semibold text-slate-800">{scene.title}</div>
          <div className="text-xs text-slate-500">{scene.duration}s · {scene.transition}</div>
        </div>
        <button 
          onClick={(e) => { e.stopPropagation(); handleDelete(); }} 
          disabled={deleting}
          className="p-2 text-slate-400 hover:text-red-600 transition-colors"
        >
          {deleting ? <Loader2 size={18} className="animate-spin" /> : <Trash2 size={18} />}
        </button>
      </div>

      {expanded && (
        <form onSubmit={handleSave} className="border-t border-slate-100 p-4 bg-slate-50/50 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <label className="block text-sm font-medium text-slate-700">Scene Title
              <input name="title" defaultValue={scene.title} required className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-slate-900" />
            </label>
            <label className="block text-sm font-medium text-slate-700">Duration (seconds)
              <input type="number" name="duration" min={1} defaultValue={scene.duration} required className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-slate-900" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <label className="block text-sm font-medium text-slate-700">Transition
              <select name="transition" defaultValue={scene.transition} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-slate-900">
                <option value="fade">Fade</option>
                <option value="cut">Cut</option>
                <option value="slide">Slide</option>
              </select>
            </label>
          </div>
          <label className="block text-sm font-medium text-slate-700">Narration / Voiceover
            <textarea name="narration" defaultValue={scene.narration} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-slate-900" placeholder="What does Francis say in this scene?" />
          </label>
          <label className="block text-sm font-medium text-slate-700">Visual Description
            <textarea name="visual_description" defaultValue={scene.visual_description} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-slate-900" placeholder="e.g., Francis in a white coat holding a stethoscope" />
          </label>
          <label className="block text-sm font-medium text-slate-700">Subtitles
            <textarea name="subtitle_text" defaultValue={scene.subtitle_text} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-slate-900" placeholder="Text to display on screen" />
          </label>
          
          <div className="flex justify-end pt-2">
            <button type="submit" disabled={saving} className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              {saving ? "Saving..." : "Save Scene"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

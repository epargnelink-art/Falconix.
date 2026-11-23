"use client";
import { useState, useMemo } from "react";
import { SCRIPT_SECTIONS, ScriptField } from "@/lib/script-templates";
import { saveScript } from "@/app/(app)/lessons/[id]/script/actions";
import { Loader2, Save, Copy, FileText } from "lucide-react";

export default function ScriptEditor({ 
  lessonId, 
  initialData 
}: { 
  lessonId: string; 
  initialData: Record<string, any> 
}) {
  const [data, setData] = useState(initialData);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const wordCount = useMemo(() => {
    const text = SCRIPT_SECTIONS.filter((s) => s.spoken).map((s) => String(data[s.key] || "")).join(" ");
    return text.trim().split(/\s+/).filter(Boolean).length;
  }, [data]);

  const estimatedMinutes = useMemo(() => {
    return Math.ceil(wordCount / 150); // ~150 wpm for educational pace
  }, [wordCount]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    const fd = new FormData();
    Object.entries(data).forEach(([key, val]) => {
      if (key !== "id" && key !== "lesson_id" && key !== "created_at" && key !== "updated_at") {
        fd.append(key, String(val || ""));
      }
    });
    try {
      await saveScript(lessonId, fd);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err: any) {
      alert("Failed to save: " + err.message);
    } finally {
      setSaving(false);
    }
  }

  function copyToClipboard() {
    const text = SCRIPT_SECTIONS.map(s => `--- ${s.label} ---\n${data[s.key] || ""}`).join("\n\n");
    navigator.clipboard.writeText(text);
    alert("Script copied to clipboard!");
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white/90 p-4 shadow-sm backdrop-blur">
        <div className="flex gap-6">
          <div>
            <div className="text-2xl font-bold">{wordCount}</div>
            <div className="text-xs text-slate-500 uppercase tracking-wider">Words</div>
          </div>
          <div>
            <div className="text-2xl font-bold">{estimatedMinutes} min</div>
            <div className="text-xs text-slate-500 uppercase tracking-wider">Est. Narr.</div>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={copyToClipboard} className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Copy size={16} /> Copy
          </button>
          <button type="submit" disabled={saving} className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? "Saving..." : saved ? "Saved!" : "Save Script"}
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {SCRIPT_SECTIONS.map((section) => (
          <div key={section.key} className="rounded-xl bg-white p-5 shadow-sm">
            <label className="block text-sm font-semibold text-slate-800 mb-2">
              {section.label}
            </label>
            <textarea
              value={data[section.key] || ""}
              onChange={(e) => setData({ ...data, [section.key]: e.target.value })}
              rows={section.rows}
              className="w-full rounded-lg border border-slate-200 p-3 text-slate-900 focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400 resize-y"
              placeholder={`Write ${section.label.toLowerCase()} here...`}
            />
          </div>
        ))}
      </div>
    </form>
  );
}

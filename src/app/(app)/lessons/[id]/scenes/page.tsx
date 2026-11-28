import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { addScene } from "./actions";
import SceneCard from "@/components/SceneEditor";
import GenerateButton from "@/components/GenerateButton";
import { ArrowLeft, Clapperboard, Plus } from "lucide-react";

export const instant = false;

async function SceneList({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  
  const [lessonRes, scenesRes] = await Promise.all([
    supabase.from("lessons").select("title, description").eq("id", id).maybeSingle(),
    supabase.from("lesson_scenes").select("*").eq("lesson_id", id).order("position")
  ]);

  if (!lessonRes.data) notFound();
  const scenes = scenesRes.data || [];
  const totalDuration = scenes.reduce((acc, s) => acc + (s.duration || 0), 0);

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center gap-4">
        <Link href={`/lessons/${id}`} className="rounded-lg p-2 hover:bg-slate-200">
          <ArrowLeft size={20} className="text-slate-600" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Clapperboard className="text-slate-400" /> Scene Studio
          </h1>
          <p className="text-slate-500">{lessonRes.data.title}</p>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl bg-slate-900 p-4 text-white">
        <div className="flex gap-6">
          <div>
            <div className="text-xl font-bold">{scenes.length}</div>
            <div className="text-xs text-slate-400 uppercase tracking-wider">Scenes</div>
          </div>
          <div>
            <div className="text-xl font-bold">{Math.floor(totalDuration / 60)}m {totalDuration % 60}s</div>
            <div className="text-xs text-slate-400 uppercase tracking-wider">Total Video Time</div>
          </div>
        </div>
        
        <GenerateButton 
          text={lessonRes.data.description || ""} 
          title={lessonRes.data.title} 
        />
      </div>

      <div className="space-y-3">
        {scenes.map((scene) => (
          <SceneCard key={scene.id} lessonId={id} scene={scene} />
        ))}
      </div>

      <form action={addScene.bind(null, id)} className="rounded-xl border border-dashed border-slate-300 p-4">
        <input type="hidden" name="title" value="New Scene" />
        <input type="hidden" name="duration" value="5" />
        <input type="hidden" name="transition" value="fade" />
        <button className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-100 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-200 transition-colors">
          <Plus size={18} /> Add Scene
        </button>
      </form>
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-slate-500 p-6">Loading scenes&#8230;</p>}>
      <SceneList params={params} />
    </Suspense>
  );
}
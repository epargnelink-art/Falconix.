import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOrCreateScript } from "./actions";
import ScriptEditor from "@/components/ScriptEditor";
import { ArrowLeft, FileText } from "lucide-react";

export const instant = false;

async function ScriptLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: lesson } = await supabase.from("lessons").select("title").eq("id", id).maybeSingle();
  if (!lesson) notFound();
  
  try {
    const script = await getOrCreateScript(id);

    return (
      <div className="max-w-4xl space-y-6">
        <div className="flex items-center gap-4">
          <Link href={`/lessons/${id}`} className="rounded-lg p-2 hover:bg-slate-200">
            <ArrowLeft size={20} className="text-slate-600" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <FileText className="text-slate-400" /> Script Studio
            </h1>
            <p className="text-slate-500">{lesson.title}</p>
          </div>
        </div>
        <ScriptEditor lessonId={id} initialData={script} />
      </div>
    );
  } catch (error: any) {
    return (
      <div className="max-w-4xl space-y-6">
        <div className="rounded-xl border border-red-200 bg-red-50 p-6">
          <h2 className="text-lg font-bold text-red-800">Could not load script</h2>
          <p className="mt-2 text-red-700">{error.message}</p>
          <p className="mt-4 text-sm text-red-600">
            Make sure you ran the SQL migration to add the missing columns to the `lesson_scripts` table.
          </p>
        </div>
      </div>
    );
  }
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-slate-500 p-6">Loading script…</p>}>
      <ScriptLoader params={params} />
    </Suspense>
  );
}

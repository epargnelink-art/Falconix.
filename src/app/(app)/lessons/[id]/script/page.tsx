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
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-slate-500 p-6">Loading script…</p>}>
      <ScriptLoader params={params} />
    </Suspense>
  );
}

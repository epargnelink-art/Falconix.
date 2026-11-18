import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LessonForm from "@/components/LessonForm";
import { updateLesson, deleteLesson } from "../actions";
import { FileText, Clapperboard } from "lucide-react";

export const instant = false;

async function Editor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [lesson, deps] = await Promise.all([
    supabase.from("lessons").select("*").eq("id", id).maybeSingle(),
    supabase.from("departments").select("id,name").order("position"),
  ]);
  if (!lesson.data) notFound();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Edit lesson</h1>
        <div className="flex gap-2">
          <Link href={`/lessons/${id}/script`} className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors">
            <FileText size={16} /> Script Studio
          </Link>
          <Link href={`/lessons/${id}/scenes`} className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors">
            <Clapperboard size={16} /> Scene Studio
          </Link>
        </div>
      </div>
      <LessonForm action={updateLesson} departments={deps.data ?? []} lesson={lesson.data} />
      <form action={deleteLesson} className="mt-4">
        <input type="hidden" name="id" value={id} />
        <button className="text-sm text-red-600 underline">Delete this lesson</button>
      </form>
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
      <Editor params={params} />
    </Suspense>
  );
}

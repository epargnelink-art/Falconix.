import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LessonForm from "@/components/LessonForm";
import { updateLesson, deleteLesson } from "../actions";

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
    <>
      <LessonForm action={updateLesson} departments={deps.data ?? []} lesson={lesson.data} />
      <form action={deleteLesson} className="mt-4">
        <input type="hidden" name="id" value={id} />
        <button className="text-sm text-red-600 underline">Delete this lesson</button>
      </form>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Edit lesson</h1>
      <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
        <Editor params={params} />
      </Suspense>
    </div>
  );
}

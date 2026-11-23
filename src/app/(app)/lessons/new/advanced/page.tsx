import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import LessonForm from "@/components/LessonForm";
import { createLesson } from "../../actions";

export const instant = false;

async function Form() {
  const supabase = await createClient();
  const { data } = await supabase.from("departments").select("id,name").order("position");
  return <LessonForm action={createLesson} departments={data ?? []} />;
}

export default function Page() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">New lesson</h1>
      <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
        <Form />
      </Suspense>
    </div>
  );
}

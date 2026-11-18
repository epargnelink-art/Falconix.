"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getDefaultScript } from "@/lib/script-templates";

export async function getOrCreateScript(lessonId: string) {
  const supabase = await createClient();
  const { data: script } = await supabase
    .from("lesson_scripts")
    .select("*")
    .eq("lesson_id", lessonId)
    .maybeSingle();

  if (script) return script;

  // Need department name for intro
  const { data: lesson } = await supabase
    .from("lessons")
    .select("departments(name)")
    .eq("id", lessonId)
    .single();
  
  const deptName = (lesson?.departments as any)?.name || "General";
  const defaults = getDefaultScript(deptName);

  const { data: newScript, error } = await supabase
    .from("lesson_scripts")
    .insert({ lesson_id: lessonId, ...defaults })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return newScript;
}

export async function saveScript(lessonId: string, formData: FormData) {
  const supabase = await createClient();
  const updates: Record<string, string> = {};
  formData.forEach((value, key) => {
    updates[key] = String(value);
  });

  const { error } = await supabase
    .from("lesson_scripts")
    .update(updates)
    .eq("lesson_id", lessonId);

  if (error) throw new Error(error.message);
  revalidatePath(`/lessons/${lessonId}/script`);
}

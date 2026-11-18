"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function addScene(lessonId: string, formData: FormData) {
  const supabase = await createClient();
  
  // Get current max position
  const { data: existing } = await supabase
    .from("lesson_scenes")
    .select("position")
    .eq("lesson_id", lessonId)
    .order("position", { ascending: false })
    .limit(1);

  const nextPos = existing && existing.length > 0 ? existing[0].position + 1 : 1;

  const { error } = await supabase.from("lesson_scenes").insert({
    lesson_id: lessonId,
    title: String(formData.get("title") || "New Scene"),
    narration: String(formData.get("narration") || ""),
    visual_description: String(formData.get("visual_description") || ""),
    subtitle_text: String(formData.get("subtitle_text") || ""),
    duration: Number(formData.get("duration") || 5),
    transition: String(formData.get("transition") || "fade"),
    position: nextPos,
  });

  if (error) throw new Error(error.message);
  revalidatePath(`/lessons/${lessonId}/scenes`);
}

export async function updateScene(lessonId: string, sceneId: string, formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("lesson_scenes").update({
    title: String(formData.get("title") || ""),
    narration: String(formData.get("narration") || ""),
    visual_description: String(formData.get("visual_description") || ""),
    subtitle_text: String(formData.get("subtitle_text") || ""),
    duration: Number(formData.get("duration") || 5),
    transition: String(formData.get("transition") || "fade"),
  }).eq("id", sceneId);

  if (error) throw new Error(error.message);
  revalidatePath(`/lessons/${lessonId}/scenes`);
}

export async function deleteScene(lessonId: string, sceneId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("lesson_scenes").delete().eq("id", sceneId);
  if (error) throw new Error(error.message);
  revalidatePath(`/lessons/${lessonId}/scenes`);
}

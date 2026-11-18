"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  department_id: z.string().uuid(),
  title: z.string().trim().min(2, "Title is required"),
  description: z.string().default(""),
  audience: z.string().default(""),
  category: z.string().default(""),
  level: z.enum(["beginner", "elementary", "intermediate", "upper-intermediate", "advanced"]),
  language: z.enum(["english", "french", "bilingual"]),
  target_duration: z.coerce.number().int().min(1).max(60),
  status: z.enum(["draft", "ready", "processing", "completed", "failed"]).default("draft"),
});

function parse(fd: FormData) {
  const { id, ...rest } = Object.fromEntries(fd.entries());
  void id;
  return schema.parse(rest);
}

export async function createLesson(fd: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("lessons").insert(parse(fd)).select("id").single();
  if (error) throw new Error(error.message);
  revalidatePath("/lessons");
  redirect(`/lessons/${data.id}`);
}

export async function updateLesson(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("lessons").update(parse(fd)).eq("id", String(fd.get("id")));
  if (error) throw new Error(error.message);
  revalidatePath("/lessons");
  redirect("/lessons");
}

export async function deleteLesson(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("lessons").delete().eq("id", String(fd.get("id")));
  if (error) throw new Error(error.message);
  revalidatePath("/lessons");
  redirect("/lessons");
}

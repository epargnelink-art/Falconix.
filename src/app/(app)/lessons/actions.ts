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
  level: z.enum(["beginner","elementary","intermediate","upper-intermediate","advanced"]),
  language: z.enum(["english","french","bilingual"]),
  target_duration: z.coerce.number().int().min(1).max(60),
  status: z.enum(["draft","ready","processing","completed","failed"]).default("draft"),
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

export async function createVideo(fd: FormData) {
  const supabase = await createClient();
  const department_id = z.string().uuid().parse(fd.get("department_id"));
  const target_duration = z.coerce.number().int().refine((v) => v === 5 || v === 10).parse(fd.get("target_duration"));
  const title = z.string().parse(fd.get("title"));
  const description = z.string().parse(fd.get("description"));
  const level = z.string().parse(fd.get("level"));
  const language = z.string().parse(fd.get("language"));
  const status = z.string().parse(fd.get("status"));
  const audience = z.string().parse(fd.get("audience"));
  const category = z.string().parse(fd.get("category"));

  const { data, error } = await supabase.from("lessons").insert({
    department_id, title, description, audience, category, level, language, target_duration, status
  }).select("id").single();
  
  if (error) throw new Error(error.message);
  revalidatePath("/lessons");
  redirect(`/lessons/${data.id}/produce`);
}

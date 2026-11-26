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
  let researchText = "";
  try {
    const res = await fetch("http://127.0.0.1:8765/api/research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain: dept?.name?.replace("English for ", "") || "General" })
    });
    const rData = await res.json();
    if (rData.articles) {
      researchText = rData.articles.map((a: any) => `[${a.published}] ${a.title}\n${a.summary}\nSource: ${a.link}`).join("\n\n");
    }
  } catch (e) {
    console.log("Research engine offline or failed.", e);
  }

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
  const target_duration = z.coerce
    .number()
    .int()
    .refine((v) => v === 5 || v === 10, "Duration must be 5 or 10")
    .parse(fd.get("target_duration"));
  const { data: dept } = await supabase
    .from("departments")
    .select("name")
    .eq("id", department_id)
    .single();
  const title = `${dept?.name ?? "English"} - ${new Date().toISOString().slice(0, 10)}`;
  let researchText = "";
  try {
    const res = await fetch("http://127.0.0.1:8765/api/research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain: dept?.name?.replace("English for ", "") || "General" })
    });
    const rData = await res.json();
    if (rData.articles) {
      researchText = rData.articles.map((a: any) => `[${a.published}] ${a.title}\n${a.summary}\nSource: ${a.link}`).join("\n\n");
    }
  } catch (e) {
    console.log("Research engine offline or failed.", e);
  }

  const { data, error } = await supabase
    .from("lessons")
    .insert({
      department_id,
      title,
      description: researchText,
      audience: "",
      category: "",
      level: "intermediate",
      language: "bilingual",
      target_duration,
      status: "draft",
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  revalidatePath("/lessons");
  redirect(`/lessons/${data.id}`);
}

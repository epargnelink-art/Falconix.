"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function saveDepartment(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const { error } = await supabase.from("departments").update({
    description: String(formData.get("description") ?? ""),
    visual_settings: {
      clothing: String(formData.get("clothing") ?? ""),
      background: String(formData.get("background") ?? ""),
    },
  }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/departments");
}

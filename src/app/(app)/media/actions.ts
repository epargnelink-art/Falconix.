"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function uploadMedia(formData: FormData) {
  const supabase = await createClient();
  const file = formData.get("file") as File;
  if (!file) throw new Error("No file provided");

  // Limit to 50MB (Supabase Free tier limit)
  if (file.size > 50 * 1024 * 1024) throw new Error("File exceeds 50MB limit");

  const fileExt = file.name.split('.').pop();
  const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
  const filePath = `uploads/${fileName}`;

  // Upload to Supabase Storage
  const { error: uploadError } = await supabase.storage
    .from("media")
    .upload(filePath, file);

  if (uploadError) throw new Error(uploadError.message);

  // Determine file type
  let fileType = "other";
  if (file.type.startsWith("image/")) fileType = "image";
  else if (file.type.startsWith("audio/")) fileType = "audio";
  else if (file.type.startsWith("video/")) fileType = "video";

  // Save to database
  const { error: dbError } = await supabase.from("media_assets").insert({
    file_name: file.name,
    file_type: fileType,
    bucket: "media",
    storage_path: filePath,
    file_size: file.size,
  });

  if (dbError) throw new Error(dbError.message);
  revalidatePath("/media");
}

export async function deleteMedia(id: string, storagePath: string) {
  const supabase = await createClient();
  
  // Delete from storage
  await supabase.storage.from("media").remove([storagePath]);
  
  // Delete from database
  const { error } = await supabase.from("media_assets").delete().eq("id", id);
  if (error) throw new Error(error.message);
  
  revalidatePath("/media");
}

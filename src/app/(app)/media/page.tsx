import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import MediaLibrary from "@/components/MediaLibrary";

export const instant = false;

async function MediaLoader() {
  const supabase = await createClient();
  const { data } = await supabase.from("media_assets").select("*").order("created_at", { ascending: false });
  return <MediaLibrary initialAssets={data || []} />;
}

export default function Page() {
  return (
    <div className="max-w-6xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Media Library</h1>
        <p className="text-slate-500">Upload images, audio, and video to use in your scenes.</p>
      </header>
      <Suspense fallback={<p className="text-slate-500">Loading media…</p>}>
        <MediaLoader />
      </Suspense>
    </div>
  );
}

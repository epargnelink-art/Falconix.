import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createVideo } from "../actions";

export const instant = false;

const card =
  "rounded-xl border border-slate-300 bg-white p-4 font-medium text-slate-900 peer-checked:border-slate-900 peer-checked:ring-2 peer-checked:ring-slate-900";

async function Wizard() {
  const supabase = await createClient();
  const { data } = await supabase.from("departments").select("id,name").order("position");
  const departments = data ?? [];

  if (departments.length === 0) {
    return <p className="text-slate-500">No domains found.</p>;
  }

  return (
    <form action={createVideo} className="max-w-3xl space-y-8">
      <section>
        <h2 className="mb-3 text-lg font-semibold">Step 1 - Select a domain</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {departments.map((d, i) => (
            <label key={d.id} className="cursor-pointer">
              <input type="radio" name="department_id" value={d.id} defaultChecked={i === 0} className="peer sr-only" />
              <div className={card}>{d.name}</div>
            </label>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Step 2 - Select a video format</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="cursor-pointer">
            <input type="radio" name="target_duration" value="5" defaultChecked className="peer sr-only" />
            <div className={card}>About 5 minutes</div>
          </label>
          <label className="cursor-pointer">
            <input type="radio" name="target_duration" value="10" className="peer sr-only" />
            <div className={card}>About 10 minutes</div>
          </label>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Step 3 - Generate</h2>
        <button className="rounded-lg bg-slate-900 px-6 py-3 font-semibold text-white">
          GENERATE VIDEO
        </button>
        <p className="mt-3 text-sm text-slate-500">
          For now this creates the lesson draft. Video production starts once the local engine is connected.
        </p>
      </section>

      <Link href="/lessons/new/advanced" className="text-sm text-slate-500 underline">
        Advanced lesson form
      </Link>
    </form>
  );
}

export default function Page() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Create video</h1>
      <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
        <Wizard />
      </Suspense>
    </div>
  );
}

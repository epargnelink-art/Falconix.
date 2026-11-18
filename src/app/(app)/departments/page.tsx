import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { saveDepartment } from "./actions";

async function List() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("departments").select("*").order("position");
  if (error) return <p className="text-red-600">Database error: {error.message}</p>;
  return (
    <div className="space-y-4">
      {(data ?? []).map((d) => (
        <form key={d.id} action={saveDepartment} className="space-y-3 rounded-xl bg-white p-5 shadow-sm">
          <input type="hidden" name="id" value={d.id} />
          <h2 className="text-lg font-semibold">{d.name}</h2>
          <label className="block text-sm text-slate-600">Description
            <textarea name="description" defaultValue={d.description} rows={2}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-slate-900" />
          </label>
          <label className="block text-sm text-slate-600">Clothing guidance
            <input name="clothing" defaultValue={d.visual_settings?.clothing ?? ""}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-slate-900" />
          </label>
          <label className="block text-sm text-slate-600">Default background
            <input name="background" defaultValue={d.visual_settings?.background ?? ""}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-slate-900" />
          </label>
          <button className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">Save</button>
        </form>
      ))}
    </div>
  );
}

export default function Page() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Departments</h1>
      <Suspense fallback={<p className="text-slate-500">Loading…</p>}><List /></Suspense>
    </div>
  );
}

import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardContent() {
  await connection();
  const supabase = await createClient();
  const [deps, lessons, exportsRes] = await Promise.all([
    supabase.from("departments").select("id,name,slug,description").order("position"),
    supabase.from("lessons").select("id,title,status,department_id,created_at")
      .order("created_at", { ascending: false }),
    supabase.from("video_exports").select("id", { count: "exact", head: true }),
  ]);

  const error = deps.error || lessons.error || exportsRes.error;
  const all = lessons.data ?? [];
  const count = (s: string) => all.filter((l) => l.status === s).length;
  const stats = [
    { label: "Total lessons", value: all.length },
    { label: "Drafts", value: count("draft") },
    { label: "In production", value: count("processing") + count("ready") },
    { label: "Completed", value: count("completed") },
    { label: "Exported videos", value: exportsRes.count ?? 0 },
  ];

  return (
    <>
      {error && (
        <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
          Database error: {error.message}
        </div>
      )}

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-white p-4 shadow-sm">
            <div className="text-3xl font-bold">{s.value}</div>
            <div className="text-sm text-slate-500">{s.label}</div>
          </div>
        ))}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Departments</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(deps.data ?? []).map((d) => (
            <div key={d.id} className="rounded-xl bg-white p-5 shadow-sm">
              <div className="font-semibold">{d.name}</div>
              <p className="mt-1 text-sm text-slate-500">{d.description}</p>
              <div className="mt-3 text-sm text-slate-700">
                {all.filter((l) => l.department_id === d.id).length} lessons
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Recent lessons</h2>
        {all.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
            No lessons yet. Lesson creation is the next feature we build.
          </div>
        ) : (
          <ul className="divide-y rounded-xl bg-white shadow-sm">
            {all.slice(0, 5).map((l) => (
              <li key={l.id} className="flex justify-between p-4">
                <span>{l.title}</span>
                <span className="text-sm capitalize text-slate-500">{l.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

type Row = {
  id: string;
  title: string;
  status: string;
  level: string;
  target_duration: number;
  departments: { name: string } | null;
};

async function List() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .select("id,title,status,level,target_duration,departments(name)")
    .order("created_at", { ascending: false });
  if (error) return <p className="text-red-600">Database error: {error.message}</p>;
  const rows = (data ?? []) as unknown as Row[];
  if (!rows.length)
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
        No lessons yet. Click “New lesson” to create your first one.
      </div>
    );
  return (
    <ul className="divide-y rounded-xl bg-white shadow-sm">
      {rows.map((l) => (
        <li key={l.id}>
          <Link
            href={`/lessons/${l.id}`}
            className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-slate-50"
          >
            <div>
              <div className="font-medium">{l.title}</div>
              <div className="text-sm text-slate-500">
                {l.departments?.name} · {l.level} · {l.target_duration} min
              </div>
            </div>
            <span className="text-sm capitalize text-slate-500">{l.status}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Page() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Lessons</h1>
        <Link
          href="/lessons/new"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
        >
          New lesson
        </Link>
      </div>
      <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
        <List />
      </Suspense>
    </div>
  );
}

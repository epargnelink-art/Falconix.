"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { createVideo } from "../actions";

const card = "rounded-xl border border-slate-300 bg-white p-4 font-medium text-slate-900 peer-checked:border-slate-900 peer-checked:ring-2 peer-checked:ring-slate-900";

export default function Page() {
  const router = useRouter();
  const [departments, setDepartments] = useState<{id: string, name: string}[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");

  // Fetch the REAL database IDs for the domains
  useEffect(() => {
    const supabase = createClient();
    supabase.from("departments").select("id, name").order("position").then(({ data }) => {
      if (data) setDepartments(data);
    });
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setStatus("Fetching latest research...");

    const fd = new FormData(e.currentTarget);
    const deptId = fd.get("department_id") as string;
    
    // Find the domain name for the research engine
    const dept = departments.find(d => d.id === deptId);
    const domainNameClean = dept ? dept.name.replace("English for ", "").replace("Academic ", "").replace("General ", "") : "General";

    let researchText = "";
    try {
      const res = await fetch("http://127.0.0.1:8765/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: domainNameClean })
      });
      const rData = await res.json();
      if (rData.articles) {
        researchText = rData.articles.map((a: any) => `[${a.published}] ${a.title}\n${a.summary}\nSource: ${a.link}`).join("\n\n");
      }
    } catch (err) {
      console.log("Research engine offline.", err);
      researchText = "Research engine offline. Please write manually.";
    }

    setStatus("Generating lesson...");
    fd.append("description", researchText);
    fd.append("title", `${dept?.name || "Lesson"} - ${new Date().toISOString().slice(0, 10)}`);
    fd.append("level", "intermediate");
    fd.append("language", "bilingual");
    fd.append("status", "draft");
    fd.append("audience", "");
    fd.append("category", "");

    try {
      await createVideo(fd);
    } catch (err: any) {
      alert(err.message);
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Create video</h1>
      <form onSubmit={onSubmit} className="max-w-3xl space-y-8">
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
          <button disabled={loading || departments.length === 0} className="rounded-lg bg-slate-900 px-6 py-3 font-semibold text-white disabled:opacity-50">
            {loading ? status : "GENERATE VIDEO"}
          </button>
        </section>
      </form>
    </div>
  );
}

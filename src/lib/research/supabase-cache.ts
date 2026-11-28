import { createClient } from "@supabase/supabase-js";
import type { Domain, ResearchCache, ResearchPackage } from "./types";

export function supabaseCache(): ResearchCache {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const latest = async (domain: Domain, since: Date) => {
    const { data, error } = await sb
      .from("research_runs")
      .select("payload")
      .eq("domain", domain)
      .gte("created_at", since.toISOString())
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) throw error;
    return (data?.[0]?.payload as ResearchPackage) ?? null;
  };
  return {
    latestToday(domain) {
      const start = new Date();
      start.setUTCHours(0, 0, 0, 0);
      return latest(domain, start);
    },
    latestAny(domain, maxAgeDays) {
      return latest(domain, new Date(Date.now() - maxAgeDays * 86400000));
    },
    async save(pkg) {
      const { error } = await sb.from("research_runs").insert({ domain: pkg.domain, mode: pkg.mode, payload: pkg });
      if (error) throw error;
    },
  };
}

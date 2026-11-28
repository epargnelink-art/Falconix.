import type { SearchProvider } from "../types";
import { fetchWithTimeout } from "../http";

const freshness = (d: number) => (d <= 1 ? "pd" : d <= 7 ? "pw" : d <= 31 ? "pm" : "py");

export const brave: SearchProvider = {
  name: "brave",
  async search(query, { days, maxResults }) {
    const key = process.env.BRAVE_API_KEY;
    if (!key) throw new Error("BRAVE_API_KEY is not set");
    const qs = new URLSearchParams({ q: query, count: String(maxResults), freshness: freshness(days) });
    const res = await fetchWithTimeout(`https://api.search.brave.com/res/v1/news/search?${qs}`, {
      headers: { "X-Subscription-Token": key, Accept: "application/json" },
    });
    const data = await res.json();
    return (data.results ?? []).map((r: any) => ({
      title: r.title,
      url: r.url,
      snippet: r.description ?? "",
      publishedAt: r.page_age ?? null,
    }));
  },
};

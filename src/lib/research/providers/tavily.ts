import type { SearchProvider } from "../types";
import { fetchWithTimeout } from "../http";

export const tavily: SearchProvider = {
  name: "tavily",
  async search(query, { days, maxResults }) {
    const key = process.env.TAVILY_API_KEY;
    if (!key) throw new Error("TAVILY_API_KEY is not set");
    const res = await fetchWithTimeout("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ query, topic: "news", days, max_results: maxResults, search_depth: "basic" }),
    });
    const data = await res.json();
    return (data.results ?? []).map((r: any) => ({
      title: r.title,
      url: r.url,
      snippet: r.content ?? "",
      publishedAt: r.published_date ?? null,
    }));
  },
};

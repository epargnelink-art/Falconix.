import { DOMAIN_CONFIG, tierFor, type DomainConfig } from "./domains";
import { errMsg } from "./http";
import { getProviders } from "./providers";
import { fetchFeed } from "./providers/rss";
import { assess, cluster } from "./verify";
import {
  ResearchUnavailableError,
  type Domain,
  type RawResult,
  type ResearchCache,
  type ResearchPackage,
  type SourceItem,
} from "./types";

const DAY = 86400000;
// Shopping, coupon and promo pages are not news, even on reputable sites.
const COMMERCE = /\b(coupons?|promo codes?|discount codes?|black friday|cyber monday|gift guide|sponsored|advertorial)\b|promo-code|coupon-code|\d+% off|\$\d+ off/i;
const clean = (s: string) => (s ?? "").replace(/\s+/g, " ").trim();

function normalize(raw: RawResult, provider: string, cfg: DomainConfig, windowDays: number, now: number): SourceItem | null {
  if (!raw?.url || !raw?.title) return null;
  let u: URL;
  try {
    u = new URL(raw.url);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol)) return null;
  if (COMMERCE.test(`${raw.title} ${u.pathname}`)) return null;
  u.hash = "";
  [...u.searchParams.keys()].filter((k) => k.startsWith("utm_")).forEach((k) => u.searchParams.delete(k));
  const host = u.hostname.replace(/^www\./, "");
  const ts = raw.publishedAt ? Date.parse(raw.publishedAt) : NaN;
  const publishedAt = Number.isFinite(ts) ? new Date(ts).toISOString() : null;
  if (publishedAt && now - ts > windowDays * DAY) return null;
  if (publishedAt && ts - now > DAY) return null;
  return {
    id: "",
    title: clean(raw.title),
    url: u.toString(),
    host,
    publishedAt,
    snippet: clean(raw.snippet).slice(0, 600),
    provider,
    tier: tierFor(host, cfg),
  };
}

async function searchWithFallback(query: string, days: number, warnings: Set<string>, used: Set<string>) {
  for (const p of getProviders()) {
    try {
      const results = await p.search(query, { days, maxResults: 8 });
      used.add(p.name);
      return results.map((raw) => ({ provider: p.name, raw }));
    } catch (e) {
      warnings.add(`${p.name}: ${errMsg(e)}`);
    }
  }
  return [];
}

export async function runFreshResearch(
  domain: Domain,
  opts: { windowDays?: number; maxTopics?: number } = {}
): Promise<ResearchPackage> {
  const { windowDays = 7, maxTopics = 6 } = opts;
  const cfg = DOMAIN_CONFIG[domain];
  const now = Date.now();
  const warnings = new Set<string>();
  const used = new Set<string>();

  const searchJobs = cfg.queries.map((q) => searchWithFallback(q, windowDays, warnings, used));
  const feedJobs = cfg.feeds.map(async (f) => {
    try {
      const items = await fetchFeed(f);
      used.add("rss");
      return items.map((raw) => ({ provider: "rss", raw }));
    } catch (e) {
      warnings.add(`rss ${new URL(f).host}: ${errMsg(e)}`);
      return [];
    }
  });

  const all = (await Promise.all([...searchJobs, ...feedJobs])).flat();
  const seen = new Set<string>();
  const items: SourceItem[] = [];
  for (const { provider, raw } of all) {
    const it = normalize(raw, provider, cfg, windowDays, now);
    if (it && !seen.has(it.url)) {
      seen.add(it.url);
      items.push(it);
    }
  }

  if (items.length === 0) {
    throw new ResearchUnavailableError("providers_failed", `No usable results. ${[...warnings].join(" | ")}`.trim());
  }

  const assessed = cluster(items).map((g) => assess(g, windowDays, now));
  const topics = assessed
    .filter((t) => t.status !== "unverified")
    .sort((a, b) => b.score - a.score)
    .slice(0, maxTopics)
    .map((t, i) => ({ ...t, id: `t${i + 1}` }));

  const dropped = assessed.length - assessed.filter((t) => t.status !== "unverified").length;
  if (dropped > 0) warnings.add(`${dropped} unverified story group(s) were excluded.`);

  if (topics.length === 0) {
    throw new ResearchUnavailableError("no_verifiable_topics", "Results were found, but none could be verified with reliable sources.");
  }

  return {
    domain,
    generatedAt: new Date(now).toISOString(),
    mode: "fresh",
    windowDays,
    providersUsed: [...used],
    warnings: [...warnings],
    stale: false,
    requiresHumanReview: cfg.requiresHumanReview,
    topics,
  };
}

export async function getResearch(
  domain: Domain,
  opts: { mode?: "cached" | "fresh"; cache?: ResearchCache; windowDays?: number; maxTopics?: number; maxStaleDays?: number } = {}
): Promise<ResearchPackage> {
  const { mode = "cached", cache, maxStaleDays = 3 } = opts;
  if (mode === "cached" && cache) {
    const hit = await cache.latestToday(domain).catch(() => null);
    if (hit) return { ...hit, mode: "cached" };
  }
  try {
    const pkg = await runFreshResearch(domain, opts);
    await cache?.save(pkg).catch(() => undefined);
    return pkg;
  } catch (e) {
    const old = cache ? await cache.latestAny(domain, maxStaleDays).catch(() => null) : null;
    if (old) {
      return { ...old, mode: "cached", stale: true, warnings: [...old.warnings, `Using stale research from ${old.generatedAt}: ${errMsg(e)}`] };
    }
    throw e;
  }
}

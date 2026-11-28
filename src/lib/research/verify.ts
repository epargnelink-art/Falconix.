import type { SourceItem, Topic, TopicStatus } from "./types";

const STOP = new Set(
  "a an the and or of to in on for with at by from as is are was were be been it its this that new says say said after over into about amid vs".split(" ")
);

export function tokens(s: string): Set<string> {
  return new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
}

function overlap(a: Set<string>, b: Set<string>) {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  const uni = a.size + b.size - inter;
  return { inter, score: uni ? inter / uni : 0 };
}

export function baseDomain(host: string): string {
  const p = host.split(".");
  if (p.length <= 2) return host;
  const sld = p[p.length - 2];
  const tld = p[p.length - 1];
  if (tld.length === 2 && ["co", "com", "org", "gov", "ac", "net"].includes(sld)) return p.slice(-3).join(".");
  return p.slice(-2).join(".");
}

export function cluster(items: SourceItem[]): SourceItem[][] {
  const groups: { tok: Set<string>; items: SourceItem[] }[] = [];
  for (const it of items) {
    const t = tokens(it.title);
    let best = -1;
    let bestScore = 0;
    groups.forEach((g, i) => {
      const { inter, score } = overlap(t, g.tok);
      if (inter >= 2 && score > bestScore) {
        best = i;
        bestScore = score;
      }
    });
    if (best >= 0 && bestScore >= 0.3) {
      groups[best].items.push(it);
      t.forEach((w) => groups[best].tok.add(w));
    } else groups.push({ tok: t, items: [it] });
  }
  return groups.map((g) => g.items);
}

export function assess(group: SourceItem[], windowDays: number, now = Date.now()): Omit<Topic, "id"> {
  const dated = group.filter((i) => i.publishedAt);
  const hosts = new Set(dated.map((i) => baseDomain(i.host)));
  const official = dated.some((i) => i.tier === 1);
  const reputable = new Set(dated.filter((i) => i.tier <= 2).map((i) => baseDomain(i.host)));

  let status: TopicStatus = "unverified";
  if (hosts.size >= 2 && (official || reputable.size >= 2)) status = "verified";
  else if (dated.length > 0 && (official || reputable.size >= 1)) status = "single_source";

  const newest = dated.length ? Math.max(...dated.map((i) => Date.parse(i.publishedAt!))) : 0;
  const ageDays = newest ? (now - newest) / 86400000 : windowDays;
  const recency = Math.exp(-ageDays / Math.max(1, windowDays / 2));
  const score = recency * 3 + hosts.size + (official ? 2 : 0) + (status === "verified" ? 2 : 0);

  const sources = [...dated].sort(
    (a, b) => a.tier - b.tier || Date.parse(b.publishedAt ?? "0") - Date.parse(a.publishedAt ?? "0")
  );
  return {
    headline: (sources[0] ?? group[0]).title,
    status,
    score,
    independentSources: hosts.size,
    hasOfficialSource: official,
    sources,
  };
}

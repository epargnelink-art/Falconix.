import { XMLParser } from "fast-xml-parser";
import type { RawResult } from "../types";
import { fetchWithTimeout } from "../http";

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text" });

const txt = (v: any): string =>
  v == null ? "" : typeof v === "string" || typeof v === "number" ? String(v) : v["#text"] ? String(v["#text"]) : "";
const strip = (s: string) => s.replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

function linkOf(l: any): string {
  if (!l) return "";
  if (typeof l === "string") return l;
  if (Array.isArray(l)) return linkOf(l.find((x: any) => x?.["@_rel"] !== "self") ?? l[0]);
  return l["@_href"] ?? txt(l);
}

export async function fetchFeed(url: string): Promise<RawResult[]> {
  const res = await fetchWithTimeout(url, {
    headers: { "User-Agent": "FalconixResearch/1.0", Accept: "application/rss+xml, application/atom+xml, text/xml" },
  });
  const doc = parser.parse(await res.text());
  const items = doc?.rss?.channel?.item ?? doc?.feed?.entry ?? doc?.["rdf:RDF"]?.item ?? [];
  const list = Array.isArray(items) ? items : [items];
  return list.slice(0, 40).map((it: any) => ({
    title: strip(txt(it.title)),
    url: linkOf(it.link).trim(),
    snippet: strip(txt(it.description ?? it.summary ?? it["content:encoded"])),
    publishedAt: txt(it.pubDate ?? it.published ?? it.updated ?? it["dc:date"]) || null,
  }));
}

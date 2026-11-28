export const DOMAINS = ["medicine", "technology", "business", "travel", "academic", "general"] as const;
export type Domain = (typeof DOMAINS)[number];

export interface RawResult {
  title: string;
  url: string;
  snippet: string;
  publishedAt?: string | null;
}

export interface SearchProvider {
  name: string;
  search(query: string, opts: { days: number; maxResults: number }): Promise<RawResult[]>;
}

export interface SourceItem {
  id: string;
  title: string;
  url: string;
  host: string;
  publishedAt: string | null;
  snippet: string;
  provider: string;
  tier: 1 | 2 | 3;
}

export type TopicStatus = "verified" | "single_source" | "unverified";

export interface Topic {
  id: string;
  headline: string;
  status: TopicStatus;
  score: number;
  independentSources: number;
  hasOfficialSource: boolean;
  sources: SourceItem[];
}

export interface ResearchPackage {
  domain: Domain;
  generatedAt: string;
  mode: "cached" | "fresh";
  windowDays: number;
  providersUsed: string[];
  warnings: string[];
  stale: boolean;
  requiresHumanReview: boolean;
  topics: Topic[];
}

export interface ResearchCache {
  latestToday(domain: Domain): Promise<ResearchPackage | null>;
  latestAny(domain: Domain, maxAgeDays: number): Promise<ResearchPackage | null>;
  save(pkg: ResearchPackage): Promise<void>;
}

export class ResearchUnavailableError extends Error {
  code: "providers_failed" | "no_verifiable_topics";
  constructor(code: "providers_failed" | "no_verifiable_topics", message: string) {
    super(message);
    this.code = code;
  }
}

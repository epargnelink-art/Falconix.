import type { Domain } from "./types";

export interface DomainConfig {
  label: string;
  queries: string[];
  feeds: string[];
  official: string[];
  reputable: string[];
  requiresHumanReview: boolean;
}

const WIRE = ["reuters.com", "apnews.com", "bbc.com", "bbc.co.uk"];

export const DOMAIN_CONFIG: Record<Domain, DomainConfig> = {
  medicine: {
    label: "English for Medicine",
    queries: ["medical research news this week", "public health announcement WHO CDC", "new treatment approved by regulators"],
    feeds: ["https://www.who.int/rss-feeds/news-english.xml", "https://feeds.bbci.co.uk/news/health/rss.xml", "https://www.nature.com/nature.rss"],
    official: ["who.int", "cdc.gov", "nih.gov", "nhs.uk", "fda.gov", "ema.europa.eu", "gov.uk"],
    reputable: [...WIRE, "nature.com", "thelancet.com", "nejm.org", "bmj.com", "statnews.com", "science.org"],
    requiresHumanReview: true,
  },
  technology: {
    label: "English for Technology",
    queries: ["major technology news this week", "artificial intelligence announcement", "cybersecurity incident news"],
    feeds: ["https://feeds.bbci.co.uk/news/technology/rss.xml", "https://feeds.arstechnica.com/arstechnica/index"],
    official: ["nist.gov", "cisa.gov", "europa.eu", "gov.uk", "ieee.org"],
    reputable: [...WIRE, "arstechnica.com", "theverge.com", "wired.com", "techcrunch.com", "technologyreview.com"],
    requiresHumanReview: false,
  },
  business: {
    label: "English for Business",
    queries: ["global economy news this week", "central bank interest rate decision", "company earnings merger acquisition news"],
    feeds: ["https://feeds.bbci.co.uk/news/business/rss.xml"],
    official: ["imf.org", "worldbank.org", "oecd.org", "federalreserve.gov", "ecb.europa.eu", "bankofengland.co.uk", "sec.gov"],
    reputable: [...WIRE, "ft.com", "bloomberg.com", "economist.com", "wsj.com", "cnbc.com"],
    requiresHumanReview: false,
  },
  travel: {
    label: "English for Travel",
    queries: ["travel news airlines airports this week", "travel advisory update", "tourism destination news"],
    feeds: ["https://www.theguardian.com/uk/travel/rss", "https://www.cntraveler.com/feed/rss"],
    official: ["travel.state.gov", "gov.uk", "iata.org", "unwto.org", "untourism.int", "europa.eu"],
    reputable: [...WIRE, "theguardian.com", "cntraveler.com", "lonelyplanet.com", "skift.com"],
    requiresHumanReview: false,
  },
  academic: {
    label: "Academic English",
    queries: ["higher education news this week", "new research study published universities", "international students scholarship policy"],
    feeds: ["https://feeds.bbci.co.uk/news/education/rss.xml", "https://www.nature.com/nature.rss"],
    official: ["unesco.org", "oecd.org", "ed.gov", "gov.uk"],
    reputable: [...WIRE, "nature.com", "science.org", "timeshighereducation.com", "universityworldnews.com", "insidehighered.com", "theguardian.com"],
    requiresHumanReview: false,
  },
  general: {
    label: "General English",
    queries: ["world news today", "science and environment news", "culture and society news"],
    feeds: ["https://feeds.bbci.co.uk/news/world/rss.xml", "https://feeds.npr.org/1001/rss.xml"],
    official: ["un.org", "who.int", "gov.uk"],
    reputable: [...WIRE, "npr.org", "theguardian.com", "aljazeera.com"],
    requiresHumanReview: false,
  },
};

const hostIn = (host: string, list: string[]) => list.some((d) => host === d || host.endsWith("." + d));

export function tierFor(host: string, cfg: DomainConfig): 1 | 2 | 3 {
  if (hostIn(host, cfg.official)) return 1;
  if (hostIn(host, cfg.reputable)) return 2;
  return 3;
}

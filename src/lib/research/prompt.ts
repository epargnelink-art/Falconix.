import type { ResearchPackage, SourceItem } from "./types";

const RULES = `SOURCE RULES (mandatory):
- Use ONLY facts stated in the sources below. Do not add numbers, dates, names or claims from memory.
- Put a citation like [S2] after every factual sentence.
- Topics marked "verified" may be stated plainly. Topics marked "single_source" must be attributed ("According to ...").
- If the sources do not support a point, leave it out. Do not pad the lesson.
- Language teaching (vocabulary, grammar, pronunciation, exercises) does not need citations; facts do.
- End with a "Sources" list using the [S#] ids.
- This is an English-language lesson, not professional advice (no medical, legal or financial instructions).`;

export function buildSourceBackedContext(pkg: ResearchPackage) {
  const sourceMap: Record<string, SourceItem> = {};
  const lines: string[] = [];
  let n = 0;
  pkg.topics.forEach((t, i) => {
    lines.push(`TOPIC ${i + 1} [${t.status}]: ${t.headline}`);
    t.sources.slice(0, 4).forEach((s) => {
      const id = `S${++n}`;
      sourceMap[id] = s;
      lines.push(`  [${id}] ${s.host} | ${s.publishedAt?.slice(0, 10) ?? "undated"} | ${s.title}`);
      lines.push(`      ${s.url}`);
      lines.push(`      "${s.snippet}"`);
    });
  });
  const stale = pkg.stale ? `\nNOTE: this research is stale (generated ${pkg.generatedAt}). Say so in the lesson notes.` : "";
  return { contextText: `${RULES}${stale}\n\nRESEARCH (${pkg.domain}, ${pkg.generatedAt.slice(0, 10)}):\n${lines.join("\n")}`, sourceMap };
}

export function validateLessonCitations(lesson: string, sourceMap: Record<string, SourceItem>) {
  const cited = [...lesson.matchAll(/\[(S\d+)\]/g)].map((m) => m[1]);
  const problems: string[] = [];
  if (cited.length === 0) problems.push("Lesson contains no source citations.");
  for (const id of new Set(cited)) if (!sourceMap[id]) problems.push(`Cites unknown source ${id}.`);
  return { ok: problems.length === 0, problems };
}

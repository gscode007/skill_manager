/** Tokenizing for heuristic relevance: lowercase, drop stopwords, light stemming. */

const STOP = new Set(
  (
    "a an the and or but of to in on for with from by at as is are be been being it its this that these those " +
    "i me my we our you your he she they them their what which who whom how when where why can could should would will " +
    "do does did done not no so than then there here into onto out up down over under about some any all each every " +
    "just very also only more most other such own same too via per vs etc me need needs want wants like " +
    "skill skills agent agents claude ai llm"
  ).split(/\s+/),
);

/** Words that carry little intent on their own; still matched, but weighted down. */
const WEAK = new Set(
  "better good great best make makes making turn turns create creates help helps use using used write writes writing build builds get gets generate new tool tools thing things way ways easy simple quick fast work works"
    .split(/\s+/)
    .map(stem),
);

/** A few synonyms so heuristic mode isn't purely lexical. Values are run through stem() below. */
const SYNONYM_WORDS: Record<string, string[]> = {
  website: ["site", "web", "webpage", "url", "page", "landing"],
  site: ["website", "web", "webpage", "url"],
  commit: ["conventional"],
  messag: ["msg"],
  test: ["testing", "tdd"],
  doc: ["documentation", "readme"],
  pr: ["pull", "review"],
  ui: ["interface", "frontend", "component"],
  frontend: ["ui", "react", "css"],
  token: ["variable", "theme"],
  style: ["styling", "css", "theme"],
  image: ["picture", "photo"],
  slide: ["deck", "presentation", "pptx"],
  presentation: ["slide", "deck", "pptx"],
  spreadsheet: ["xlsx", "excel", "csv"],
  database: ["db", "sql", "postgres"],
  security: ["secure", "vulnerability", "audit"],
  debug: ["bug", "fix"],
};
let synonyms: Record<string, string[]> | undefined;

export function stem(word: string): string {
  let w = word.toLowerCase();
  if (w.length > 4 && w.endsWith("ies")) w = w.slice(0, -3) + "y";
  else if (w.length > 4 && /(ss|x|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us") && !w.endsWith("is")) w = w.slice(0, -1);
  if (w.length > 6 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 5 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 5 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}

/** Raw lowercase words (letters/digits), splitting kebab/snake/camel case. */
export function words(text: string): string[] {
  return text
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter((w) => w.length > 0);
}

/** Content terms (stemmed, stopwords removed), in order, with duplicates. */
export function terms(text: string): string[] {
  return words(text)
    .filter((w) => w.length >= 2 && !STOP.has(w))
    .map(stem);
}

export function isWeak(stemmed: string): boolean {
  return WEAK.has(stemmed);
}

export function synonymsOf(stemmed: string): string[] {
  synonyms ??= Object.fromEntries(Object.entries(SYNONYM_WORDS).map(([k, v]) => [k, v.map(stem)]));
  return synonyms[stemmed] ?? [];
}

export interface QueryTerm {
  stem: string;
  /** The word as the user wrote it, for why-lines. */
  word: string;
  weight: number;
  variants: string[];
}

/** Turn a plain-English description (plus optional extra keywords) into weighted terms. */
export function queryTerms(description: string, extra: string[] = []): { primary: QueryTerm[]; extra: QueryTerm[]; phrases: [string, string][] } {
  const seen = new Set<string>();
  const primary: QueryTerm[] = [];
  const ordered: string[] = [];
  for (const w of words(description)) {
    if (w.length < 2 || STOP.has(w)) continue;
    const s = stem(w);
    ordered.push(s);
    if (seen.has(s)) continue;
    seen.add(s);
    primary.push({ stem: s, word: w, weight: isWeak(s) ? 0.35 : 1, variants: [s, ...synonymsOf(s)] });
  }
  const phrases: [string, string][] = [];
  for (let i = 0; i + 1 < ordered.length; i++) {
    const a = ordered[i] as string;
    const b = ordered[i + 1] as string;
    if (!isWeak(a) && !isWeak(b)) phrases.push([a, b]);
  }
  const extraTerms: QueryTerm[] = [];
  for (const w of extra.flatMap((e) => words(e))) {
    if (w.length < 2 || STOP.has(w)) continue;
    const s = stem(w);
    if (seen.has(s)) continue;
    seen.add(s);
    extraTerms.push({ stem: s, word: w, weight: 0.5, variants: [s] });
  }
  return { primary, extra: extraTerms, phrases };
}

/** Strong (non-weak) words of a description, for building search queries. */
export function searchKeywords(description: string): string[] {
  return queryTerms(description).primary.filter((t) => t.weight === 1).map((t) => t.word);
}

import { createHash } from "node:crypto";
import { queryTerms, terms, type QueryTerm } from "./text.ts";
import type { RepoMeta, ScoredCandidate } from "./types.ts";

export interface RelevanceResult {
  /** 0–10 */
  relevance: number;
  /** User's words that matched in the name/description. */
  matchedHead: string[];
  /** User's words that matched only in the body. */
  matchedBody: string[];
}

/**
 * Heuristic relevance (0–10) of a skill to a plain-English request, judged from the
 * skill's own name/description/body, never the repo name. Used unless Claude ranks in-session.
 */
export function heuristicRelevance(
  query: string,
  skill: { name: string; description: string; body: string },
  extraKeywords: string[] = [],
): RelevanceResult {
  const q = queryTerms(query, extraKeywords);
  const head = terms(`${skill.name.replace(/[-_]/g, " ")} ${skill.description}`);
  const body = terms(skill.body);
  const headSet = new Set(head);
  const bodySet = new Set(body);
  const matchedHead: string[] = [];
  const matchedBody: string[] = [];

  const cover = (ts: QueryTerm[], record: boolean): number => {
    let got = 0;
    let total = 0;
    for (const t of ts) {
      total += t.weight;
      if (t.variants.some((v) => headSet.has(v))) {
        got += t.weight;
        if (record) matchedHead.push(t.word);
      } else if (t.variants.some((v) => bodySet.has(v))) {
        got += t.weight * 0.4;
        if (record) matchedBody.push(t.word);
      }
    }
    return total ? got / total : 0;
  };

  const primaryCov = cover(q.primary, true);
  const extraCov = q.extra.length ? cover(q.extra, false) : primaryCov;

  // Exact phrases ("design system", "commit messag") separate a real match from two loose words.
  let bonus = 0;
  for (const [a, b] of q.phrases) {
    if (adjacent(head, a, b)) bonus += 0.2;
    else if (adjacent(body, a, b)) bonus += 0.1;
  }
  bonus = Math.min(0.3, bonus);

  const raw = primaryCov * 0.75 + extraCov * 0.1 + bonus;
  return { relevance: round1(Math.min(10, raw * 10)), matchedHead, matchedBody };
}

function adjacent(seq: string[], a: string, b: string): boolean {
  for (let i = 0; i + 1 < seq.length; i++) if (seq[i] === a && seq[i + 1] === b) return true;
  return false;
}

/** 0–1. Recent pushes score high; archived scores 0; many open issues on a stale repo costs. */
export function maintenanceScore(meta: RepoMeta | undefined, now = Date.now()): number {
  if (!meta) return 0.5;
  if (meta.archived) return 0;
  const days = (now - Date.parse(meta.pushedAt)) / 86_400_000;
  let s = days <= 60 ? 1 : days >= 730 ? 0 : 1 - (days - 60) / 670;
  if (meta.openIssues > 30 && s < 0.5) s *= 0.7;
  return round2(s);
}

/** 0–1. Stars (log scale), well-formed frontmatter, and a body with real instructions. */
export function qualityScore(meta: RepoMeta | undefined, wellFormed: boolean, body: string): number {
  const stars = meta ? Math.min(1, Math.log10(meta.stars + 1) / 3.5) : 0.2;
  const lines = body.split("\n").filter((l) => l.trim()).length;
  const structured = /^\s*(#{1,4} |[-*] |\d+\. )/m.test(body);
  const instructions = lines >= 10 && structured ? 1 : lines >= 5 ? 0.5 : 0;
  return round2(stars * 0.5 + (wellFormed ? 0.3 : 0) + instructions * 0.2);
}

/** Keep at most `perRepo` results from any one repo, so one big collection can't fill the list. */
export function capPerRepo<T extends { repo: string }>(sorted: T[], perRepo: number): T[] {
  const n = new Map<string, number>();
  return sorted.filter((c) => {
    const k = c.repo.toLowerCase();
    n.set(k, (n.get(k) ?? 0) + 1);
    return (n.get(k) as number) <= perRepo;
  });
}

/**
 * A repo's stars say something about a skill inside it only when the repo is about skills or
 * agents, or the skill is the whole repo. A popular library that ships one skill file doesn't count.
 */
export function starsSpeakForSkill(c: Pick<ScoredCandidate, "meta" | "pathInRepo">): boolean {
  if (!c.meta) return false;
  if (c.pathInRepo === "") return true;
  return /skill|claude|agent|codex|cursor|prompt|llm|copilot|\bai\b/i.test(`${c.meta.repo} ${c.meta.description}`);
}

const logNorm = (n: number, full: number) => Math.min(1, Math.log10(Math.max(0, n) + 1) / Math.log10(full + 1));

/**
 * 0–1. skills.sh installs weigh most (real use), then GitHub stars, then Hacker News points.
 * A signal that wasn't looked up is left out of the average rather than counted as zero.
 */
export function popularityScore(c: Pick<ScoredCandidate, "meta" | "signals" | "pathInRepo">): number {
  const parts: [value: number, weight: number][] = [];
  if (c.signals?.installs !== undefined) parts.push([logNorm(c.signals.installs, 100_000), 0.5]);
  if (c.meta && starsSpeakForSkill(c)) parts.push([logNorm(c.meta.stars, 10_000), 0.35]);
  if (c.signals?.hnPoints !== undefined) parts.push([logNorm(c.signals.hnPoints, 1_000), 0.15]);
  if (!parts.length) return 0.2;
  const total = parts.reduce((s, [, w]) => s + w, 0);
  return round2(parts.reduce((s, [v, w]) => s + v * w, 0) / total);
}

export const WEIGHTS = { relevance: 0.45, popularity: 0.4, maintenance: 0.15 };

/** Order within a relevance tier: relevance still leads, but popularity counts for nearly as much. */
export function blendedScore(relevance: number, popularity: number, maintenance: number): number {
  return round2((relevance / 10) * WEIGHTS.relevance + popularity * WEIGHTS.popularity + maintenance * WEIGHTS.maintenance);
}

/** Relevance at or above this is a strong match. */
export const STRONG_RELEVANCE = 8;

export const tierOf = (relevance: number): "strong" | "good" => (relevance >= STRONG_RELEVANCE ? "strong" : "good");

/** Strong matches first, then by blended score. A popular, clearly relevant skill beats an obscure one that scored a hair higher. */
export function byTierThenScore(a: ScoredCandidate, b: ScoredCandidate): number {
  const ta = a.relevance >= STRONG_RELEVANCE ? 1 : 0;
  const tb = b.relevance >= STRONG_RELEVANCE ? 1 : 0;
  return tb - ta || b.score - a.score;
}

/** Hacker News points in the last 30 days that make a skill "trending". */
export const TRENDING_POINTS = 20;
/** Fewer skills.sh installs than this counts as underused. */
export const UNDERUSED_INSTALLS = 500;

export const isTrending = (c: Pick<ScoredCandidate, "signals">) => (c.signals?.hnRecentPoints ?? 0) >= TRENDING_POINTS;

/**
 * Useful but underused: a strong, well-made, maintained match that people notice
 * (100+ stars or 30+ Hacker News points) but that few have installed through skills.sh.
 */
export function isUnderused(c: Pick<ScoredCandidate, "signals" | "meta" | "pathInRepo" | "relevance" | "quality" | "maintenance">): boolean {
  const installs = c.signals?.installs;
  if (installs === undefined || installs >= UNDERUSED_INSTALLS) return false;
  if (c.relevance < STRONG_RELEVANCE || c.quality < 0.6 || c.maintenance < 0.5) return false;
  return (starsSpeakForSkill(c) && (c.meta?.stars ?? 0) >= 100) || (c.signals?.hnPoints ?? 0) >= 30;
}

/** One-line "why it matches" for heuristic mode. */
export function heuristicWhy(r: RelevanceResult, description: string): string {
  const desc = description ? truncate(description, 110) : "(no description)";
  // A match in the name or description needs no label: the card shows both.
  if (r.matchedHead.length) return desc;
  if (r.matchedBody.length) return `Mentions ${r.matchedBody.map((w) => `"${w}"`).join(", ")} in its instructions: ${desc}`;
  return desc;
}

export function truncate(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…";
}

/** Hash of a skill file's content, insensitive to whitespace and case, so copies collapse. */
export function contentHash(text: string): string {
  const norm = text.replace(/^﻿/, "").toLowerCase().replace(/\s+/g, " ").trim();
  return createHash("sha256").update(norm).digest("hex").slice(0, 16);
}

/** Better original first: more skills.sh installs, then more stars, then more recent, then non-fork. */
function preferOriginal(a: ScoredCandidate, b: ScoredCandidate): number {
  const ia = a.signals?.installs ?? -1;
  const ib = b.signals?.installs ?? -1;
  if (ia !== ib) return ib - ia;
  const sa = a.meta?.stars ?? -1;
  const sb = b.meta?.stars ?? -1;
  if (sa !== sb) return sb - sa;
  const pa = a.meta ? Date.parse(a.meta.pushedAt) : 0;
  const pb = b.meta ? Date.parse(b.meta.pushedAt) : 0;
  if (pa !== pb) return pb - pa;
  const fa = Number(a.meta?.fork ?? false);
  const fb = Number(b.meta?.fork ?? false);
  if (fa !== fb) return fa - fb;
  // Same repo, mirrored folder: the plain skills/x beats .openclaw/skills/x.
  return hiddenDepth(a.pathInRepo) - hiddenDepth(b.pathInRepo);
}

const hiddenDepth = (p: string) => p.split("/").filter((s) => s.startsWith(".")).length;

/**
 * Collapse duplicates: same repo+path, same content hash, or same name+description
 * (lightly edited forks/copies). Keeps the most-starred, most-recent original and
 * merges the `sources` lists.
 */
export function dedupe(cands: ScoredCandidate[]): ScoredCandidate[] {
  const groups: ScoredCandidate[][] = [];
  const index = new Map<string, number>();
  for (const c of cands) {
    const keys = [
      `path:${c.repo.toLowerCase()}/${c.pathInRepo.toLowerCase()}`,
      `hash:${c.contentHash}`,
      `nd:${c.name.toLowerCase()}|${c.description.toLowerCase().replace(/\s+/g, " ").slice(0, 200)}`,
      // The same skill mirrored in one repo for another tool, often with lightly reworded text.
      `rn:${c.repo.toLowerCase()}|${c.format}|${c.name.toLowerCase()}`,
    ];
    const hit = keys.map((k) => index.get(k)).find((g) => g !== undefined);
    const g = hit ?? groups.push([]) - 1;
    (groups[g] as ScoredCandidate[]).push(c);
    for (const k of keys) if (!index.has(k)) index.set(k, g);
  }
  return groups.map((g) => {
    const sorted = [...g].sort(preferOriginal);
    const best = { ...(sorted[0] as ScoredCandidate) };
    best.sources = [...new Set(g.flatMap((c) => c.sources))];
    return best;
  });
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

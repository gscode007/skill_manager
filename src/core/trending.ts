import { createAdapters } from "./adapters/index.ts";
import { GitHub, ghToken, pMap } from "./github.ts";
import { dedupe, isTrending, isUnderused, maintenanceScore, popularityScore, qualityScore, starsSpeakForSkill, truncate } from "./rank.ts";
import { bodyOf, markInstalled, toCandidate } from "./scout.ts";
import { HOSTS, Web, hnBuzz, hnRecentSkillRepos, installsIndex, installsKey, skillsShSearch } from "./signals.ts";
import { repoPointers, repoSearch, skillFilePath, type Pointer } from "./sources.ts";
import { Cache, loadConfig, loadManifest, type Config } from "./state.ts";
import type { Env, InstalledSkill, RepoMeta, ScoredCandidate } from "./types.ts";

/**
 * "What's worth a look right now", for the empty Find page: skill repos gaining stars fast
 * (GitHub, created in the last 90 days) or getting posted on Hacker News, read and scored,
 * with the ones you already have left out. Useful-but-underused skills lead.
 */
export interface TrendingOptions {
  installed: InstalledSkill[];
  onProgress?: (msg: string) => void;
  limit?: number;
  /** Injected for tests. */
  github?: GitHub;
  web?: Web;
  config?: Config;
}

export interface TrendingResult {
  items: ScoredCandidate[];
  /** Repos looked at before reading skills. */
  considered: number;
  webSent?: string;
  warnings: string[];
  elapsedMs: number;
}

const NEW_REPO_DAYS = 90;
const REPO_CAP = 16;
const SKILLS_PER_REPO = 2;

/** Stars per day since creation; repos under a week old count as a week, so a launch-day spike doesn't dominate. */
export function starsPerDay(meta: RepoMeta, now = Date.now()): number {
  if (!meta.createdAt) return 0;
  const days = Math.max(7, (now - Date.parse(meta.createdAt)) / 86_400_000);
  return Math.round((meta.stars / days) * 10) / 10;
}

/** Order for the feed: underused first, then trending, then by stars per day and Hacker News points. */
export function trendOrder(a: ScoredCandidate, b: ScoredCandidate): number {
  const rank = (c: ScoredCandidate) => (c.underused ? 2 : 0) + (c.trending ? 1 : 0);
  return rank(b) - rank(a) || heat(b) - heat(a);
}

const heat = (c: ScoredCandidate) => (c.starsPerDay ?? 0) + (c.signals?.hnRecentPoints ?? 0) / 10;

export async function trending(env: Env, o: TrendingOptions): Promise<TrendingResult> {
  const t0 = Date.now();
  const say = o.onProgress ?? (() => undefined);
  const cfg = o.config ?? (await loadConfig(env));
  const warnings: string[] = [];
  const warn = (e: unknown, what: string) => {
    const msg = `${what}: ${e instanceof Error ? e.message : String(e)}`;
    if (!warnings.includes(msg)) warnings.push(msg);
  };
  const cache = Cache.for(env, cfg.cacheTtlHours);
  const gh = o.github ?? new GitHub({ token: await ghToken(), cache });
  const web = o.web ?? (o.github ? undefined : new Web({ cache }));
  const useSkillsSh = !!web && cfg.web?.skillsSh !== false;
  const useHn = !!web && cfg.web?.hackerNews !== false;

  // 1. Repos: new skill repos by stars (GitHub topics), and repos posted on Hacker News lately.
  say("looking for skill repos gaining stars on GitHub");
  const since = new Date(Date.now() - NEW_REPO_DAYS * 86_400_000).toISOString().slice(0, 10);
  const metas = new Map<string, RepoMeta>();
  await pMap(cfg.repoTopics, 2, async (topic) => {
    try {
      for (const m of await repoSearch(gh, `topic:${topic} created:>${since} sort:stars`, 15)) metas.set(m.repo, m);
    } catch (e) {
      warn(e, `GitHub topic ${topic}`);
    }
  });
  let hnPoints = new Map<string, number>();
  if (web && useHn) {
    say("checking recent Hacker News posts about agent skills");
    try {
      hnPoints = await hnRecentSkillRepos(web);
    } catch (e) {
      warn(e, "Hacker News");
    }
    const missing = [...hnPoints.keys()].filter((r) => !metas.has(r)).slice(0, 10);
    await pMap(missing, 5, async (r) => metas.set(r, await gh.repoMeta(r)));
  }

  // 2. The hottest repos that are about skills, not big libraries that happen to ship one.
  const now = Date.now();
  const repos = [...metas.values()]
    .filter((m) => !m.archived && !m.fork && starsSpeakForSkill({ meta: m, pathInRepo: "skills" }))
    .sort((a, b) => starsPerDay(b, now) + (hnPoints.get(b.repo) ?? 0) / 10 - (starsPerDay(a, now) + (hnPoints.get(a.repo) ?? 0) / 10))
    .slice(0, REPO_CAP);

  // 3. A couple of skills from each: plain folders first, tool mirrors (.openclaw/…) last.
  say(`reading skills from ${repos.length} repos`);
  const pointers = (await pMap(repos, 4, (m) => repoPointers(gh, m))).flatMap((ps) =>
    (ps ?? [])
      .sort((a, b) => hidden(a) - hidden(b) || a.pathInRepo.length - b.pathInRepo.length)
      .filter(uniqueName())
      .slice(0, SKILLS_PER_REPO),
  );
  const adapters = createAdapters(env);
  const fetched = (
    await pMap(pointers, 12, async (p: Pointer) => {
      const text = await gh.raw(p.repo, p.ref, skillFilePath(p));
      return text ? toCandidate(p, text, adapters) : undefined;
    })
  ).filter((c): c is ScoredCandidate => !!c);

  // 4. Installs (skills.sh) and Hacker News buzz, then score.
  if (web && useSkillsSh) {
    say(`looking up installs for ${fetched.length} skills on skills.sh (sends their public names)`);
    const idx = new Map<string, number>();
    const looked = new Set<string>();
    await pMap([...new Set(fetched.map((c) => c.name))], 5, async (name) => {
      try {
        for (const [k, v] of installsIndex(await skillsShSearch(web, name, 20))) idx.set(k, Math.max(idx.get(k) ?? 0, v));
        looked.add(name);
      } catch (e) {
        warn(e, "skills.sh installs");
      }
    });
    for (const c of fetched) {
      const n = idx.get(installsKey(c.repo, c.name));
      if (n !== undefined || looked.has(c.name)) c.signals = { ...c.signals, installs: n ?? 0 };
    }
  }
  if (web && useHn) {
    await pMap([...new Set(fetched.map((c) => c.repo))], 6, async (r) => {
      try {
        const b = await hnBuzz(web, r);
        for (const c of fetched) if (c.repo === r) c.signals = { ...c.signals, hnPosts: b.posts, hnPoints: b.points, hnRecentPoints: b.recentPoints };
      } catch (e) {
        warn(e, "Hacker News");
      }
    });
  }
  for (const c of fetched) {
    c.maintenance = maintenanceScore(c.meta);
    c.quality = qualityScore(c.meta, c.wellFormed, bodyOf(c.excerpt));
    c.popularity = popularityScore(c);
    c.starsPerDay = c.meta ? starsPerDay(c.meta, now) : 0;
    // No query to match here: "relevant" means well made, so underused leans on quality instead.
    c.relevance = 10;
    c.why = c.description ? truncate(c.description, 140) : "(no description)";
    if (isTrending(c) || c.starsPerDay >= 5) c.trending = true;
    if (isUnderused(c)) c.underused = true;
  }

  // 5. Leave out what you have, keep well-made ones, order.
  const marked = await markInstalled(dedupe(fetched), o.installed, await loadManifest(env));
  const items = marked
    .filter((c) => !c.installed && c.quality >= 0.5)
    .sort(trendOrder)
    .slice(0, o.limit ?? 12);

  const sent: string[] = [];
  if (web?.contacted.has(HOSTS.skillsSh)) sent.push(`public skill names to ${HOSTS.skillsSh}`);
  if (web?.contacted.has(HOSTS.hackerNews)) sent.push(`fixed topic words and public repo names to ${HOSTS.hackerNews}`);
  return {
    items,
    considered: repos.length,
    ...(sent.length ? { webSent: sent.join("; ") } : {}),
    warnings,
    elapsedMs: Date.now() - t0,
  };
}

const hidden = (p: Pointer) => p.pathInRepo.split("/").filter((s) => s.startsWith(".")).length;

/** Keep the first pointer per skill folder name within one repo's list. */
function uniqueName() {
  const seen = new Set<string>();
  return (p: Pointer) => {
    const k = (p.pathInRepo.split("/").pop() ?? "").toLowerCase();
    return !seen.has(k) && !!seen.add(k);
  };
}

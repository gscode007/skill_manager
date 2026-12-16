import type { Cache } from "./state.ts";

/**
 * Popularity signals from outside GitHub. Each one receives only the search words or a public
 * owner/repo name, never anything about this machine or the installed skills.
 *  - skills.sh: install counts per skill (how much a skill is used)
 *  - Hacker News (hn.algolia.com): posts linking a repo, and their points (how much it is talked about)
 */
export const HOSTS = { skillsSh: "skills.sh", hackerNews: "hn.algolia.com" } as const;

export interface SkillsShHit {
  /** owner/repo */
  repo: string;
  /** The skill's folder/name inside the repo. */
  skillId: string;
  name: string;
  installs: number;
}

export interface HnBuzz {
  posts: number;
  points: number;
  /** Points from posts in the last 30 days: the trending signal. */
  recentPoints: number;
}

export interface WebOptions {
  cache?: Cache;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

/** Small JSON client for the non-GitHub sources, cached like the GitHub client. */
export class Web {
  private f: typeof fetch;
  private cache?: Cache;
  readonly now: () => number;
  /** Hosts actually contacted this run (cache hits excluded), for the privacy note. */
  readonly contacted = new Set<string>();

  constructor(o: WebOptions = {}) {
    this.f = o.fetchImpl ?? fetch;
    this.cache = o.cache;
    this.now = o.now ?? Date.now;
  }

  async json<T>(url: string): Promise<T> {
    const key = `web:${url}`;
    const hit = await this.cache?.get<T>(key);
    if (hit !== undefined) return hit;
    this.contacted.add(new URL(url).host);
    const res = await this.f(url, { headers: { "User-Agent": "skill-manager", Accept: "application/json" }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
    const body = (await res.json()) as T;
    await this.cache?.set(key, body);
    return body;
  }
}

interface SkillsShResponse {
  skills?: { source?: string; skillId?: string; name?: string; installs?: number }[];
}

/** skills.sh search: skills matching the words, with install counts. */
export async function skillsShSearch(web: Web, query: string, limit = 20): Promise<SkillsShHit[]> {
  const r = await web.json<SkillsShResponse>(`https://skills.sh/api/search?q=${encodeURIComponent(query)}&limit=${limit}`);
  return (r.skills ?? [])
    .filter((s) => typeof s.source === "string" && /^[\w.-]+\/[\w.-]+$/.test(s.source) && s.skillId)
    .map((s) => ({ repo: s.source as string, skillId: s.skillId as string, name: s.name || (s.skillId as string), installs: Math.max(0, Number(s.installs) || 0) }));
}

interface HnResponse {
  hits?: { points?: number | null; created_at_i?: number; url?: string | null }[];
}

/** Posts on Hacker News whose link points into this GitHub repo. */
export async function hnBuzz(web: Web, repo: string): Promise<HnBuzz> {
  const q = encodeURIComponent(`github.com/${repo}`);
  const r = await web.json<HnResponse>(`https://hn.algolia.com/api/v1/search?query=${q}&restrictSearchableAttributes=url&tags=story&hitsPerPage=50`);
  const cutoff = web.now() / 1000 - 30 * 86400;
  const needle = `github.com/${repo.toLowerCase()}`;
  // Algolia matches loosely; keep only links into this exact repo.
  const hits = (r.hits ?? []).filter((h) => {
    const u = (h.url ?? "").toLowerCase();
    const i = u.indexOf(needle);
    return i >= 0 && /^($|[/?#])/.test(u.slice(i + needle.length));
  });
  return hits.reduce<HnBuzz>(
    (b, h) => ({
      posts: b.posts + 1,
      points: b.points + (h.points ?? 0),
      recentPoints: b.recentPoints + ((h.created_at_i ?? 0) >= cutoff ? (h.points ?? 0) : 0),
    }),
    { posts: 0, points: 0, recentPoints: 0 },
  );
}

const GH_REPO = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?(?:[/?#]|$)/i;

/**
 * Discovery: GitHub repos linked from Hacker News posts about these words (plus "skill"),
 * most-upvoted first. Finds skills people are talking about that GitHub search ranks low.
 */
export async function hnRepos(web: Web, query: string, cap = 4): Promise<{ repo: string; points: number }[]> {
  const q = encodeURIComponent(`${query} skill`);
  const r = await web.json<HnResponse>(`https://hn.algolia.com/api/v1/search?query=${q}&tags=story&hitsPerPage=30`);
  const best = new Map<string, number>();
  for (const h of r.hits ?? []) {
    const m = GH_REPO.exec(h.url ?? "");
    if (!m) continue;
    const repo = m[1] as string;
    best.set(repo, Math.max(best.get(repo) ?? 0, h.points ?? 0));
  }
  return [...best].sort((a, b) => b[1] - a[1]).slice(0, cap).map(([repo, points]) => ({ repo, points }));
}

/**
 * Trending feed: GitHub repos linked from Hacker News posts about agent skills in the last `days`,
 * with the points those posts earned. No user input goes out, only these fixed topic words.
 */
export async function hnRecentSkillRepos(web: Web, days = 60): Promise<Map<string, number>> {
  const since = Math.floor(web.now() / 1000 - days * 86400);
  const topics = ["claude skill", "agent skills", "claude code skills", "SKILL.md"];
  const best = new Map<string, number>();
  for (const t of topics) {
    const r = await web.json<HnResponse>(
      `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(t)}&tags=story&numericFilters=created_at_i>${since}&hitsPerPage=50`,
    );
    for (const h of r.hits ?? []) {
      const m = GH_REPO.exec(h.url ?? "");
      if (m) best.set(m[1] as string, Math.max(best.get(m[1] as string) ?? 0, h.points ?? 0));
    }
  }
  return best;
}

/** Index skills.sh hits by repo + skill name, for matching fetched candidates. */
export function installsIndex(hits: SkillsShHit[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const h of hits) {
    for (const id of [h.skillId, h.name]) {
      const k = installsKey(h.repo, id);
      m.set(k, Math.max(m.get(k) ?? 0, h.installs));
    }
  }
  return m;
}

export const installsKey = (repo: string, skill: string) => `${repo.toLowerCase()}|${skill.toLowerCase().replace(/[^a-z0-9]/g, "")}`;

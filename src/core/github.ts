import { execFile } from "node:child_process";
import { readStoredToken } from "./githubAuth.ts";
import type { Cache } from "./state.ts";
import type { RepoMeta } from "./types.ts";

export class RateLimitedError extends Error {
  constructor(
    public what: string,
    public resetInSec: number,
  ) {
    super(`GitHub rate limit hit for ${what} (resets in ~${Math.ceil(resetInSec / 60)} min)`);
  }
}

export class AuthRequiredError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type TokenSource = "env" | "gh" | "app";

/**
 * GitHub token and where it came from: GH_TOKEN / GITHUB_TOKEN, then `gh auth token` (the gh CLI login),
 * then the widget's own sign-in (githubAuth.ts, for machines without gh). Never logged.
 */
export async function ghTokenWithSource(): Promise<{ token: string; source: TokenSource } | undefined> {
  const env = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (env) return { token: env, source: "env" };
  const gh = await new Promise<string | undefined>((resolve) => {
    execFile("gh", ["auth", "token"], { timeout: 5000, windowsHide: true }, (err, stdout) => {
      const t = String(stdout ?? "").trim();
      resolve(err || !t ? undefined : t);
    });
  });
  if (gh) return { token: gh, source: "gh" };
  const stored = await readStoredToken();
  return stored ? { token: stored, source: "app" } : undefined;
}

export async function ghToken(): Promise<string | undefined> {
  return (await ghTokenWithSource())?.token;
}

export interface GitHubOptions {
  token?: string;
  cache?: Cache;
  fetchImpl?: typeof fetch;
  /** Longest we'll wait out a rate limit before giving up on a request. */
  maxWaitMs?: number;
}

/**
 * Thin GitHub REST + raw-content client. Uses the gh CLI's token when signed in;
 * works unauthenticated with lower limits (and no code search).
 */
export class GitHub {
  readonly authed: boolean;
  private token?: string;
  private cache?: Cache;
  private f: typeof fetch;
  private maxWaitMs: number;
  /** Requests made to the network this run (excludes cache hits), for reporting. */
  calls = { api: 0, raw: 0, cached: 0 };

  constructor(o: GitHubOptions = {}) {
    this.token = o.token;
    this.authed = !!o.token;
    this.cache = o.cache;
    this.f = o.fetchImpl ?? fetch;
    this.maxWaitMs = o.maxWaitMs ?? 8000;
  }

  /**
   * GET an api.github.com path (with query string). Cached unless `fresh`.
   * Retries once on a short rate-limit wait.
   */
  async api<T>(pathAndQuery: string, what = pathAndQuery, fresh = false): Promise<T> {
    const key = `api:${pathAndQuery}`;
    const hit = fresh ? undefined : await this.cache?.get<T>(key);
    if (hit !== undefined) {
      this.calls.cached++;
      return hit;
    }
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "skill-manager",
    };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    for (let attempt = 0; ; attempt++) {
      this.calls.api++;
      const res = await this.f(`https://api.github.com${pathAndQuery}`, { headers, signal: AbortSignal.timeout(15000) });
      if (res.ok) {
        const body = (await res.json()) as T;
        await this.cache?.set(key, body);
        return body;
      }
      if (res.status === 401 && !this.token) throw new AuthRequiredError(`${what} needs GitHub sign-in (run: gh auth login)`);
      if (res.status === 403 || res.status === 429) {
        const waitSec = rateLimitWait(res.headers);
        if (waitSec !== undefined) {
          if (attempt === 0 && waitSec * 1000 <= this.maxWaitMs) {
            await sleep(waitSec * 1000 + 250);
            continue;
          }
          throw new RateLimitedError(what, waitSec);
        }
      }
      if (res.status === 422 && pathAndQuery.startsWith("/search/code") && !this.token) {
        throw new AuthRequiredError("code search needs GitHub sign-in (run: gh auth login)");
      }
      throw new Error(`GitHub ${res.status} for ${what}`);
    }
  }

  /** Raw file contents from raw.githubusercontent.com (no API quota). undefined on 404. Cached. */
  async raw(repo: string, ref: string, filePath: string): Promise<string | undefined> {
    const key = `raw:${repo}@${ref}:${filePath}`;
    const hit = await this.cache?.get<{ text: string | null }>(key);
    if (hit !== undefined) {
      this.calls.cached++;
      return hit.text ?? undefined;
    }
    this.calls.raw++;
    const url = `https://raw.githubusercontent.com/${repo}/${encodeURI(ref)}/${filePath.split("/").map(encodeURIComponent).join("/")}`;
    const res = await this.f(url, { headers: { "User-Agent": "skill-manager" }, signal: AbortSignal.timeout(15000) });
    if (res.status === 404) {
      await this.cache?.set(key, { text: null });
      return undefined;
    }
    if (!res.ok) throw new Error(`raw ${res.status} for ${repo}/${filePath}`);
    const text = await res.text();
    await this.cache?.set(key, { text });
    return text;
  }

  async repoMeta(repo: string): Promise<RepoMeta> {
    const r = await this.api<GhRepo>(`/repos/${repo}`, `repo ${repo}`);
    return toRepoMeta(r);
  }

  /** Resolve a ref (branch, tag, HEAD) to its current commit and root tree SHA. Never cached: used for pinning and update checks. */
  async commit(repo: string, ref: string): Promise<{ sha: string; tree: string }> {
    const c = await this.api<{ sha: string; commit: { tree: { sha: string } } }>(
      `/repos/${repo}/commits/${encodeURIComponent(ref)}`,
      `commit ${repo}@${ref}`,
      true,
    );
    return { sha: c.sha, tree: c.commit.tree.sha };
  }

  /** Recursive tree at an immutable commit SHA (safe to cache), with entry types and object SHAs. */
  async treeEntries(repo: string, sha: string): Promise<{ entries: TreeEntry[]; truncated: boolean }> {
    const t = await this.api<{ tree: TreeEntry[]; truncated?: boolean }>(
      `/repos/${repo}/git/trees/${sha}?recursive=1`,
      `tree ${repo}@${sha.slice(0, 7)}`,
    );
    return { entries: t.tree, truncated: !!t.truncated };
  }

  /** One directory listing via the contents API (fallback when a recursive tree is truncated). */
  async contents(repo: string, sha: string, dir: string): Promise<{ path: string; type: string; sha: string; size: number }[]> {
    const p = dir.split("/").map(encodeURIComponent).join("/");
    return this.api(`/repos/${repo}/contents/${p}?ref=${sha}`, `contents ${repo}/${dir}`);
  }

  /** Raw bytes of a file at a commit. Uncached (installs are rare and the content is immutable). */
  async rawBytes(repo: string, sha: string, filePath: string): Promise<Buffer> {
    this.calls.raw++;
    const url = `https://raw.githubusercontent.com/${repo}/${sha}/${filePath.split("/").map(encodeURIComponent).join("/")}`;
    const res = await this.f(url, { headers: { "User-Agent": "skill-manager" }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`raw ${res.status} for ${repo}/${filePath}`);
    return Buffer.from(await res.arrayBuffer());
  }

  /** Every file path in a repo (recursive tree at ref). */
  async tree(repo: string, ref = "HEAD"): Promise<string[]> {
    const t = await this.api<{ tree: { path: string; type: string }[]; truncated?: boolean }>(
      `/repos/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
      `tree ${repo}`,
    );
    return t.tree.filter((e) => e.type === "blob").map((e) => e.path);
  }
}

export interface TreeEntry {
  path: string;
  type: "blob" | "tree" | "commit";
  mode?: string;
  sha: string;
  size?: number;
}

export interface GhRepo {
  full_name: string;
  stargazers_count: number;
  pushed_at: string;
  open_issues_count: number;
  fork: boolean;
  archived: boolean;
  description: string | null;
  default_branch?: string;
  created_at?: string;
}

export function toRepoMeta(r: GhRepo): RepoMeta {
  return {
    repo: r.full_name,
    stars: r.stargazers_count,
    pushedAt: r.pushed_at,
    openIssues: r.open_issues_count,
    fork: r.fork,
    archived: r.archived,
    description: r.description ?? "",
    ...(r.created_at ? { createdAt: r.created_at } : {}),
  };
}

/** Seconds to wait if this 403/429 is a rate limit; undefined if it's some other 403. */
export function rateLimitWait(h: Headers, now = Date.now()): number | undefined {
  const retryAfter = h.get("retry-after");
  if (retryAfter && /^\d+$/.test(retryAfter)) return Number(retryAfter);
  if (h.get("x-ratelimit-remaining") === "0") {
    const reset = Number(h.get("x-ratelimit-reset"));
    if (reset > 0) return Math.max(1, Math.ceil(reset - now / 1000));
    return 60;
  }
  return undefined;
}

/** Map with bounded concurrency; failures become undefined (reported by caller). */
export async function pMap<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<(R | undefined)[]> {
  const out: (R | undefined)[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      try {
        out[idx] = await fn(items[idx] as T);
      } catch {
        out[idx] = undefined;
      }
    }
  });
  await Promise.all(workers);
  return out;
}

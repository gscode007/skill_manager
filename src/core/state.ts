import { createHash } from "node:crypto";
import { DEFAULT_AI, type AiSettings } from "./ai.ts";
import { promises as fs } from "node:fs";
import path from "node:path";
import { readJson } from "./fsutil.ts";
import { stateDir } from "./paths.ts";
import type { Env, Scope, SkillFormat, ToolId } from "./types.ts";

export interface CuratedSource {
  /** "awesome-list": a markdown README linking to skill folders. "marketplace": a .claude-plugin/marketplace.json. */
  kind: "awesome-list" | "marketplace";
  repo: string;
  path: string;
  ref?: string;
}

export interface Config {
  sources: CuratedSource[];
  /** Topics searched with `gh search repos`. */
  repoTopics: string[];
  /** Optional AI step (DeepSeek). The key comes only from the DEEPSEEK_API_KEY env var, never this file. */
  ai: AiSettings;
  /** Outside popularity sources. Each receives only search words or public repo/skill names. */
  web: { skillsSh: boolean; hackerNews: boolean };
  cacheTtlHours: number;
  maxResults: number;
  minRelevance: number;
}

export const DEFAULT_CONFIG: Config = {
  sources: [
    { kind: "marketplace", repo: "anthropics/skills", path: ".claude-plugin/marketplace.json" },
    { kind: "awesome-list", repo: "travisvn/awesome-claude-skills", path: "README.md" },
    { kind: "awesome-list", repo: "ComposioHQ/awesome-claude-skills", path: "README.md" },
    { kind: "awesome-list", repo: "VoltAgent/awesome-agent-skills", path: "README.md" },
  ],
  repoTopics: ["claude-skills", "agent-skills", "claude-code-skills", "cursor-rules"],
  ai: DEFAULT_AI,
  web: { skillsSh: true, hackerNews: true },
  cacheTtlHours: 24,
  maxResults: 8,
  minRelevance: 6,
};

/** Load ~/.skill-manager/config.json merged over defaults; writes the defaults on first use so they're editable. */
export async function loadConfig(env: Env): Promise<Config> {
  const file = path.join(stateDir(env), "config.json");
  const user = await readJson<Partial<Config>>(file);
  if (!user) {
    await writeJson(file, DEFAULT_CONFIG).catch(() => undefined);
    return DEFAULT_CONFIG;
  }
  const { models: _ignored, ...rest } = user as Partial<Config> & { models?: unknown };
  return { ...DEFAULT_CONFIG, ...rest, ai: { ...DEFAULT_AI, ...(user.ai ?? {}) }, web: { ...DEFAULT_CONFIG.web, ...(user.web ?? {}) } };
}

export async function writeJson(file: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  await fs.rename(tmp, file);
}

/** File cache under ~/.skill-manager/cache, keyed by any string, with a TTL. */
export class Cache {
  constructor(
    private dir: string,
    private ttlMs: number,
  ) {}

  static for(env: Env, ttlHours: number): Cache {
    return new Cache(path.join(stateDir(env), "cache"), ttlHours * 3600_000);
  }

  private file(key: string): string {
    return path.join(this.dir, createHash("sha1").update(key).digest("hex") + ".json");
  }

  async get<T>(key: string): Promise<T | undefined> {
    const hit = await readJson<{ at: number; value: T }>(this.file(key));
    if (!hit || Date.now() - hit.at > this.ttlMs) return undefined;
    return hit.value;
  }

  async set(key: string, value: unknown): Promise<void> {
    await writeJson(this.file(key), { at: Date.now(), key, value }).catch(() => undefined);
  }
}

export interface LastSearchEntry {
  n: number;
  /** One-line reason, when the ranker supplied one. */
  why?: string;
  name: string;
  repo: string;
  pathInRepo: string;
  ref: string;
  format: SkillFormat;
  tools: ToolId[];
  url: string;
}

export interface LastSearch {
  query: string;
  at: string;
  /** The numbered list "install <n>" resolves against. */
  results: LastSearchEntry[];
  /** Raw candidates from `find --raw`, before the caller ranked them with `skills rank`. */
  candidates?: (LastSearchEntry & { why?: string })[];
  /** True once `skills rank` has replaced `results` with the caller's choice. */
  ranked?: boolean;
}

export const lastSearchFile = (env: Env) => path.join(stateDir(env), "last-search.json");

export async function saveLastSearch(env: Env, s: LastSearch): Promise<void> {
  await writeJson(lastSearchFile(env), s);
}

export async function loadLastSearch(env: Env): Promise<LastSearch | undefined> {
  return readJson<LastSearch>(lastSearchFile(env));
}

/** One skill this tool installed. */
export interface ManifestEntry {
  /** Name as installed (may be "<name>-2" after a collision). */
  name: string;
  /** Name in the upstream frontmatter. */
  upstreamName: string;
  tool: ToolId;
  scope: Scope;
  /** Installed folder (skill-md) or file (cursor-mdc). */
  path: string;
  format: SkillFormat;
  source: "github" | "local";
  /** owner/repo for github; absolute source path for local. */
  repo: string;
  pathInRepo: string;
  ref: string;
  /** Pinned commit SHA ("local" for local sources). */
  sha: string;
  /** Git tree SHA of the skill folder at `sha`: an update check compares only this. */
  treeSha?: string;
  /** Hash of the upstream SKILL.md/.mdc (as scout computes it), to spot upgrades in search results. */
  contentHash: string;
  /** sha256 per file, relative to the skill folder, to summarise what an update changes. */
  files: Record<string, string>;
  installedAt: string;
  scanVerdict: "clean" | "flagged-approved";
}

const manifestFile = (env: Env) => path.join(stateDir(env), "manifest.json");

export async function loadManifest(env: Env): Promise<ManifestEntry[]> {
  const m = await readJson<{ skills?: ManifestEntry[] }>(manifestFile(env));
  return m?.skills ?? [];
}

export async function saveManifest(env: Env, skills: ManifestEntry[]): Promise<void> {
  await writeJson(manifestFile(env), { version: 1, skills });
}

/**
 * A flagged download waiting for the user's go-ahead. Approval (`--yes`) applies only to this
 * exact quarantined copy: its digest must still match what was scanned and shown.
 */
export interface PendingApproval {
  sourceKey: string;
  quarantineDir: string;
  digest: string;
  createdAt: string;
}

const pendingFile = (env: Env) => path.join(stateDir(env), "pending.json");

export async function loadPending(env: Env): Promise<PendingApproval[]> {
  return (await readJson<PendingApproval[]>(pendingFile(env))) ?? [];
}

export async function savePending(env: Env, p: PendingApproval[]): Promise<void> {
  await writeJson(pendingFile(env), p);
}

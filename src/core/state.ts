import { createHash } from "node:crypto";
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
  models: { expand: string; rank: string; security: string };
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
  models: { expand: "claude-haiku-5-5", rank: "claude-haiku-5-5", security: "claude-sonnet-5-5" },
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
  return { ...DEFAULT_CONFIG, ...user, models: { ...DEFAULT_CONFIG.models, ...(user.models ?? {}) } };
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
  results: LastSearchEntry[];
}

export const lastSearchFile = (env: Env) => path.join(stateDir(env), "last-search.json");

export async function saveLastSearch(env: Env, s: LastSearch): Promise<void> {
  await writeJson(lastSearchFile(env), s);
}

export async function loadLastSearch(env: Env): Promise<LastSearch | undefined> {
  return readJson<LastSearch>(lastSearchFile(env));
}

/** One skill this tool installed (written in Phase 3; read by scout to spot upgrades). */
export interface ManifestEntry {
  name: string;
  tool: ToolId;
  scope: Scope;
  path: string;
  repo: string;
  pathInRepo: string;
  sha: string;
  contentHash: string;
  installedAt: string;
  scanVerdict: string;
}

export async function loadManifest(env: Env): Promise<ManifestEntry[]> {
  const m = await readJson<{ skills?: ManifestEntry[] }>(path.join(stateDir(env), "manifest.json"));
  return m?.skills ?? [];
}

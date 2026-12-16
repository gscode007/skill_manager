import { promises as fs } from "node:fs";
import path from "node:path";
import { pMap } from "./github.ts";
import { getInventory } from "./inventory.ts";
import { tildify } from "./paths.ts";
import { contentHash } from "./rank.ts";
import { loadManifest } from "./state.ts";
import type { Env, InstalledSkill, ToolId } from "./types.ts";

/**
 * Installed-skill housekeeping: copies of the same skill inside one tool (each one costs context
 * and can shadow the other), and roughly how much of every session the skill list takes up.
 * Read-only: removal goes through uninstall(), which moves to trash.
 */
export interface CleanupSkill {
  name: string;
  tool: ToolId;
  scope: InstalledSkill["scope"];
  origin: InstalledSkill["origin"];
  plugin?: string;
  /** Shown with ~ for the home folder; uninstall resolves it back. */
  path: string;
  readOnly: boolean;
  managed: boolean;
  /** Rough tokens the tool spends listing this skill (name + description) in every session. */
  tokens: number;
}

export interface DuplicateGroup {
  tool: ToolId;
  /** same-content: identical files, safe to drop the extras; same-name: one name, different files, so the user decides. */
  reason: "same-content" | "same-name";
  keep: CleanupSkill;
  /** Copies that could go. Read-only ones (plugin/system) are listed but can't be removed here. */
  extra: CleanupSkill[];
}

export interface CleanupReport {
  tools: { tool: ToolId; label: string; skills: number; tokens: number }[];
  /** Longest descriptions: the biggest per-session cost. */
  heaviest: CleanupSkill[];
  duplicates: DuplicateGroup[];
  /** What removing every removable extra copy would save. */
  savable: { skills: number; tokens: number };
}

/** About 4 characters a token, plus a few for how the tool lists each entry. Deliberately rough. */
export const listingTokens = (name: string, description: string) => Math.ceil((name.length + description.length) / 4) + 6;

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export async function cleanupReport(env: Env): Promise<CleanupReport> {
  const [inv, manifest] = await Promise.all([getInventory(env), loadManifest(env)]);
  const managed = new Set(manifest.map((m) => path.resolve(m.path).toLowerCase()));
  const row = (s: InstalledSkill): CleanupSkill => ({
    name: s.name,
    tool: s.tool,
    scope: s.scope,
    origin: s.origin,
    ...(s.plugin ? { plugin: s.plugin } : {}),
    path: tildify(s.path, env.home),
    readOnly: s.readOnly,
    managed: managed.has(path.resolve(s.path).toLowerCase()),
    tokens: listingTokens(s.name, s.description),
  });

  const duplicates: DuplicateGroup[] = [];
  for (const t of inv.tools) {
    const hashes = new Map<InstalledSkill, string>();
    await pMap(t.skills, 16, async (s) => {
      const file = s.format === "skill-md" ? path.join(s.path, "SKILL.md") : s.path;
      hashes.set(s, contentHash(await fs.readFile(file, "utf8")));
    });
    duplicates.push(...groupDuplicates(t.tool, t.skills, hashes, row));
  }

  const all = inv.tools.flatMap((t) => t.skills.map(row));
  // Only identical copies count as savable: a same-name skill may be a different, wanted skill.
  const removable = duplicates.filter((g) => g.reason === "same-content").flatMap((g) => g.extra.filter((s) => !s.readOnly));
  return {
    tools: inv.tools.map((t) => ({ tool: t.tool, label: t.label, skills: t.skills.length, tokens: t.skills.reduce((n, s) => n + listingTokens(s.name, s.description), 0) })),
    heaviest: [...all].sort((a, b) => b.tokens - a.tokens).slice(0, 10),
    duplicates,
    savable: { skills: removable.length, tokens: removable.reduce((n, s) => n + s.tokens, 0) },
  };
}

/**
 * Group one tool's skills: identical content first, then same name with different content.
 * The copy to keep: one you can't remove anyway (plugin/system), then the one this app manages,
 * then your own global copy, then the shortest path.
 */
export function groupDuplicates(
  tool: ToolId,
  skills: InstalledSkill[],
  hashes: Map<InstalledSkill, string>,
  row: (s: InstalledSkill) => CleanupSkill,
): DuplicateGroup[] {
  const rank = (s: CleanupSkill) => [s.readOnly ? 0 : 1, s.managed ? 0 : 1, s.origin === "user" && s.scope === "global" ? 0 : 1, s.path.length] as const;
  const better = (a: CleanupSkill, b: CleanupSkill) => {
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return (ra[i] as number) - (rb[i] as number);
    return 0;
  };
  const out: DuplicateGroup[] = [];
  const grouped = new Set<InstalledSkill>();
  const by = (k: (s: InstalledSkill) => string | undefined, reason: DuplicateGroup["reason"]) => {
    const m = new Map<string, InstalledSkill[]>();
    for (const s of skills) {
      if (grouped.has(s)) continue;
      const v = k(s);
      if (v) m.set(v, [...(m.get(v) ?? []), s]);
    }
    for (const g of m.values()) {
      if (g.length < 2) continue;
      g.forEach((s) => grouped.add(s));
      const [keep, ...extra] = g.map(row).sort(better);
      out.push({ tool, reason, keep: keep as CleanupSkill, extra });
    }
  };
  by((s) => hashes.get(s), "same-content");
  by((s) => key(s.name), "same-name");
  return out;
}

import path from "node:path";
import { isDir, readJson, readSkillRoot, subdirs } from "../fsutil.ts";
import { assertSafeName } from "../paths.ts";
import type { Env, InstalledSkill, Scope, SkillCandidate, ToolAdapter } from "../types.ts";
import { checkSkillMd } from "./common.ts";

interface InstalledPluginsFile {
  plugins?: Record<string, Array<{ scope?: string; installPath?: string; projectPath?: string }>>;
}

/** "superpowers@claude-plugins-official" -> "superpowers" */
export function pluginName(key: string): string {
  return key.split("@")[0] || key;
}

/**
 * Synced plugin dirs look like `prompt`, `prompt~g2`: the same plugin at
 * different generations. Keep only the highest generation of each.
 */
export function latestGenerations(dirNames: string[]): Map<string, string> {
  const best = new Map<string, { dir: string; gen: number }>();
  for (const dir of dirNames) {
    const m = /^(.*?)(?:~g(\d+))?$/.exec(dir);
    const base = m?.[1] || dir;
    const gen = m?.[2] ? Number(m[2]) : 0;
    const cur = best.get(base);
    if (!cur || gen > cur.gen) best.set(base, { dir, gen });
  }
  return new Map([...best].map(([k, v]) => [k, v.dir]));
}

export class ClaudeCodeAdapter implements ToolAdapter {
  readonly id = "claude-code" as const;
  readonly label = "Claude Code";
  constructor(private env: Env) {}

  private get configDir() {
    return path.join(this.env.home, ".claude");
  }

  async detect(): Promise<boolean> {
    return isDir(this.configDir);
  }

  installDir(scope: Scope, name: string): string {
    assertSafeName(name);
    const base = scope === "global" ? this.configDir : path.join(this.env.projectDir, ".claude");
    return path.join(base, "skills", name);
  }

  accepts(c: SkillCandidate): boolean {
    return c.format === "skill-md";
  }

  postInstallCheck(p: string) {
    return checkSkillMd(p);
  }

  notes(): string[] {
    return [];
  }

  async listInstalled(): Promise<InstalledSkill[]> {
    const base = { tool: this.id, origin: "user", readOnly: false } as const;
    const out = [
      ...(await readSkillRoot(path.join(this.configDir, "skills"), { ...base, scope: "global" })),
      ...(await readSkillRoot(path.join(this.env.projectDir, ".claude", "skills"), { ...base, scope: "project" })),
      ...(await this.listPluginSkills()),
    ];
    return out;
  }

  private async listPluginSkills(): Promise<InstalledSkill[]> {
    const pluginsDir = path.join(this.configDir, "plugins");
    const out: InstalledSkill[] = [];
    const seenRoots = new Set<string>();
    const addRoot = async (root: string, plugin: string, scope: Scope) => {
      const key = path.resolve(root).toLowerCase();
      if (seenRoots.has(key)) return;
      seenRoots.add(key);
      out.push(...(await readSkillRoot(root, { tool: this.id, scope, origin: "plugin", plugin, readOnly: true })));
    };

    // Marketplace plugins: installed_plugins.json points at the active installPath of each.
    const file = await readJson<InstalledPluginsFile>(path.join(pluginsDir, "installed_plugins.json"));
    for (const [key, entries] of Object.entries(file?.plugins ?? {})) {
      for (const e of entries ?? []) {
        if (!e.installPath) continue;
        if (e.scope === "project" && e.projectPath && path.resolve(e.projectPath) !== this.env.projectDir) continue;
        await addRoot(path.join(e.installPath, "skills"), pluginName(key), e.scope === "project" ? "project" : "global");
      }
    }

    // claude.ai-synced plugins: plugins/synced/<account>/<plugin>[~gN]/skills/<skill>/SKILL.md
    const syncedDir = path.join(pluginsDir, "synced");
    for (const account of await subdirs(syncedDir)) {
      const acctDir = path.join(syncedDir, account);
      for (const [plugin, dir] of latestGenerations(await subdirs(acctDir))) {
        await addRoot(path.join(acctDir, dir, "skills"), plugin, "global");
      }
    }
    return out;
  }
}

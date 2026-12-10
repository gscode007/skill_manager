import { createAdapters } from "./adapters/index.ts";
import type { Env, InstalledSkill, ToolId } from "./types.ts";

export interface ToolInventory {
  tool: ToolId;
  label: string;
  detected: boolean;
  skills: InstalledSkill[];
  notes: string[];
}

export interface Inventory {
  projectDir: string;
  tools: ToolInventory[];
}

/** Every installed skill across every known tool. */
export async function getInventory(env: Env, only?: ToolId[]): Promise<Inventory> {
  const adapters = createAdapters(env).filter((a) => !only || only.includes(a.id));
  const tools = await Promise.all(
    adapters.map(async (a) => {
      const detected = await a.detect();
      return {
        tool: a.id,
        label: a.label,
        detected,
        skills: detected ? await a.listInstalled() : [],
        notes: a.notes(),
      };
    }),
  );
  return { projectDir: env.projectDir, tools };
}

export interface SkillGroup {
  key: string;
  heading: string;
  root: string;
  skills: InstalledSkill[];
}

/** Group a tool's skills by where they live (root dir), preserving discovery order. */
export function groupSkills(skills: InstalledSkill[]): SkillGroup[] {
  const groups = new Map<string, SkillGroup>();
  for (const s of skills) {
    const key = `${s.origin}|${s.plugin ?? ""}|${s.scope}|${s.root}`;
    let g = groups.get(key);
    if (!g) {
      const heading =
        s.origin === "plugin"
          ? `via plugin ${s.plugin} (read-only)`
          : s.origin === "system"
            ? "bundled system skills (read-only)"
            : s.scope;
      g = { key, heading, root: s.root, skills: [] };
      groups.set(key, g);
    }
    g.skills.push(s);
  }
  return [...groups.values()];
}

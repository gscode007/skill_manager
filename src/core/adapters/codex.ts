import path from "node:path";
import { isDir, readSkillRoot } from "../fsutil.ts";
import { assertSafeName } from "../paths.ts";
import type { Env, InstalledSkill, Scope, SkillCandidate, ToolAdapter } from "../types.ts";
import { checkSkillMd } from "./common.ts";

/**
 * Codex (verified against codex-cli 0.154.0's bundled skill-installer instructions):
 * - user skills install to $CODEX_HOME/skills/<name> (default ~/.codex/skills)
 * - bundled skills live in $CODEX_HOME/skills/.system (read-only for us)
 * - Codex also discovers ~/.agents/skills (user) and <repo>/.agents/skills (project)
 */
export class CodexAdapter implements ToolAdapter {
  readonly id = "codex" as const;
  readonly label = "Codex";
  constructor(private env: Env) {}

  private get codexHome() {
    return this.env.codexHome || path.join(this.env.home, ".codex");
  }

  async detect(): Promise<boolean> {
    return isDir(this.codexHome);
  }

  installDir(scope: Scope, name: string): string {
    assertSafeName(name);
    return scope === "global"
      ? path.join(this.codexHome, "skills", name)
      : path.join(this.env.projectDir, ".agents", "skills", name);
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
    const user = { tool: this.id, origin: "user", readOnly: false } as const;
    return [
      ...(await readSkillRoot(path.join(this.codexHome, "skills"), { ...user, scope: "global" })),
      ...(await readSkillRoot(path.join(this.env.home, ".agents", "skills"), { ...user, scope: "global" })),
      ...(await readSkillRoot(path.join(this.codexHome, "skills", ".system"), {
        tool: this.id,
        scope: "global",
        origin: "system",
        readOnly: true,
      })),
      ...(await readSkillRoot(path.join(this.env.projectDir, ".agents", "skills"), { ...user, scope: "project" })),
    ];
  }
}

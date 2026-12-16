import { promises as fs } from "node:fs";
import path from "node:path";
import { parseFrontmatter, str } from "../frontmatter.ts";
import { exists, isDir } from "../fsutil.ts";
import { assertSafeName } from "../paths.ts";
import type { CheckResult, Env, InstalledSkill, Scope, SkillCandidate, ToolAdapter } from "../types.ts";

/** Problems with a Cursor .mdc rule's frontmatter. Rules need a description or globs/alwaysApply to ever load. */
export function mdcProblems(text: string): string[] {
  const fm = parseFrontmatter(text);
  if (fm.problems.length) return fm.problems;
  const d = fm.data;
  if (!str(d.description) && !d.globs && d.alwaysApply !== true) {
    return ["no description, globs, or alwaysApply: rule will never be applied automatically"];
  }
  return [];
}

/**
 * Cursor: project rules are `.cursor/rules/*.mdc`. User Rules are stored in
 * Cursor's settings, not in files, so there is no global install location.
 */
export class CursorAdapter implements ToolAdapter {
  readonly id = "cursor" as const;
  readonly label = "Cursor";
  constructor(private env: Env) {}

  private get rulesDir() {
    return path.join(this.env.projectDir, ".cursor", "rules");
  }

  async detect(): Promise<boolean> {
    const candidates = [
      path.join(this.env.home, ".cursor"),
      path.join(this.env.projectDir, ".cursor"),
      ...(this.env.localAppData ? [path.join(this.env.localAppData, "Programs", "cursor")] : []),
      ...(process.platform === "darwin" ? ["/Applications/Cursor.app", path.join(this.env.home, "Applications", "Cursor.app")] : []),
    ];
    for (const c of candidates) if (await isDir(c)) return true;
    return false;
  }

  installDir(scope: Scope, name: string): string {
    assertSafeName(name);
    if (scope === "global") {
      throw new Error("Cursor has no file-based global rules location; install with --project");
    }
    return path.join(this.rulesDir, `${name}.mdc`);
  }

  accepts(c: SkillCandidate): boolean {
    return c.format === "cursor-mdc";
  }

  async postInstallCheck(p: string): Promise<CheckResult> {
    if (!(await exists(p))) return { ok: false, problems: [`${p} not found`] };
    const problems = mdcProblems(await fs.readFile(p, "utf8"));
    return { ok: problems.length === 0, problems };
  }

  notes(): string[] {
    return ["No file-based global location: Cursor keeps User Rules in its settings. Only project rules (.cursor/rules/*.mdc) are listed."];
  }

  async listInstalled(): Promise<InstalledSkill[]> {
    let files: string[];
    try {
      files = (await fs.readdir(this.rulesDir, { recursive: true })).filter((f) => f.endsWith(".mdc")).sort();
    } catch {
      return [];
    }
    const out: InstalledSkill[] = [];
    for (const f of files) {
      const p = path.join(this.rulesDir, f);
      const text = await fs.readFile(p, "utf8");
      const fm = parseFrontmatter(text);
      out.push({
        name: f.replace(/\\/g, "/").replace(/\.mdc$/, ""),
        description: str(fm.data.description),
        tool: this.id,
        scope: "project",
        origin: "user",
        format: "cursor-mdc",
        path: p,
        root: this.rulesDir,
        readOnly: false,
        problems: mdcProblems(text),
      });
    }
    return out;
  }
}

import { promises as fs } from "node:fs";
import path from "node:path";
import { parseFrontmatter, skillMdProblems } from "../frontmatter.ts";
import type { CheckResult } from "../types.ts";

/** Post-install check shared by every SKILL.md-based tool: file exists and frontmatter parses. */
export async function checkSkillMd(dir: string): Promise<CheckResult> {
  let text: string;
  try {
    text = await fs.readFile(path.join(dir, "SKILL.md"), "utf8");
  } catch {
    return { ok: false, problems: [`SKILL.md not found in ${dir}`] };
  }
  const problems = skillMdProblems(parseFrontmatter(text));
  return { ok: problems.length === 0, problems };
}

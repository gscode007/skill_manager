import { promises as fs } from "node:fs";
import path from "node:path";
import { parseFrontmatter, skillMdProblems, str } from "./frontmatter.ts";
import type { InstalledSkill } from "./types.ts";

export async function exists(p: string): Promise<boolean> {
  try {
    await fs.stat(p);
    return true;
  } catch {
    return false;
  }
}

export async function isDir(p: string): Promise<boolean> {
  try {
    return (await fs.stat(p)).isDirectory(); // follows symlinks/junctions
  } catch {
    return false;
  }
}

export async function readJson<T>(p: string): Promise<T | undefined> {
  try {
    return JSON.parse(await fs.readFile(p, "utf8")) as T;
  } catch {
    return undefined;
  }
}

/** Subdirectories of dir (following links), skipping dot-dirs unless asked. */
export async function subdirs(dir: string, includeDot = false): Promise<string[]> {
  let names: string[];
  try {
    names = await fs.readdir(dir);
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const n of names.sort()) {
    if (!includeDot && n.startsWith(".")) continue;
    if (await isDir(path.join(dir, n))) out.push(n);
  }
  return out;
}

type SkillMeta = Omit<InstalledSkill, "name" | "description" | "path" | "problems" | "format">;

/** Read one skill folder containing SKILL.md. Returns undefined if there's no SKILL.md. */
export async function readSkillDir(dir: string, meta: SkillMeta): Promise<InstalledSkill | undefined> {
  let text: string;
  try {
    text = await fs.readFile(path.join(dir, "SKILL.md"), "utf8");
  } catch {
    return undefined;
  }
  const fm = parseFrontmatter(text);
  const linkTarget = await linkTargetOf(dir);
  return {
    ...meta,
    name: str(fm.data.name) || path.basename(dir),
    description: str(fm.data.description),
    format: "skill-md",
    path: dir,
    ...(linkTarget ? { linkTarget } : {}),
    problems: skillMdProblems(fm),
  };
}

/** If p is a symlink/junction, where it really lives; otherwise undefined. */
export async function linkTargetOf(p: string): Promise<string | undefined> {
  try {
    if (!(await fs.lstat(p)).isSymbolicLink()) return undefined;
    return await fs.realpath(p);
  } catch {
    return undefined;
  }
}

/** Every <root>/<name>/SKILL.md directly under root. */
export async function readSkillRoot(root: string, meta: Omit<SkillMeta, "root">): Promise<InstalledSkill[]> {
  const out: InstalledSkill[] = [];
  for (const name of await subdirs(root)) {
    const s = await readSkillDir(path.join(root, name), { ...meta, root });
    if (s) out.push(s);
  }
  return out;
}

import { parse } from "yaml";

export interface Frontmatter {
  data: Record<string, unknown>;
  body: string;
  problems: string[];
}

const FENCE = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/** Split a markdown file into YAML frontmatter and body. Never throws. */
export function parseFrontmatter(text: string): Frontmatter {
  const src = text.replace(/^﻿/, "");
  const m = FENCE.exec(src);
  if (!m) return { data: {}, body: src, problems: ["no frontmatter"] };
  const body = src.slice(m[0].length);
  try {
    const data = parse(m[1] ?? "") as unknown;
    if (data === null || data === undefined) return { data: {}, body, problems: ["empty frontmatter"] };
    if (typeof data !== "object" || Array.isArray(data)) {
      return { data: {}, body, problems: ["frontmatter is not a mapping"] };
    }
    return { data: data as Record<string, unknown>, body, problems: [] };
  } catch (e) {
    const msg = e instanceof Error ? e.message.split("\n")[0] : String(e);
    return { data: {}, body, problems: [`invalid YAML: ${msg}`] };
  }
}

export function str(v: unknown): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
}

/** Check a SKILL.md's frontmatter has the fields every tool needs. */
export function skillMdProblems(fm: Frontmatter): string[] {
  const problems = [...fm.problems];
  if (fm.problems.length === 0) {
    if (!str(fm.data.name)) problems.push("missing name");
    if (!str(fm.data.description)) problems.push("missing description");
  }
  return problems;
}

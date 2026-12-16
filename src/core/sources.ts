import path from "node:path/posix";
import { GitHub, toRepoMeta, type GhRepo } from "./github.ts";
import type { CuratedSource } from "./state.ts";
import type { RepoMeta, SkillFormat } from "./types.ts";

/** Where a skill might live, before its content is fetched. */
export interface Pointer {
  repo: string;
  ref: string;
  /** Skill folder for skill-md ("" = repo root), file path for cursor-mdc. */
  pathInRepo: string;
  format: SkillFormat;
  /** Text known before fetching (list label/description, path) used to pre-filter. */
  hint: string;
  source: string;
  meta?: RepoMeta;
  /** skills.sh install count, when the pointer came from there: decides which name matches get fetched first. */
  installs?: number;
}

const GH_LINK = /\[([^\]]+)\]\((https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:tree|blob)\/([^/\s)]+)\/([^\s)#?]+))\)/g;

/**
 * Parse an "awesome" list README: every markdown link to a folder (or SKILL.md / .mdc file)
 * inside a GitHub repo becomes a pointer, with the link text and the rest of the line as hint.
 * Links to bare repo roots are skipped: they're collections, not skills.
 */
export function parseAwesomeList(markdown: string, source: string): Pointer[] {
  const out: Pointer[] = [];
  for (const line of markdown.split("\n")) {
    GH_LINK.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = GH_LINK.exec(line))) {
      const [, label, , repo, ref, rawPath] = m as unknown as [string, string, string, string, string, string];
      let p = decodeURIComponent(rawPath).replace(/\/+$/, "");
      let format: SkillFormat = "skill-md";
      if (/\.mdc$/i.test(p)) format = "cursor-mdc";
      else if (/(^|\/)SKILL\.md$/i.test(p)) p = path.dirname(p) === "." ? "" : path.dirname(p);
      else if (/\.\w{1,5}$/.test(p)) continue; // some other file (README.md, image…)
      const rest = line.slice((m.index ?? 0) + m[0].length).replace(/^[\s*_]*[-–—:]\s*/, "");
      out.push({ repo, ref, pathInRepo: p, format, hint: `${label} ${rest} ${p}`, source });
    }
  }
  return out;
}

interface Marketplace {
  plugins?: { name?: string; description?: string; source?: unknown; skills?: string[] }[];
}

/** Parse a .claude-plugin/marketplace.json: each plugin's listed skill folders become pointers. */
export function parseMarketplace(json: string, repo: string, ref: string, source: string): Pointer[] {
  let mk: Marketplace;
  try {
    mk = JSON.parse(json) as Marketplace;
  } catch {
    return [];
  }
  const out: Pointer[] = [];
  for (const pl of mk.plugins ?? []) {
    const base = typeof pl.source === "string" ? pl.source : undefined;
    if (base === undefined) continue; // plugins hosted in other repos: not resolvable without fetching them
    for (const s of pl.skills ?? []) {
      const p = path.normalize(path.join(base, s)).replace(/^\.?\/*/, "").replace(/\/+$/, "");
      if (p.startsWith("..")) continue;
      out.push({ repo, ref, pathInRepo: p === "." ? "" : p, format: "skill-md", hint: `${path.basename(p)} ${pl.description ?? ""}`, source });
    }
  }
  return out;
}

export async function curatedPointers(gh: GitHub, src: CuratedSource): Promise<Pointer[]> {
  const ref = src.ref ?? "HEAD";
  const text = await gh.raw(src.repo, ref, src.path);
  if (!text) return [];
  const label = `list:${src.repo}`;
  if (src.kind === "marketplace") return parseMarketplace(text, src.repo, ref, label);
  // Awesome lists link with explicit branches; keep them as given.
  return parseAwesomeList(text, label);
}

interface CodeSearchResult {
  items: { path: string; repository: { full_name: string } }[];
}

/** `gh search code`: SKILL.md (or Cursor .mdc rule) files matching keywords. Needs sign-in. */
export async function codeSearch(gh: GitHub, keywords: string, format: SkillFormat, cap = 30): Promise<Pointer[]> {
  const qual = format === "skill-md" ? "filename:SKILL.md" : "extension:mdc path:.cursor/rules";
  const q = encodeURIComponent(`${keywords} ${qual}`);
  const r = await gh.api<CodeSearchResult>(`/search/code?q=${q}&per_page=${cap}`, `code search "${keywords}"`);
  return r.items.map((it) => {
    const p = format === "skill-md" ? (path.dirname(it.path) === "." ? "" : path.dirname(it.path)) : it.path;
    return {
      repo: it.repository.full_name,
      ref: "HEAD",
      pathInRepo: p,
      format,
      hint: `${p.split("/").join(" ")} ${keywords}`,
      source: "code-search",
    };
  });
}

/** `gh search repos`: repos matching keywords, with metadata. */
export async function repoSearch(gh: GitHub, q: string, cap = 10): Promise<RepoMeta[]> {
  const r = await gh.api<{ items: GhRepo[] }>(
    `/search/repositories?q=${encodeURIComponent(q)}&per_page=${cap}`,
    `repo search "${q}"`,
  );
  return r.items.map(toRepoMeta);
}

/** List skill files inside a repo found by repo search. */
export async function repoPointers(gh: GitHub, meta: RepoMeta): Promise<Pointer[]> {
  const files = await gh.tree(meta.repo);
  const out: Pointer[] = [];
  for (const f of files) {
    if (/(^|\/)SKILL\.md$/.test(f)) {
      const dir = path.dirname(f) === "." ? "" : path.dirname(f);
      if (/(^|\/)(node_modules|\.git|upstream|test|tests|fixtures)\//.test(f)) continue;
      out.push({ repo: meta.repo, ref: "HEAD", pathInRepo: dir, format: "skill-md", hint: `${dir.split("/").join(" ")} ${meta.description}`, source: "repo-search", meta });
    } else if (/(^|\/)\.cursor\/rules\/.+\.mdc$/.test(f)) {
      out.push({ repo: meta.repo, ref: "HEAD", pathInRepo: f, format: "cursor-mdc", hint: `${path.basename(f, ".mdc")} ${meta.description}`, source: "repo-search", meta });
    }
  }
  return out;
}

/** The file to fetch for a pointer. */
export function skillFilePath(p: { pathInRepo: string; format: SkillFormat }): string {
  return p.format === "cursor-mdc" ? p.pathInRepo : p.pathInRepo ? `${p.pathInRepo}/SKILL.md` : "SKILL.md";
}

export function githubUrl(p: { repo: string; ref: string; pathInRepo: string; format: SkillFormat }): string {
  const ref = p.ref === "HEAD" ? "HEAD" : p.ref;
  if (!p.pathInRepo) return `https://github.com/${p.repo}`;
  return `https://github.com/${p.repo}/${p.format === "cursor-mdc" ? "blob" : "tree"}/${ref}/${p.pathInRepo}`;
}

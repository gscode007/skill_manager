import { createHash, randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { parseFrontmatter, str } from "./frontmatter.ts";
import type { GitHub, TreeEntry } from "./github.ts";
import { stateDir } from "./paths.ts";
import { contentHash } from "./rank.ts";
import type { Env, SkillFormat } from "./types.ts";

export type SkillSource =
  | { kind: "github"; repo: string; ref: string; pathInRepo: string; format: SkillFormat }
  /** A folder containing SKILL.md, or a single .mdc file, on this machine. */
  | { kind: "local"; path: string; format: SkillFormat };

export const LIMITS = { files: 300, totalBytes: 10 * 1024 * 1024, fileBytes: 2 * 1024 * 1024 };

/** Images, audio and video: an agent never reads them, so an oversized one is left out instead of refusing the skill. */
const MEDIA = /\.(png|jpe?g|gif|webp|avif|bmp|tiff?|ico|heic|svg|psd|mp4|mov|webm|mkv|avi|m4v|mp3|wav|ogg|m4a|flac)$/i;

/** Oversized media gets skipped (with this note); anything else oversized still refuses the skill (see Budget). */
export function oversizedMedia(rel: string, size: number | undefined): string | undefined {
  if (size === undefined || size <= LIMITS.fileBytes || !MEDIA.test(rel)) return undefined;
  return `${rel} (${(size / 1024 / 1024).toFixed(1)} MB media file, over the ${LIMITS.fileBytes / 1024 / 1024} MB limit)`;
}

/** A skill copied into quarantine. Nothing in `dir` is ever executed. */
export interface Downloaded {
  source: SkillSource;
  dir: string;
  /** Main file relative to dir: "SKILL.md" or "<name>.mdc". */
  mainFile: string;
  sha: string;
  treeSha?: string;
  /** sha256 per file, relative to dir. */
  files: Record<string, string>;
  /** sha256 over every file's path and hash: what an approval is bound to. */
  digest: string;
  upstreamName: string;
  description: string;
  contentHash: string;
  /** Files left out (symlinks, submodules, oversized media) with the reason. */
  skipped: string[];
}

export function sourceKey(s: SkillSource): string {
  return s.kind === "github" ? `github:${s.repo.toLowerCase()}/${s.pathInRepo}` : `local:${path.resolve(s.path).toLowerCase()}`;
}

export function describeSource(s: SkillSource): string {
  return s.kind === "github" ? `${s.repo}${s.pathInRepo ? `/${s.pathInRepo}` : ""}` : s.path;
}

async function newQuarantineDir(env: Env, label: string): Promise<string> {
  const slug = label.replace(/[^A-Za-z0-9._-]+/g, "-").slice(-60);
  const dir = path.join(stateDir(env), "quarantine", `${slug}-${randomBytes(4).toString("hex")}`);
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

/** Resolve rel under root, refusing anything that escapes it. */
export function safeJoin(root: string, rel: string): string {
  if (!rel || path.isAbsolute(rel) || rel.split(/[\\/]/).some((seg) => seg === ".." || seg === "")) {
    throw new Error(`unsafe path in skill: ${JSON.stringify(rel)}`);
  }
  const out = path.resolve(root, rel);
  if (!out.startsWith(path.resolve(root) + path.sep)) throw new Error(`unsafe path in skill: ${JSON.stringify(rel)}`);
  return out;
}

const sha256 = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

export function digestOf(files: Record<string, string>): string {
  return sha256(
    Object.keys(files)
      .sort()
      .map((k) => `${k}\0${files[k]}`)
      .join("\n"),
  );
}

/** Recompute a quarantine dir's digest from disk (to check an approved copy wasn't altered). */
export async function digestDir(dir: string): Promise<string> {
  const files: Record<string, string> = {};
  const walk = async (rel: string): Promise<void> => {
    for (const ent of await fs.readdir(path.join(dir, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isDirectory()) await walk(r);
      else if (ent.isFile()) files[r] = sha256(await fs.readFile(path.join(dir, r)));
      else files[r] = "not-a-regular-file";
    }
  };
  await walk("");
  return digestOf(files);
}

/** Copy a skill into a fresh quarantine dir, pinned to a commit for GitHub sources. */
export async function download(env: Env, gh: GitHub, source: SkillSource): Promise<Downloaded> {
  const dir = await newQuarantineDir(env, describeSource(source));
  try {
    const r = source.kind === "github" ? await fromGitHub(gh, source, dir) : await fromLocal(source, dir);
    return await finish(source, dir, r);
  } catch (e) {
    await fs.rm(dir, { recursive: true, force: true });
    throw e;
  }
}

interface Copied {
  mainFile: string;
  sha: string;
  treeSha?: string;
  files: Record<string, string>;
  skipped: string[];
}

async function finish(source: SkillSource, dir: string, r: Copied): Promise<Downloaded> {
  let text: string;
  try {
    text = await fs.readFile(path.join(dir, r.mainFile), "utf8");
  } catch {
    throw new Error(`${describeSource(source)} has no ${r.mainFile}; is it a skill?`);
  }
  const fm = parseFrontmatter(text);
  const fallback =
    source.format === "cursor-mdc"
      ? path.basename(r.mainFile, ".mdc")
      : path.basename(source.kind === "github" ? source.pathInRepo || source.repo : source.path);
  return {
    source,
    dir,
    mainFile: r.mainFile,
    sha: r.sha,
    ...(r.treeSha ? { treeSha: r.treeSha } : {}),
    files: r.files,
    digest: digestOf(r.files),
    upstreamName: str(fm.data.name) || fallback,
    description: str(fm.data.description),
    contentHash: contentHash(text),
    skipped: r.skipped,
  };
}

class Budget {
  private files = 0;
  private bytes = 0;
  add(size: number, rel: string): void {
    this.files++;
    this.bytes += size;
    if (size > LIMITS.fileBytes) throw new Error(`${rel} is ${Math.round(size / 1024)} KB; files over ${LIMITS.fileBytes / 1024 / 1024} MB are refused`);
    if (this.files > LIMITS.files) throw new Error(`more than ${LIMITS.files} files; refusing (is this a whole repo rather than one skill?)`);
    if (this.bytes > LIMITS.totalBytes) throw new Error(`more than ${LIMITS.totalBytes / 1024 / 1024} MB in total; refusing`);
  }
}

async function writeFile(dir: string, rel: string, data: Buffer, files: Record<string, string>, budget: Budget, skipped: string[]): Promise<void> {
  const media = oversizedMedia(rel, data.length);
  if (media) {
    skipped.push(media);
    return;
  }
  budget.add(data.length, rel);
  const target = safeJoin(dir, rel);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, data);
  files[rel] = sha256(data);
}

async function fromGitHub(gh: GitHub, s: Extract<SkillSource, { kind: "github" }>, dir: string): Promise<Copied> {
  const commit = await gh.commit(s.repo, s.ref);
  const { entries, truncated } = await gh.treeEntries(s.repo, commit.sha);
  const files: Record<string, string> = {};
  const skipped: string[] = [];
  const budget = new Budget();

  if (s.format === "cursor-mdc") {
    const e = entries.find((x) => x.path === s.pathInRepo && x.type === "blob");
    if (!e && !truncated) throw new Error(`${s.pathInRepo} not found in ${s.repo}@${commit.sha.slice(0, 7)}`);
    const name = path.posix.basename(s.pathInRepo);
    await writeFile(dir, name, await gh.rawBytes(s.repo, commit.sha, s.pathInRepo), files, budget, skipped);
    return { mainFile: name, sha: commit.sha, ...(e ? { treeSha: e.sha } : {}), files, skipped };
  }

  const prefix = s.pathInRepo ? `${s.pathInRepo}/` : "";
  const folder = s.pathInRepo ? entries.find((x) => x.path === s.pathInRepo && x.type === "tree") : undefined;
  if (s.pathInRepo && !folder && !truncated) throw new Error(`${s.pathInRepo} not found in ${s.repo}@${commit.sha.slice(0, 7)}`);
  const blobs = truncated
    ? await walkContents(gh, s.repo, commit.sha, s.pathInRepo)
    : entries.filter((e) => e.path.startsWith(prefix) && e.type !== "tree");
  const wanted = blobs.filter((e) => s.pathInRepo || !/^\.(git|github)\//.test(e.path));
  if (wanted.length > LIMITS.files) throw new Error(`${wanted.length} files; more than ${LIMITS.files} is refused (is this a whole repo rather than one skill?)`);

  for (const e of wanted) {
    const rel = e.path.slice(prefix.length);
    if (e.type === "commit") skipped.push(`${rel} (git submodule)`);
    else if (e.mode === "120000") skipped.push(`${rel} (symlink)`);
    else if (oversizedMedia(rel, e.size)) skipped.push(oversizedMedia(rel, e.size) as string); // known from the tree: don't download it
    else await writeFile(dir, rel, await gh.rawBytes(s.repo, commit.sha, e.path), files, budget, skipped);
  }
  return { mainFile: "SKILL.md", sha: commit.sha, treeSha: folder?.sha ?? commit.tree, files, skipped };
}

async function walkContents(gh: GitHub, repo: string, sha: string, dir: string): Promise<TreeEntry[]> {
  const out: TreeEntry[] = [];
  for (const e of await gh.contents(repo, sha, dir)) {
    if (e.type === "dir") out.push(...(await walkContents(gh, repo, sha, e.path)));
    else if (e.type === "file") out.push({ path: e.path, type: "blob", sha: e.sha, size: e.size });
    else if (e.type === "symlink") out.push({ path: e.path, type: "blob", mode: "120000", sha: e.sha });
    else if (e.type === "submodule") out.push({ path: e.path, type: "commit", sha: e.sha });
  }
  return out;
}

async function fromLocal(s: Extract<SkillSource, { kind: "local" }>, dir: string): Promise<Copied> {
  const files: Record<string, string> = {};
  const skipped: string[] = [];
  const budget = new Budget();
  const src = path.resolve(s.path);
  if (s.format === "cursor-mdc") {
    const name = path.basename(src);
    await writeFile(dir, name, await fs.readFile(src), files, budget, skipped);
    return { mainFile: name, sha: "local", files, skipped };
  }
  const walk = async (rel: string): Promise<void> => {
    for (const ent of await fs.readdir(path.join(src, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isSymbolicLink()) skipped.push(`${r} (symlink)`);
      else if (ent.isDirectory()) {
        if (ent.name !== ".git") await walk(r);
      } else if (ent.isFile()) await writeFile(dir, r, await fs.readFile(path.join(src, r)), files, budget, skipped);
    }
  };
  await walk("");
  return { mainFile: "SKILL.md", sha: "local", files, skipped };
}

/** Which files an update adds, removes and changes. */
export function diffFiles(before: Record<string, string>, after: Record<string, string>): { added: string[]; removed: string[]; changed: string[] } {
  const added = Object.keys(after).filter((k) => !(k in before)).sort();
  const removed = Object.keys(before).filter((k) => !(k in after)).sort();
  const changed = Object.keys(after).filter((k) => k in before && before[k] !== after[k]).sort();
  return { added, removed, changed };
}

import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { createAdapters } from "./adapters/index.ts";
import { describeSource, diffFiles, digestDir, digestOf, download, sourceKey, type Downloaded, type SkillSource } from "./download.ts";
import { aiAvailable, aiHost, securityReview } from "./ai.ts";
import { GitHub, ghToken } from "./github.ts";
import { exists, readJson } from "./fsutil.ts";
import { getInventory } from "./inventory.ts";
import { assertSafeName, stateDir, tildify } from "./paths.ts";
import { scanDir, type Finding, type ScanReport } from "./scan.ts";
import {
  Cache,
  loadConfig,
  loadLastSearch,
  loadManifest,
  loadPending,
  saveManifest,
  savePending,
  writeJson,
  type Config,
  type ManifestEntry,
} from "./state.ts";
import type { Env, InstalledSkill, Scope, SkillFormat, ToolAdapter, ToolId } from "./types.ts";

export type CollisionChoice = "keep" | "replace" | "rename";

export interface ScanResult extends ScanReport {
  /** DeepSeek's second opinion (GitHub skills only). Shown next to the static summary, never instead of it. */
  ai?: { model: string; summary: string[]; sent: string; notes?: string[] };
  /** Why the AI review didn't run or failed. */
  aiNote?: string;
}

interface Common {
  github?: GitHub;
  config?: Config;
  onProgress?: (msg: string) => void;
  /** false = never use the AI review, even with a key. */
  ai?: boolean;
}

export interface InstallOptions extends Common {
  /** A number from the last search, a skill name from it, a GitHub URL, or a local path. Empty = the only result of the last search. */
  target?: string;
  scope?: Scope;
  tool?: ToolId;
  /** The tool in use (skill mode: claude-code) when more than one could take the skill. null = ask (the widget). */
  preferTool?: ToolId | null;
  /** Approve a halted (flagged) download the user has seen. Applies only to that exact quarantined copy. */
  yes?: boolean;
  onCollision?: CollisionChoice;
}

export type InstallOutcome =
  | { status: "installed"; name: string; tool: ToolId; scope: Scope; path: string; source: string; sha: string; scan: ScanResult; invoke: string; message: string; replaced?: string }
  | { status: "halted"; name: string; source: string; scan: ScanResult; message: string }
  | { status: "collision"; name: string; tool: ToolId; existing: { name: string; path: string; description: string; managedByUs: boolean; readOnly: boolean }; incoming: { name: string; description: string; source: string }; scan: ScanResult; message: string }
  | { status: "kept"; name: string; message: string }
  | { status: "needs-choice"; message: string; choices: string[] };

// ---------------------------------------------------------------------------
// target resolution

export async function resolveTarget(env: Env, target: string | undefined): Promise<{ source: SkillSource } | { choice: string; choices: string[] }> {
  const t = (target ?? "").trim();
  if (/^https?:\/\/github\.com\//i.test(t)) return { source: parseGitHubUrl(t) };
  if (t && (await exists(t))) return { source: await localSource(t) };

  const last = await loadLastSearch(env);
  if (last?.candidates && !last.ranked) {
    throw new Error("the last search returned unranked candidates (find --raw); rank them with `skills rank <n...>` first, or install by URL");
  }
  const results = last?.results ?? [];
  const toSource = (e: (typeof results)[number]): SkillSource => ({ kind: "github", repo: e.repo, ref: e.ref, pathInRepo: e.pathInRepo, format: e.format });
  const listing = results.map((r) => `${r.n}. ${r.name} (${r.repo})`);
  if (!t) {
    if (!last) throw new Error("nothing to install: run `skills find \"…\"` first, or pass a GitHub URL or local path");
    const only = results[0];
    if (results.length === 1 && only) return { source: toSource(only) };
    if (!results.length) throw new Error(`the last search ("${last.query}") had no results`);
    return { choice: `Which one? The last search ("${last.query}") has ${results.length} results:`, choices: listing };
  }
  if (/^\d+$/.test(t)) {
    const e = results.find((r) => r.n === Number(t));
    if (!e) throw new Error(last ? `no result #${t} in the last search ("${last.query}"); it has ${results.length}` : "no previous search: run `skills find \"…\"` first");
    return { source: toSource(e) };
  }
  const byName = results.filter((r) => r.name.toLowerCase() === t.toLowerCase());
  const one = byName[0];
  if (byName.length === 1 && one) return { source: toSource(one) };
  if (byName.length > 1) return { choice: `Several results are named ${t}:`, choices: byName.map((r) => `${r.n}. ${r.name} (${r.repo})`) };
  throw new Error(`"${t}" is not a number or name from the last search, a GitHub URL, or a local path`);
}

export function parseGitHubUrl(url: string): Extract<SkillSource, { kind: "github" }> {
  const m = /^https?:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/(tree|blob)\/([^/]+)(?:\/(.*?))?)?\/?(?:[?#].*)?$/i.exec(url.trim());
  if (!m) throw new Error(`not a GitHub repo or folder URL: ${url}`);
  const repo = `${m[1]}/${m[2]}`;
  const ref = m[4] ?? "HEAD";
  let p = decodeURIComponent(m[5] ?? "").replace(/\/+$/, "");
  let format: SkillFormat = "skill-md";
  if (/\.mdc$/i.test(p)) format = "cursor-mdc";
  else if (/(^|\/)SKILL\.md$/i.test(p)) p = p.split("/").slice(0, -1).join("/");
  else if (m[3] === "blob") throw new Error(`that URL points at a file; give the skill's folder or its SKILL.md: ${url}`);
  return { kind: "github", repo, ref, pathInRepo: p, format };
}

async function localSource(p: string): Promise<SkillSource> {
  const abs = path.resolve(p);
  const st = await fs.stat(abs);
  if (st.isFile() && /\.mdc$/i.test(abs)) return { kind: "local", path: abs, format: "cursor-mdc" };
  if (st.isFile() && path.basename(abs) === "SKILL.md") return { kind: "local", path: path.dirname(abs), format: "skill-md" };
  if (st.isDirectory() && (await exists(path.join(abs, "SKILL.md")))) return { kind: "local", path: abs, format: "skill-md" };
  throw new Error(`${p} is not a skill folder (no SKILL.md) or a .mdc rule`);
}

// ---------------------------------------------------------------------------
// tool choice

export async function pickTool(adapters: ToolAdapter[], format: SkillFormat, want?: ToolId, prefer: ToolId | null = "claude-code"): Promise<ToolAdapter | { choice: string; choices: string[] }> {
  const fits = adapters.filter((a) => a.accepts({ name: "", format, repo: "", pathInRepo: "", ref: "" }));
  if (want) {
    const a = fits.find((x) => x.id === want);
    if (!a) throw new Error(`${want} can't use this skill format (${format})`);
    return a;
  }
  const detected: ToolAdapter[] = [];
  for (const a of fits) if (await a.detect()) detected.push(a);
  if (!detected.length) throw new Error(`no installed tool can use this skill (${format}; fits ${fits.map((a) => a.label).join(", ")})`);
  const only = detected[0] as ToolAdapter;
  if (detected.length === 1) return only;
  const preferred = detected.find((a) => a.id === prefer);
  if (preferred) return preferred;
  return { choice: "More than one tool can use this skill; pick one with --tool:", choices: detected.map((a) => a.id) };
}

// ---------------------------------------------------------------------------
// scanning

async function scanDownloaded(d: Downloaded, cfg: Config, useAi: boolean, say: (m: string) => void): Promise<ScanResult> {
  say("scanning");
  const report: ScanResult = await scanDir(d.dir, d.mainFile);
  if (d.skipped.length) report.findings.push({ severity: "info", rule: "skipped", file: d.skipped.join(", "), why: "not copied (symlinks and submodules are never installed; images and videos over 2 MB are left out)" });
  if (!useAi) return report;
  // Privacy: only public GitHub skills go to the AI. A local skill could be private, so it never leaves this machine.
  if (d.source.kind !== "github") {
    report.aiNote = "AI review skipped: local skills are never sent to the AI";
    return report;
  }
  const sent = `this skill's public SKILL.md to ${aiHost(cfg)}`;
  say(`AI review with ${cfg.ai.model} (sends ${sent})`);
  try {
    const md = await fs.readFile(path.join(d.dir, d.mainFile), "utf8");
    const review = await securityReview(
      cfg,
      d.upstreamName,
      md,
      report.summary,
      report.findings.map((f) => `${f.severity} ${f.rule} ${f.file}${f.line ? `:${f.line}` : ""}: ${f.why}`),
    );
    report.ai = { model: cfg.ai.model, summary: review.summary, sent, ...(review.notes.length ? { notes: review.notes } : {}) };
    // Only security concerns halt; the AI's style/scope notes are shown but never block.
    for (const c of review.concerns) report.findings.push({ severity: "medium", rule: "ai-concern", file: d.mainFile, why: c });
    if (review.concerns.length) report.verdict = "flagged";
  } catch (e) {
    report.aiNote = `AI review failed (${e instanceof Error ? e.message : String(e)}); static scan only`;
  }
  return report;
}

// ---------------------------------------------------------------------------
// pending approvals

interface StoredPending {
  sourceKey: string;
  quarantineDir: string;
  digest: string;
  createdAt: string;
  downloaded: Downloaded;
}

async function takePending(env: Env, key: string): Promise<Downloaded | undefined> {
  const all = (await loadPending(env)) as StoredPending[];
  const p = all.find((x) => x.sourceKey === key);
  if (!p) return undefined;
  // The approval covers exactly what was scanned and shown. Anything else: start over.
  if (!(await exists(p.quarantineDir)) || (await digestDir(p.quarantineDir)) !== p.digest) {
    await dropPending(env, key);
    return undefined;
  }
  return p.downloaded;
}

const PENDING_MAX_AGE_MS = 7 * 86_400_000;

async function putPending(env: Env, d: Downloaded): Promise<void> {
  const key = sourceKey(d.source);
  await dropPending(env, key, d.dir);
  // Halts nobody came back to: drop them and their quarantine copies after a week.
  const stale = ((await loadPending(env)) as StoredPending[]).filter((p) => Date.now() - Date.parse(p.createdAt) > PENDING_MAX_AGE_MS);
  for (const p of stale) await dropPending(env, p.sourceKey);
  const all = (await loadPending(env)) as StoredPending[];
  all.push({ sourceKey: key, quarantineDir: d.dir, digest: d.digest, createdAt: new Date().toISOString(), downloaded: d });
  await savePending(env, all);
}

async function dropPending(env: Env, key: string, keepDir?: string): Promise<void> {
  const all = (await loadPending(env)) as StoredPending[];
  for (const p of all.filter((x) => x.sourceKey === key && x.quarantineDir !== keepDir)) await fs.rm(p.quarantineDir, { recursive: true, force: true });
  await savePending(env, all.filter((x) => x.sourceKey !== key));
}

/** Cancel a halted install/update: delete its quarantined copy. Returns false if nothing was pending. */
export async function cancelPending(env: Env, target: string | undefined): Promise<boolean> {
  let key: string;
  const manifest = await loadManifest(env);
  const managed = target ? manifest.find((m) => m.name.toLowerCase() === target.toLowerCase()) : undefined;
  if (managed) key = sourceKey(sourceOf(managed));
  else {
    const r = await resolveTarget(env, target);
    if ("choice" in r) throw new Error(`${r.choice} ${r.choices.join("; ")}`);
    key = sourceKey(r.source);
  }
  const had = (await loadPending(env)).some((p) => p.sourceKey === key);
  await dropPending(env, key);
  return had;
}

/** Download + scan, or reuse an approved pending copy. */
async function obtain(env: Env, gh: GitHub, cfg: Config, source: SkillSource, yes: boolean, useAi: boolean, say: (m: string) => void): Promise<{ d: Downloaded; scan: ScanResult; approved: boolean }> {
  const key = sourceKey(source);
  if (yes) {
    const pending = await takePending(env, key);
    if (pending) {
      say("using the copy you approved");
      return { d: pending, scan: await scanDownloaded(pending, cfg, false, () => undefined), approved: true };
    }
  }
  say(`fetching ${describeSource(source)}`);
  const d = await download(env, gh, source);
  return { d, scan: await scanDownloaded(d, cfg, useAi, say), approved: false };
}

function haltMessage(name: string, verb: string): string {
  return `Halted: ${name} has flagged items (above). Nothing was ${verb}. To go ahead anyway, re-run the same command with --yes; that approves exactly this downloaded copy.`;
}

// ---------------------------------------------------------------------------
// preview

export interface PreviewResult {
  name: string;
  description: string;
  source: string;
  mainFile: string;
  /** The skill file as published (cut at PREVIEW_MAX_CHARS). */
  text: string;
  truncated: boolean;
  files: { path: string; bytes: number }[];
  scan: ScanResult;
}

const PREVIEW_MAX_CHARS = 60_000;

/**
 * Look before installing: download a GitHub skill to quarantine, run the static scan, read its
 * files, then delete the copy. Nothing is installed or kept, and nothing goes to the AI provider
 * (its review runs at install time, as before).
 */
export async function preview(env: Env, o: { url: string; github?: GitHub; config?: Config; onProgress?: (m: string) => void }): Promise<PreviewResult> {
  const say = o.onProgress ?? (() => undefined);
  const cfg = o.config ?? (await loadConfig(env));
  const gh = o.github ?? (await defaultGitHub(env, cfg));
  const source = parseGitHubUrl(o.url);
  say(`fetching ${describeSource(source)}`);
  const d = await download(env, gh, source);
  try {
    const scan = await scanDownloaded(d, cfg, false, say);
    const text = await fs.readFile(path.join(d.dir, d.mainFile), "utf8");
    const files = await Promise.all(
      Object.keys(d.files)
        .sort()
        .map(async (f) => ({ path: f, bytes: (await fs.stat(path.join(d.dir, f))).size })),
    );
    return {
      name: d.upstreamName,
      description: d.description,
      source: describeSource(source),
      mainFile: d.mainFile,
      text: text.slice(0, PREVIEW_MAX_CHARS),
      truncated: text.length > PREVIEW_MAX_CHARS,
      files,
      scan,
    };
  } finally {
    await fs.rm(d.dir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// install

export async function install(env: Env, o: InstallOptions): Promise<InstallOutcome> {
  const say = o.onProgress ?? (() => undefined);
  const cfg = o.config ?? (await loadConfig(env));
  const gh = o.github ?? (await defaultGitHub(env, cfg));
  const adapters = createAdapters(env);
  const scope = o.scope ?? "global";

  const resolved = await resolveTarget(env, o.target);
  if ("choice" in resolved) return { status: "needs-choice", message: resolved.choice, choices: resolved.choices };
  const source = resolved.source;
  const picked = await pickTool(adapters, source.format, o.tool, o.preferTool);
  if ("choice" in picked) return { status: "needs-choice", message: picked.choice, choices: picked.choices };
  const adapter = picked;
  adapter.installDir(scope, "probe"); // fails fast for e.g. Cursor global

  const { d, scan, approved } = await obtain(env, gh, cfg, source, !!o.yes, o.ai !== false && aiAvailable(cfg), say);
  let name = toSafeName(d.upstreamName);
  const src = describeSource(source);

  if (scan.verdict === "flagged" && !approved) {
    await putPending(env, d);
    return { status: "halted", name, source: src, scan, message: haltMessage(name, "installed") };
  }

  // Name collisions.
  const inv = (await getInventory(env, [adapter.id])).tools[0]?.skills ?? [];
  const manifest = await loadManifest(env);
  let dest = adapter.installDir(scope, name);
  const clash = await findClash(dest, name, scope, inv, manifest);
  let replaced: string | undefined;
  if (clash) {
    if (!o.onCollision) {
      if (approved || scan.verdict === "flagged") await putPending(env, d);
      else await fs.rm(d.dir, { recursive: true, force: true });
      return {
        status: "collision",
        name,
        tool: adapter.id,
        existing: clash,
        incoming: { name, description: d.description, source: src },
        scan,
        message: `A skill named ${name} already exists at ${tildify(clash.path, env.home)}. Choose with --on-collision keep|replace|rename (rename installs as ${name}-2).`,
      };
    }
    if (o.onCollision === "keep") {
      await fs.rm(d.dir, { recursive: true, force: true });
      await dropPending(env, sourceKey(source));
      return { status: "kept", name, message: `Kept the existing ${name}; nothing installed.` };
    }
    if (o.onCollision === "replace") {
      if (clash.readOnly) throw new Error(`${name} at ${clash.path} is managed by a plugin or the tool itself; use --on-collision rename`);
      say(`moving the existing ${name} to trash`);
      replaced = (await moveToTrash(env, clash.path, name, adapter.id)).to;
      await saveManifest(env, manifest.filter((m) => path.resolve(m.path) !== path.resolve(clash.path)));
    } else {
      let i = 2;
      while (await findClash(adapter.installDir(scope, `${name}-${i}`), `${name}-${i}`, scope, inv, manifest)) i++;
      name = `${name}-${i}`;
      dest = adapter.installDir(scope, name);
      await renameInFrontmatter(path.join(d.dir, d.mainFile), name);
    }
  }

  say(`installing to ${tildify(dest, env.home)}`);
  await placeFromQuarantine(d, dest);
  await dropPending(env, sourceKey(source));

  const check = await verifyInstalled(adapter, dest);
  if (!check.ok) {
    await moveToTrash(env, dest, name, adapter.id);
    throw new Error(`post-install check failed (${check.problems.join("; ")}); moved it to trash`);
  }

  const entry: ManifestEntry = {
    name,
    upstreamName: d.upstreamName,
    tool: adapter.id,
    scope,
    path: dest,
    format: source.format,
    source: source.kind,
    repo: source.kind === "github" ? source.repo : path.resolve(source.path),
    pathInRepo: source.kind === "github" ? source.pathInRepo : "",
    ref: source.kind === "github" ? source.ref : "",
    sha: d.sha,
    ...(d.treeSha ? { treeSha: d.treeSha } : {}),
    contentHash: d.contentHash,
    files: d.files,
    installedAt: new Date().toISOString(),
    scanVerdict: scan.verdict === "clean" ? "clean" : "flagged-approved",
  };
  const fresh = (await loadManifest(env)).filter((m) => !(m.tool === entry.tool && path.resolve(m.path) === path.resolve(dest)));
  await saveManifest(env, [...fresh, entry]);

  const invoke = invokeHint(adapter.id, name);
  const at = d.sha === "local" ? "" : ` @ ${d.sha.slice(0, 7)}`;
  return {
    status: "installed",
    name,
    tool: adapter.id,
    scope,
    path: dest,
    source: src,
    sha: d.sha,
    scan,
    invoke,
    ...(replaced ? { replaced } : {}),
    message: `Installed ${name} for ${adapter.label} (${scope}) at ${tildify(dest, env.home)}, from ${src}${at}. ${invoke}`,
  };
}

async function findClash(dest: string, name: string, scope: Scope, inv: InstalledSkill[], manifest: ManifestEntry[]) {
  const sameName = inv.find((s) => s.scope === scope && s.name.toLowerCase() === name.toLowerCase());
  let at: string | undefined;
  try {
    await fs.lstat(dest);
    at = dest;
  } catch {
    at = sameName?.path;
  }
  if (!at) return undefined;
  const known = inv.find((s) => path.resolve(s.path) === path.resolve(at)) ?? sameName;
  return {
    name: known?.name ?? name,
    path: at,
    description: known?.description ?? "",
    managedByUs: manifest.some((m) => path.resolve(m.path) === path.resolve(at)),
    readOnly: known?.readOnly ?? false,
  };
}

export function toSafeName(raw: string): string {
  const n = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[^a-z0-9]+|[-.]+$/g, "")
    .slice(0, 80);
  assertSafeName(n || "skill");
  return n || "skill";
}

/** Rewrite `name:` in the frontmatter so a renamed copy doesn't clash by its declared name. */
export async function renameInFrontmatter(file: string, name: string): Promise<void> {
  const text = await fs.readFile(file, "utf8");
  const m = /^(﻿?---[ \t]*\r?\n)([\s\S]*?)(\r?\n---)/.exec(text);
  if (!m) return;
  const fm = m[2] as string;
  const next = /^name:.*$/m.test(fm) ? fm.replace(/^name:.*$/m, `name: ${name}`) : `name: ${name}\n${fm}`;
  await fs.writeFile(file, text.slice(0, m.index) + m[1] + next + text.slice(m.index + (m[1] as string).length + fm.length));
}

async function placeFromQuarantine(d: Downloaded, dest: string): Promise<void> {
  await fs.mkdir(path.dirname(dest), { recursive: true });
  if (d.source.format === "cursor-mdc") {
    await move(path.join(d.dir, d.mainFile), dest);
    await fs.rm(d.dir, { recursive: true, force: true });
  } else {
    await move(d.dir, dest);
  }
}

async function verifyInstalled(adapter: ToolAdapter, dest: string): Promise<{ ok: boolean; problems: string[] }> {
  const check = await adapter.postInstallCheck(dest);
  const listed = (await adapter.listInstalled()).some((s) => path.resolve(s.path) === path.resolve(dest));
  return { ok: check.ok && listed, problems: [...check.problems, ...(listed ? [] : ["does not appear in `skills list`"])] };
}

export function invokeHint(tool: ToolId, name: string): string {
  if (tool === "claude-code") return `Claude Code picks it up when a request matches its description; you can also type /${name}.`;
  if (tool === "codex") return `Codex loads it in new sessions; mention $${name} to call it directly.`;
  return "Cursor applies it per the rule's globs / alwaysApply setting.";
}

// ---------------------------------------------------------------------------
// moving and trash

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Rename, retrying briefly on Windows locks (antivirus, indexer); copy+delete across drives. */
export async function move(from: string, to: string): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === "EXDEV") {
        await fs.cp(from, to, { recursive: true, verbatimSymlinks: true, errorOnExist: true, force: false });
        await fs.rm(from, { recursive: true, force: true });
        return;
      }
      if ((code === "EPERM" || code === "EBUSY" || code === "EACCES") && i < 5) {
        await sleep(200 * (i + 1));
        continue;
      }
      throw e;
    }
  }
}

export interface TrashRecord {
  name: string;
  tool?: ToolId;
  from: string;
  to: string;
  at: string;
}

/** Move a skill folder (or link, or .mdc file) into ~/.skill-manager/trash. Links are moved, never their targets. */
export async function moveToTrash(env: Env, p: string, name: string, tool?: ToolId): Promise<TrashRecord> {
  const at = new Date().toISOString();
  const bin = path.join(stateDir(env), "trash", `${at.replace(/[:.]/g, "-")}-${name}`);
  await fs.mkdir(bin, { recursive: true });
  const to = path.join(bin, path.basename(p));
  await move(p, to);
  const rec: TrashRecord = { name, ...(tool ? { tool } : {}), from: p, to, at };
  const logFile = path.join(stateDir(env), "trash", "trash.json");
  const log = (await readJson<TrashRecord[]>(logFile)) ?? [];
  await writeJson(logFile, [...log, rec]);
  return rec;
}

// ---------------------------------------------------------------------------
// uninstall

export interface UninstallOptions {
  name: string;
  tool?: ToolId;
  /** Also remove skills this tool did not install (never plugin/system ones). */
  force?: boolean;
  /** Exact folder/file to remove, for when several skills share a name (cleanup of duplicates). Must be an installed, writable skill. */
  path?: string;
}

export type UninstallOutcome =
  | { status: "uninstalled"; name: string; tool: ToolId; from: string; trash: string; message: string }
  | { status: "needs-choice"; message: string; choices: string[] };

export async function uninstall(env: Env, o: UninstallOptions): Promise<UninstallOutcome> {
  const manifest = await loadManifest(env);
  const lower = o.name.toLowerCase();
  const mine = manifest.filter((m) => m.name.toLowerCase() === lower && (!o.tool || m.tool === o.tool));
  if (mine.length > 1) return { status: "needs-choice", message: `${o.name} is installed for several tools; pick one with --tool:`, choices: mine.map((m) => `${m.tool} (${tildify(m.path, env.home)})`) };

  let target: { path: string; tool: ToolId; name: string } | undefined = o.path ? undefined : mine[0];
  if (o.path) {
    const want = path.resolve(o.path);
    const s = (await getInventory(env, o.tool ? [o.tool] : undefined)).tools.flatMap((t) => t.skills).find((x) => path.resolve(x.path) === want);
    if (!s) throw new Error(`no installed skill at ${o.path}`);
    if (s.readOnly) throw new Error(`${s.name} at ${o.path} comes from ${s.plugin ? `plugin ${s.plugin}` : "the tool itself"} and is read-only`);
    const managed = manifest.some((m) => path.resolve(m.path) === want);
    if (!managed && !o.force) throw new Error(`${s.name} wasn't installed by skill-manager, so it's left alone. Pass --force to move it to trash anyway.`);
    target = { path: s.path, tool: s.tool, name: s.name };
  } else if (!target) {
    const inv = (await getInventory(env, o.tool ? [o.tool] : undefined)).tools.flatMap((t) => t.skills);
    const found = inv.filter((s) => s.name.toLowerCase() === lower);
    if (!found.length) throw new Error(`no installed skill named ${o.name}`);
    const writable = found.filter((s) => !s.readOnly);
    if (!writable.length) throw new Error(`${o.name} comes from ${found[0]?.plugin ? `plugin ${found[0].plugin}` : "the tool itself"} and is read-only; remove it through that plugin`);
    if (!o.force) throw new Error(`${o.name} wasn't installed by skill-manager, so it's left alone. Pass --force to move it to trash anyway.`);
    if (writable.length > 1) return { status: "needs-choice", message: `Several skills are named ${o.name}; pick one with --tool:`, choices: writable.map((s) => `${s.tool} (${tildify(s.path, env.home)})`) };
    const s = writable[0] as InstalledSkill;
    target = { path: s.path, tool: s.tool, name: s.name };
  }

  try {
    await fs.lstat(target.path);
  } catch {
    await saveManifest(env, manifest.filter((m) => path.resolve(m.path) !== path.resolve(target.path)));
    throw new Error(`${target.path} is already gone; removed it from the manifest`);
  }
  const rec = await moveToTrash(env, target.path, target.name, target.tool);
  await saveManifest(env, manifest.filter((m) => path.resolve(m.path) !== path.resolve(target.path)));
  const adapter = createAdapters(env).find((a) => a.id === target.tool);
  if (adapter && (await adapter.listInstalled()).some((s) => path.resolve(s.path) === path.resolve(target.path))) {
    throw new Error(`moved to trash but ${target.name} still shows in the list; check ${target.path}`);
  }
  return {
    status: "uninstalled",
    name: target.name,
    tool: target.tool,
    from: target.path,
    trash: rec.to,
    message: `Uninstalled ${target.name} (${target.tool}): moved ${tildify(target.path, env.home)} to ${tildify(rec.to, env.home)}.`,
  };
}

// ---------------------------------------------------------------------------
// update

export interface UpdateOptions extends Common {
  name?: string;
  all?: boolean;
  /** Only report which skills have upstream changes. */
  check?: boolean;
  yes?: boolean;
}

export type UpdateOutcome =
  | { status: "up-to-date"; name: string; tool: ToolId; message: string }
  | { status: "available"; name: string; tool: ToolId; from: string; to: string; message: string }
  | { status: "updated"; name: string; tool: ToolId; changes: string[]; scan: ScanResult; message: string }
  | { status: "halted"; name: string; tool: ToolId; changes: string[]; scan: ScanResult; message: string }
  | { status: "error"; name: string; tool: ToolId; message: string };

export async function update(env: Env, o: UpdateOptions): Promise<UpdateOutcome[]> {
  const say = o.onProgress ?? (() => undefined);
  const cfg = o.config ?? (await loadConfig(env));
  const gh = o.github ?? (await defaultGitHub(env, cfg));
  const manifest = await loadManifest(env);
  if (!o.all && !o.name) throw new Error("say which skill to update, or pass --all");
  const entries = o.all ? manifest : manifest.filter((m) => m.name.toLowerCase() === (o.name ?? "").toLowerCase());
  if (!entries.length) throw new Error(o.all ? "skill-manager hasn't installed anything yet" : `${o.name} wasn't installed by skill-manager, so there's nothing to compare it with`);

  const out: UpdateOutcome[] = [];
  for (const e of entries) {
    try {
      out.push(await updateOne(env, gh, cfg, e, o, say));
    } catch (err) {
      out.push({ status: "error", name: e.name, tool: e.tool, message: `${e.name}: ${err instanceof Error ? err.message : String(err)}` });
    }
  }
  return out;
}

function sourceOf(e: ManifestEntry): SkillSource {
  return e.source === "github"
    ? { kind: "github", repo: e.repo, ref: e.ref || "HEAD", pathInRepo: e.pathInRepo, format: e.format }
    : { kind: "local", path: e.repo, format: e.format };
}

/** Compare the installed version with upstream without downloading it. */
async function upstreamVersion(gh: GitHub, e: ManifestEntry): Promise<{ changed: boolean; to: string }> {
  if (e.source === "local") {
    const now =
      e.format === "cursor-mdc"
        ? digestOf({ [path.basename(e.repo)]: createHash("sha256").update(await fs.readFile(e.repo)).digest("hex") })
        : await digestDir(e.repo);
    return { changed: now !== digestOf(e.files), to: "local changes" };
  }
  const commit = await gh.commit(e.repo, e.ref || "HEAD");
  if (commit.sha === e.sha) return { changed: false, to: commit.sha };
  if (!e.pathInRepo) return { changed: commit.tree !== e.treeSha, to: commit.sha };
  const { entries } = await gh.treeEntries(e.repo, commit.sha);
  const node = entries.find((x) => x.path === e.pathInRepo);
  if (!node) throw new Error(`${e.pathInRepo} no longer exists in ${e.repo}`);
  return { changed: node.sha !== e.treeSha, to: commit.sha };
}

async function updateOne(env: Env, gh: GitHub, cfg: Config, e: ManifestEntry, o: UpdateOptions, say: (m: string) => void): Promise<UpdateOutcome> {
  const short = (s: string) => (s.length === 40 ? s.slice(0, 7) : s);
  const key = sourceKey(sourceOf(e));
  const hasPending = o.yes && (await loadPending(env)).some((p) => p.sourceKey === key);
  if (!hasPending) {
    say(`checking ${e.name}`);
    const v = await upstreamVersion(gh, e);
    if (!v.changed) return { status: "up-to-date", name: e.name, tool: e.tool, message: `${e.name} is up to date.` };
    if (o.check) return { status: "available", name: e.name, tool: e.tool, from: short(e.sha), to: short(v.to), message: `${e.name}: update available (${short(e.sha)} → ${short(v.to)}).` };
  }

  const { d, scan, approved } = await obtain(env, gh, cfg, sourceOf(e), !!o.yes, o.ai !== false && aiAvailable(cfg), say);
  const diff = diffFiles(e.files, d.files);
  const changes = [
    ...diff.changed.map((f) => `${f} changed`),
    ...diff.added.map((f) => `${f} added`),
    ...diff.removed.map((f) => `${f} removed`),
  ];
  if (!changes.length) {
    await fs.rm(d.dir, { recursive: true, force: true });
    await saveManifest(env, (await loadManifest(env)).map((m) => (m === e || (m.tool === e.tool && m.path === e.path) ? { ...m, sha: d.sha, ...(d.treeSha ? { treeSha: d.treeSha } : {}) } : m)));
    return { status: "up-to-date", name: e.name, tool: e.tool, message: `${e.name} is up to date (upstream moved, the skill's files didn't).` };
  }
  if (scan.verdict === "flagged" && !approved) {
    await putPending(env, d);
    return { status: "halted", name: e.name, tool: e.tool, changes, scan, message: haltMessage(e.name, "updated") };
  }

  if (e.name !== d.upstreamName) await renameInFrontmatter(path.join(d.dir, d.mainFile), e.name);
  say(`replacing ${e.name} (old version goes to trash)`);
  const old = await moveToTrash(env, e.path, e.name, e.tool);
  try {
    await placeFromQuarantine(d, e.path);
  } catch (err) {
    await move(old.to, e.path); // put the old one back
    throw err;
  }
  await dropPending(env, key);
  const adapter = createAdapters(env).find((a) => a.id === e.tool);
  if (adapter) {
    const check = await verifyInstalled(adapter, e.path);
    if (!check.ok) throw new Error(`updated ${e.name} fails its check (${check.problems.join("; ")}); the previous version is in ${old.to}`);
  }
  const next: ManifestEntry = {
    ...e,
    upstreamName: d.upstreamName,
    sha: d.sha,
    ...(d.treeSha ? { treeSha: d.treeSha } : {}),
    contentHash: d.contentHash,
    files: d.files,
    installedAt: new Date().toISOString(),
    scanVerdict: scan.verdict === "clean" ? "clean" : "flagged-approved",
  };
  await saveManifest(env, (await loadManifest(env)).map((m) => (m.tool === e.tool && path.resolve(m.path) === path.resolve(e.path) ? next : m)));
  return {
    status: "updated",
    name: e.name,
    tool: e.tool,
    changes,
    scan,
    message: `Updated ${e.name} (${short(e.sha)} → ${short(d.sha)}): ${summarizeChanges(changes)}. Previous version is in trash.`,
  };
}

function summarizeChanges(changes: string[]): string {
  return changes.length <= 4 ? changes.join(", ") : `${changes.slice(0, 3).join(", ")} and ${changes.length - 3} more`;
}

async function defaultGitHub(env: Env, cfg: Config): Promise<GitHub> {
  return new GitHub({ token: await ghToken(), cache: Cache.for(env, cfg.cacheTtlHours) });
}

export type { Finding };

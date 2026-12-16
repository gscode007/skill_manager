#!/usr/bin/env node
import path from "node:path";
import { Command, Option } from "commander";
import { TOOL_IDS } from "../core/adapters/index.ts";
import { getInventory, groupSkills } from "../core/inventory.ts";
import { defaultEnv, tildify } from "../core/paths.ts";
import { find, rankLastSearch, rankNone, recordLastSearch, skillModeJson, type FindMode, type FindResult } from "../core/scout.ts";
import { setupClaudeSkill } from "../core/setup.ts";
import { cancelPending, install, uninstall, update, type CollisionChoice, type ScanResult } from "../core/install.ts";
import type { ToolId } from "../core/types.ts";
import { shortcut } from "./shortcut.ts";
import { ensureBuilt, runUi } from "./ui.ts";

const program = new Command()
  .name("skills")
  .description("Scout, inventory, and install AI agent skills for Claude Code, Codex, and Cursor");

program
  .command("list")
  .description("show every installed skill, grouped by tool")
  .addOption(new Option("--tool <id>", "only this tool").choices(TOOL_IDS))
  .option("--project-dir <dir>", "project to inspect for project-scoped skills", process.cwd())
  .option("-l, --long", "one skill per line with its description")
  .option("--json", "machine-readable output")
  .action(async (opts: { tool?: ToolId; projectDir: string; long?: boolean; json?: boolean }) => {
    const env = defaultEnv(opts.projectDir);
    const inv = await getInventory(env, opts.tool ? [opts.tool] : undefined);
    if (opts.json) {
      process.stdout.write(JSON.stringify(inv, null, 2) + "\n");
      return;
    }
    const width = Math.max(60, process.stdout.columns || 100);
    const out: string[] = [];
    for (const t of inv.tools) {
      out.push(`${t.label}  ${t.detected ? `${t.skills.length} skills` : "not detected on this machine"}`);
      for (const n of t.notes) out.push(`  note: ${n}`);
      for (const g of groupSkills(t.skills)) {
        out.push(`  ${g.heading} · ${tildify(g.root, env.home)} (${g.skills.length})`);
        if (opts.long) {
          const nameW = Math.min(36, Math.max(...g.skills.map((s) => s.name.length)));
          for (const s of g.skills) {
            const flag = s.problems.length ? " [!]" : "";
            const desc = s.description || "(no description)";
            const line = `    ${s.name.padEnd(nameW)}  ${desc}`;
            out.push((line.length > width - flag.length ? line.slice(0, width - flag.length - 1) + "…" : line) + flag);
          }
        } else {
          out.push(...wrap(g.skills.map((s) => s.name + (s.problems.length ? "[!]" : "")), width, "    "));
        }
      }
      const linked = new Map<string, number>();
      for (const s of t.skills) {
        if (s.linkTarget) {
          const dir = tildify(path.dirname(s.linkTarget), env.home);
          linked.set(dir, (linked.get(dir) ?? 0) + 1);
        }
      }
      for (const [dir, n] of linked) out.push(`  ${n} of these are links into ${dir} (same files, not copies)`);
      const bad = t.skills.filter((s) => s.problems.length);
      if (bad.length) {
        out.push(`  [!] ${bad.length} with frontmatter problems: ` + bad.map((s) => `${s.name} (${s.problems.join("; ")})`).join(", "));
      }
      out.push("");
    }
    const total = inv.tools.reduce((n, t) => n + t.skills.length, 0);
    out.push(`${total} skills total. Project: ${tildify(inv.projectDir, env.home)}. Use --long for descriptions, --json for scripts.`);
    process.stdout.write(out.join("\n") + "\n");
  });

program
  .command("find")
  .description("search GitHub for skills that fit a plain-English description")
  .argument("<description...>", "what you want the skill to do")
  .option("--queries <list>", "search phrasings to use instead of expanding the description (separate with ;)")
  .option("--raw", "return raw candidates for the caller (e.g. Claude in-session) to rank")
  .addOption(new Option("--no-llm", "old name for --raw").hideHelp())
  .option("--no-ai", "don't use the DeepSeek AI step, even if DEEPSEEK_API_KEY is set")
  .option("--limit <n>", "max results", (v) => Number.parseInt(v, 10))
  .option("--project-dir <dir>", "project whose project-scoped skills count as installed", process.cwd())
  .option("--json", "machine-readable output")
  .action(
    async (
      words: string[],
      opts: { queries?: string; raw?: boolean; llm: boolean; ai: boolean; limit?: number; projectDir: string; json?: boolean },
    ) => {
      const env = defaultEnv(opts.projectDir);
      const query = words.join(" ");
      const inv = await getInventory(env);
      const mode: FindMode | undefined = opts.raw || !opts.llm ? "raw" : undefined;
      const progress = opts.json ? undefined : (m: string) => process.stderr.write(`  … ${m}\n`);
      const r = await find(env, {
        query,
        ...(opts.queries ? { queries: opts.queries.split(";") } : {}),
        ...(mode ? { mode } : {}),
        ai: opts.ai,
        ...(opts.limit ? { limit: opts.limit } : {}),
        installed: inv.tools.flatMap((t) => t.skills),
        ...(progress ? { onProgress: progress } : {}),
      });
      await recordLastSearch(env, r);
      if (opts.json) {
        process.stdout.write(JSON.stringify(r.mode === "raw" ? skillModeJson(r) : r, null, 2) + "\n");
        return;
      }
      process.stdout.write(formatFind(r) + "\n");
    },
  );

function formatFind(r: FindResult): string {
  const out: string[] = [];
  const modeNote =
    r.mode === "raw" ? "raw candidates, unranked" : r.mode === "ai" ? "ranked by DeepSeek" : process.env.DEEPSEEK_API_KEY?.trim() ? "keyword ranking" : "keyword ranking; no DEEPSEEK_API_KEY in this terminal";
  out.push(`Skills for "${r.query}"  (${modeNote}; ${r.considered} candidates read in ${(r.elapsedMs / 1000).toFixed(1)}s)`);
  out.push("");
  r.results.forEach((c, i) => {
    const stars = c.meta ? `★${c.meta.stars}` : "★?";
    const updated = c.meta ? `updated ${c.meta.pushedAt.slice(0, 10)}` : "";
    const installs = c.signals?.installs !== undefined ? ` ${compact(c.signals.installs)} installs` : "";
    const tag = [c.upgrade && "update available", c.trending && "trending", c.underused && "underused"].filter(Boolean).map((t) => `  [${t}]`).join("");
    out.push(`${String(i + 1).padStart(2)}. ${c.name}  [${c.tools.join(", ")}]  ${c.repo} ${stars}${installs} ${updated}  rel ${c.relevance}${tag}`);
    out.push(`    ${c.why}`);
    out.push(`    ${c.url}`);
  });
  if (!r.results.length) out.push(r.suggestion ?? "No matches.");
  if (r.alreadyInstalled.length) {
    out.push("");
    out.push(`Already installed (left out): ${r.alreadyInstalled.map((c) => (c.installed?.as === c.name ? c.name : `${c.name} as ${c.installed?.as}`)).join(", ")}`);
  }
  for (const w of r.warnings) out.push(`note: ${w}`);
  if (r.aiSent) out.push(`privacy: ${r.aiFailed ? "tried to send" : "sent"} ${r.aiSent} (nothing about your machine or installed skills). Turn off with --no-ai.`);
  if (r.webSent) out.push(`privacy: sent ${r.webSent}. Turn off under "web" in ~/.skill-manager/config.json.`);
  if (r.results.length) out.push(`\nInstall with: skills install <n>`);
  return out.join("\n");
}

/** 172936 -> 173K */
function compact(n: number): string {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

program
  .command("rank")
  .description("after `find --raw`: keep these candidates, in this order, as the numbered results `install <n>` uses")
  .argument("[n...]", "candidate numbers from the raw list, best first")
  .option("--why <line>", "one-line reason for each pick, in the same order (repeatable)", (v: string, acc: string[]) => [...acc, v], [] as string[])
  .option("--none", "nothing fits: clear the numbered results")
  .option("--json", "machine-readable output")
  .action(async (ns: string[], opts: { why: string[]; none?: boolean; json?: boolean }) => {
    const env = defaultEnv();
    if (opts.none) {
      await rankNone(env);
      process.stdout.write(opts.json ? JSON.stringify({ results: [] }) + "\n" : "Cleared: no result cleared the bar.\n");
      return;
    }
    const picks = ns.map((n) => {
      if (!/^\d+$/.test(n)) throw new Error(`not a candidate number: ${n}`);
      return Number(n);
    });
    const last = await rankLastSearch(env, picks, opts.why);
    if (opts.json) process.stdout.write(JSON.stringify({ query: last.query, results: last.results }, null, 2) + "\n");
    else process.stdout.write(last.results.map((r) => `${r.n}. ${r.name}  ${r.repo}${r.why ? `\n   ${r.why}` : ""}`).join("\n") + "\n");
  });

program
  .command("setup")
  .description("install (or refresh) the Claude Code skill that lets you use skill-manager from a Claude Code session")
  .option("--force", "overwrite a skill-manager skill that this command didn't write")
  .action(async (opts: { force?: boolean }) => {
    const env = defaultEnv();
    const r = await setupClaudeSkill(env, opts.force);
    process.stdout.write(r.message + "\n");
  });

const progressTo = (json?: boolean) => (json ? undefined : (m: string) => process.stderr.write(`  … ${m}\n`));
const onlyDefined = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** 0 = done, 2 = halted for approval, 3 = a choice is needed (collision, ambiguous target). */
function exitFor(status: string): number {
  return status === "halted" ? 2 : status === "collision" || status === "needs-choice" ? 3 : 0;
}

program
  .command("install")
  .description("install a skill: a number or name from the last `find`, a GitHub URL, or a local path")
  .argument("[target]", "result number, skill name, GitHub URL or local path (empty = the only result of the last search)")
  .option("--project", "install into the project instead of globally")
  .addOption(new Option("--tool <id>", "which tool to install for").choices(TOOL_IDS))
  .option("--yes", "go ahead with a halted install you've reviewed (applies only to that downloaded copy)")
  .option("--no-ai", "skip the DeepSeek review, even if DEEPSEEK_API_KEY is set")
  .option("--cancel", "drop a halted install and delete its quarantined copy")
  .addOption(new Option("--on-collision <choice>", "if a skill with that name exists").choices(["keep", "replace", "rename"]))
  .option("--project-dir <dir>", "project for --project", process.cwd())
  .option("--json", "machine-readable output")
  .action(async (target: string | undefined, opts: { project?: boolean; tool?: ToolId; yes?: boolean; ai: boolean; cancel?: boolean; onCollision?: CollisionChoice; projectDir: string; json?: boolean }) => {
    const env = defaultEnv(opts.projectDir);
    if (opts.cancel) {
      const had = await cancelPending(env, target);
      const message = had ? "Cancelled; the quarantined copy was deleted." : "Nothing was waiting for approval for that target.";
      process.stdout.write((opts.json ? JSON.stringify({ status: had ? "cancelled" : "nothing-pending", message }) : message) + "\n");
      return;
    }
    const r = await install(
      env,
      onlyDefined({
        target,
        scope: opts.project ? ("project" as const) : ("global" as const),
        tool: opts.tool,
        yes: opts.yes,
        ai: opts.ai,
        onCollision: opts.onCollision,
        onProgress: progressTo(opts.json),
      }),
    );
    if (opts.json) process.stdout.write(JSON.stringify(r, null, 2) + "\n");
    else {
      const out: string[] = [];
      if ("scan" in r) out.push(...formatScan(r.scan));
      if (r.status === "collision") {
        out.push(`Name collision for ${r.name} (${r.tool}):`);
        out.push(`  existing: ${tildify(r.existing.path, env.home)}${r.existing.managedByUs ? " (installed by skill-manager)" : ""}${r.existing.readOnly ? " (read-only)" : ""}`);
        out.push(`            ${r.existing.description || "(no description)"}`);
        out.push(`  incoming: ${r.incoming.source}`);
        out.push(`            ${r.incoming.description || "(no description)"}`);
      }
      if (r.status === "needs-choice") out.push(r.message, ...r.choices.map((c) => `  ${c}`));
      else out.push(r.message);
      process.stdout.write(out.join("\n") + "\n");
    }
    process.exitCode = exitFor(r.status);
  });

program
  .command("update")
  .description("update skills installed by skill-manager (re-scanned before replacing)")
  .argument("[name]", "skill to update")
  .option("--all", "every skill skill-manager installed")
  .option("--check", "only report which have upstream changes")
  .option("--yes", "go ahead with a halted update you've reviewed")
  .option("--no-ai", "skip the DeepSeek review, even if DEEPSEEK_API_KEY is set")
  .option("--json", "machine-readable output")
  .action(async (name: string | undefined, opts: { all?: boolean; check?: boolean; yes?: boolean; ai: boolean; json?: boolean }) => {
    const env = defaultEnv();
    const rs = await update(env, onlyDefined({ name, all: opts.all, check: opts.check, yes: opts.yes, ai: opts.ai, onProgress: progressTo(opts.json) }));
    if (opts.json) process.stdout.write(JSON.stringify(rs, null, 2) + "\n");
    else {
      const out: string[] = [];
      for (const r of rs) {
        if (r.status === "updated" || r.status === "halted") {
          out.push(`${r.name}: ${r.changes.length} file change${r.changes.length === 1 ? "" : "s"}: ${r.changes.slice(0, 6).join(", ")}${r.changes.length > 6 ? ", …" : ""}`);
          out.push(...formatScan(r.scan));
        }
        out.push(r.message);
      }
      process.stdout.write(out.join("\n") + "\n");
    }
    process.exitCode = rs.some((r) => r.status === "halted") ? 2 : rs.some((r) => r.status === "error") ? 1 : 0;
  });

program
  .command("uninstall")
  .description("move a skill to ~/.skill-manager/trash (only skills skill-manager installed, unless --force)")
  .argument("<name>", "skill to remove")
  .addOption(new Option("--tool <id>", "which tool's copy").choices(TOOL_IDS))
  .option("--force", "also remove a skill skill-manager didn't install (never plugin or system skills)")
  .option("--json", "machine-readable output")
  .action(async (name: string, opts: { tool?: ToolId; force?: boolean; json?: boolean }) => {
    const env = defaultEnv();
    const r = await uninstall(env, onlyDefined({ name, tool: opts.tool, force: opts.force }));
    if (opts.json) process.stdout.write(JSON.stringify(r, null, 2) + "\n");
    else process.stdout.write([r.message, ...(r.status === "needs-choice" ? r.choices.map((c) => `  ${c}`) : [])].join("\n") + "\n");
    process.exitCode = exitFor(r.status);
  });

program
  .command("ui")
  .description("open the Skills widget (Find, Installed, Updates) in its own window; serves on 127.0.0.1 only")
  .option("--port <n>", "local port", (v) => Number.parseInt(v, 10), 4422)
  .option("--project-dir <dir>", "project for project-scoped skills and project installs", process.cwd())
  .option("--no-open", "start the server without opening a window")
  .option("--rebuild", "rebuild the widget even if it looks current")
  .action(async (opts: { port: number; projectDir: string; open: boolean; rebuild?: boolean }) => {
    if (!Number.isInteger(opts.port) || opts.port < 1024 || opts.port > 65535) throw new Error("--port must be 1024–65535");
    await runUi({ port: opts.port, projectDir: path.resolve(opts.projectDir), open: opts.open, rebuild: !!opts.rebuild, say: (m) => process.stdout.write(`${m}\n`) });
  });

program
  .command("shortcut")
  .description("add a Skills launcher that opens the widget: Start menu + desktop shortcut on Windows, ~/Applications/Skills.app on macOS")
  .option("--project-dir <dir>", "project for project-scoped skills and project installs", process.cwd())
  .option("--remove", "delete the shortcuts instead")
  .action(async (opts: { projectDir: string; remove?: boolean }) => {
    const projectDir = path.resolve(opts.projectDir);
    // Build now, so the first click opens the widget instead of waiting a minute with nothing on screen.
    if (!opts.remove) await ensureBuilt(false, (m) => process.stdout.write(`${m}\n`));
    const paths = await shortcut({ projectDir, remove: !!opts.remove });
    if (opts.remove) {
      process.stdout.write(paths.length ? `Removed:\n${paths.map((p) => `  ${p}`).join("\n")}\n` : "No Skills shortcuts to remove.\n");
      return;
    }
    process.stdout.write(
      [
        "Added the Skills shortcut:",
        ...paths.map((p) => `  ${p}`),
        `Project: ${projectDir}`,
        "",
        process.platform === "darwin"
          ? "To pin it: open Skills from Spotlight or Launchpad, or drag it from ~/Applications to the Dock."
          : "To pin it: open Start, find Skills, right-click it and choose Pin to taskbar (or Pin to Start).",
        "Clicking it starts the widget server in the background if it isn't running, then opens the widget.",
        "The server keeps running after you close the window, so the next click opens at once.",
        "",
      ].join("\n"),
    );
  });

function formatScan(s: ScanResult): string[] {
  const out = [`Security scan: ${s.verdict === "clean" ? "clean" : "FLAGGED"}`];
  out.push(...s.summary.map((l) => `  ${l}`));
  if (s.ai?.summary.length) out.push(`  ${s.ai.model} says (untrusted second opinion; sent ${s.ai.sent}):`, ...s.ai.summary.map((l) => `    ${l}`));
  if (s.ai?.notes?.length) out.push("  Notes (not security issues; these don't halt):", ...s.ai.notes.map((l) => `    ${l}`));
  if (s.aiNote) out.push(`  (${s.aiNote})`);
  const flagged = s.findings.filter((f) => f.severity !== "info");
  if (flagged.length) {
    out.push("  Flagged items:");
    for (const f of flagged) {
      out.push(`   [${f.severity}] ${f.rule}  ${f.file}${f.line ? `:${f.line}` : ""}  ${f.why}`);
      if (f.excerpt) out.push(`          ${f.excerpt}`);
    }
  }
  return out;
}

function wrap(items: string[], width: number, indent: string): string[] {
  const lines: string[] = [];
  let cur = indent;
  for (const item of items) {
    const piece = cur === indent ? item : `, ${item}`;
    if (cur.length + piece.length > width && cur !== indent) {
      lines.push(cur + ",");
      cur = indent + item;
    } else cur += piece;
  }
  if (cur !== indent) lines.push(cur);
  return lines;
}

// from: "node" — the desktop app runs this through Electron's binary (ELECTRON_RUN_AS_NODE), where commander
// would otherwise read argv the Electron way and take the script path for a command.
program.parseAsync(process.argv, { from: "node" }).catch((e: unknown) => {
  process.stderr.write(`error: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
});

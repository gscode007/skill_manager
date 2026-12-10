#!/usr/bin/env node
import path from "node:path";
import { Command, Option } from "commander";
import { TOOL_IDS } from "../core/adapters/index.ts";
import { getInventory, groupSkills } from "../core/inventory.ts";
import { defaultEnv, tildify } from "../core/paths.ts";
import { find, recordLastSearch, type FindMode, type FindResult } from "../core/scout.ts";
import type { ToolId } from "../core/types.ts";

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
  .option("--no-llm", "no LLM calls: return raw candidates for the caller (e.g. Claude in-session) to rank")
  .option("--limit <n>", "max results", (v) => Number.parseInt(v, 10))
  .option("--project-dir <dir>", "project whose project-scoped skills count as installed", process.cwd())
  .option("--json", "machine-readable output")
  .action(
    async (
      words: string[],
      opts: { queries?: string; llm: boolean; limit?: number; projectDir: string; json?: boolean },
    ) => {
      const env = defaultEnv(opts.projectDir);
      const query = words.join(" ");
      const inv = await getInventory(env);
      const mode: FindMode | undefined = opts.llm ? undefined : "raw";
      const progress = opts.json ? undefined : (m: string) => process.stderr.write(`  … ${m}\n`);
      const r = await find(env, {
        query,
        ...(opts.queries ? { queries: opts.queries.split(";") } : {}),
        ...(mode ? { mode } : {}),
        ...(opts.limit ? { limit: opts.limit } : {}),
        installed: inv.tools.flatMap((t) => t.skills),
        ...(progress ? { onProgress: progress } : {}),
      });
      await recordLastSearch(env, r);
      if (opts.json) {
        process.stdout.write(JSON.stringify(r, null, 2) + "\n");
        return;
      }
      process.stdout.write(formatFind(r) + "\n");
    },
  );

function formatFind(r: FindResult): string {
  const out: string[] = [];
  const modeNote =
    r.mode === "llm" ? "ranked by LLM" : r.mode === "raw" ? "raw candidates, unranked by LLM" : "heuristic ranking (no ANTHROPIC_API_KEY)";
  out.push(`Skills for "${r.query}"  (${modeNote}; ${r.considered} candidates read in ${(r.elapsedMs / 1000).toFixed(1)}s)`);
  out.push("");
  r.results.forEach((c, i) => {
    const stars = c.meta ? `★${c.meta.stars}` : "★?";
    const updated = c.meta ? `updated ${c.meta.pushedAt.slice(0, 10)}` : "";
    const tag = c.upgrade ? "  [update available]" : "";
    out.push(`${String(i + 1).padStart(2)}. ${c.name}  [${c.tools.join(", ")}]  ${c.repo} ${stars} ${updated}  rel ${c.relevance}${tag}`);
    out.push(`    ${c.why}`);
    out.push(`    ${c.url}`);
  });
  if (!r.results.length) out.push(r.suggestion ?? "No matches.");
  if (r.alreadyInstalled.length) {
    out.push("");
    out.push(`Already installed (left out): ${r.alreadyInstalled.map((c) => (c.installed?.as === c.name ? c.name : `${c.name} as ${c.installed?.as}`)).join(", ")}`);
  }
  for (const w of r.warnings) out.push(`note: ${w}`);
  if (r.results.length) out.push(`\nInstall with: skills install <n>`);
  return out.join("\n");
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

program.parseAsync().catch((e: unknown) => {
  process.stderr.write(`error: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
});

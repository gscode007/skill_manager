#!/usr/bin/env node
import path from "node:path";
import { Command, Option } from "commander";
import { TOOL_IDS } from "../core/adapters/index.ts";
import { getInventory, groupSkills } from "../core/inventory.ts";
import { defaultEnv, tildify } from "../core/paths.ts";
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

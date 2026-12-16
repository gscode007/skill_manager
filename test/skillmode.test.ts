import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { resolveTarget } from "../src/core/install.ts";
import { scanDir } from "../src/core/scan.ts";
import { rankLastSearch, rankNone, recordLastSearch, skillModeJson, type FindResult } from "../src/core/scout.ts";
import { renderSkill, setupClaudeSkill, skillsCommand } from "../src/core/setup.ts";
import { loadLastSearch } from "../src/core/state.ts";
import type { Env, ScoredCandidate } from "../src/core/types.ts";

let env: Env;
beforeEach(() => {
  const home = mkdtempSync(path.join(os.tmpdir(), "sm-skillmode-"));
  process.env.SKILL_MANAGER_HOME = path.join(home, ".skill-manager");
  env = { home, projectDir: home };
});

const cand = (name: string): ScoredCandidate => ({
  name,
  format: "skill-md",
  repo: `o/${name}`,
  pathInRepo: `skills/${name}`,
  ref: "HEAD",
  description: `${name} does things`,
  excerpt: `---\nname: ${name}\n---\n# ${name}\n\n${"Step. ".repeat(300)}`,
  contentHash: name,
  wellFormed: true,
  sources: ["test"],
  tools: ["claude-code", "codex"],
  url: `https://github.com/o/${name}`,
  meta: { repo: `o/${name}`, stars: 5, pushedAt: "2026-12-01T00:00:00Z", openIssues: 0, fork: false, archived: false, description: "" },
  relevance: 7,
  maintenance: 1,
  quality: 0.5,
  score: 0.7,
  why: "",
});

const rawResult = (names: string[]): FindResult => ({
  query: "q",
  mode: "raw",
  queries: ["q"],
  results: names.map(cand),
  more: [],
  alreadyInstalled: [],
  considered: names.length,
  githubSignedIn: false,
  warnings: [],
  elapsedMs: 1,
});

describe("skill mode: raw find → rank → install <n>", () => {
  it("gives Claude compact candidates with trimmed excerpts and a warning not to trust them", () => {
    const j = skillModeJson(rawResult(["a", "b"]));
    expect(j.candidates.map((c) => [c.n, c.name, c.stars, c.updated])).toEqual([
      [1, "a", 5, "2026-12-01"],
      [2, "b", 5, "2026-12-01"],
    ]);
    expect(j.candidates[0]?.excerpt.length).toBeLessThanOrEqual(700);
    expect(j.candidates[0]?.excerpt).not.toMatch(/^---/);
    expect(j.note).toMatch(/untrusted/);
  });

  it("refuses to install from an unranked raw list", async () => {
    await recordLastSearch(env, rawResult(["a", "b", "c"]));
    await expect(resolveTarget(env, "2")).rejects.toThrow(/rank/);
  });

  it("makes install <n> follow Claude's order, and can re-rank from the same candidates", async () => {
    await recordLastSearch(env, rawResult(["a", "b", "c"]));
    const ranked = await rankLastSearch(env, [3, 1], ["best fit", "also fits"]);
    expect(ranked.results.map((r) => [r.n, r.name, r.why])).toEqual([
      [1, "c", "best fit"],
      [2, "a", "also fits"],
    ]);
    expect(await resolveTarget(env, "2")).toMatchObject({ source: { repo: "o/a", pathInRepo: "skills/a" } });
    expect(await resolveTarget(env, "c")).toMatchObject({ source: { repo: "o/c" } });

    await rankLastSearch(env, [2]);
    expect((await loadLastSearch(env))?.results.map((r) => r.name)).toEqual(["b"]);
    expect(await resolveTarget(env, "")).toMatchObject({ source: { repo: "o/b" } });
  });

  it("rejects bad picks and clears results when nothing fits", async () => {
    await recordLastSearch(env, rawResult(["a", "b"]));
    await expect(rankLastSearch(env, [5])).rejects.toThrow(/no candidate #5/);
    await expect(rankLastSearch(env, [1, 1])).rejects.toThrow(/once/);
    await rankNone(env);
    await expect(resolveTarget(env, "1")).rejects.toThrow(/no result #1/);
  });
});

describe("setup", () => {
  it("renders an absolute command that works in bash and PowerShell", () => {
    const cmd = skillsCommand("C:\\code\\sm");
    expect(cmd).toBe('node "C:/code/sm/bin/skills.js"');
    expect(renderSkill("run {{SKILLS}} find; {{SKILLS}} rank", cmd)).toBe(`run ${cmd} find; ${cmd} rank`);
  });

  it("writes the skill, is idempotent, and won't overwrite a hand-written one without --force", async () => {
    const a = await setupClaudeSkill(env);
    expect(a.changed).toBe(true);
    const text = readFileSync(a.path, "utf8");
    expect(text).toMatch(/^---\nname: skill-manager\n/);
    expect(text).not.toContain("{{SKILLS}}");
    expect((await setupClaudeSkill(env)).changed).toBe(false);

    writeFileSync(a.path, "---\nname: skill-manager\ndescription: mine\n---\n");
    await expect(setupClaudeSkill(env)).rejects.toThrow(/--force/);
    expect((await setupClaudeSkill(env, true)).changed).toBe(true);
  });

  it("the shipped skill passes skill-manager's own security scan", async () => {
    const a = await setupClaudeSkill(env);
    const r = await scanDir(path.dirname(a.path));
    expect(r.findings.filter((f) => f.severity !== "info")).toEqual([]);
  });
});

import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { latestGenerations, pluginName } from "../src/core/adapters/claude-code.ts";
import { mdcProblems } from "../src/core/adapters/cursor.ts";
import { createAdapters } from "../src/core/adapters/index.ts";
import { parseFrontmatter, skillMdProblems } from "../src/core/frontmatter.ts";
import { getInventory, groupSkills } from "../src/core/inventory.ts";
import { assertSafeName, tildify } from "../src/core/paths.ts";
import type { Env } from "../src/core/types.ts";

const skill = (name: string, desc = `does ${name}`) => `---\nname: ${name}\ndescription: ${desc}\n---\n# ${name}\n`;

function put(file: string, text: string) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

describe("frontmatter", () => {
  it("parses name and description, with CRLF and BOM", () => {
    const fm = parseFrontmatter("\uFEFF---\r\nname: a\r\ndescription: b\r\n---\r\nbody");
    expect(fm.data).toEqual({ name: "a", description: "b" });
    expect(fm.body).toBe("body");
    expect(skillMdProblems(fm)).toEqual([]);
  });
  it("reports missing frontmatter, bad YAML, and missing fields", () => {
    expect(skillMdProblems(parseFrontmatter("# hi"))).toEqual(["no frontmatter"]);
    expect(skillMdProblems(parseFrontmatter("---\nname: [oops\n---\n"))[0]).toMatch(/^invalid YAML/);
    expect(skillMdProblems(parseFrontmatter("---\nname: x\n---\n"))).toEqual(["missing description"]);
  });
  it("handles multi-line descriptions", () => {
    const fm = parseFrontmatter("---\nname: x\ndescription: |\n  line one\n  line two\n---\n");
    expect(skillMdProblems(fm)).toEqual([]);
  });
});

describe("path helpers", () => {
  it("rejects unsafe names", () => {
    for (const bad of ["../x", "a/b", "a\\b", "", ".hidden", "a..b", "x".repeat(101)]) {
      expect(() => assertSafeName(bad), bad).toThrow();
    }
    expect(() => assertSafeName("my-skill_2.0")).not.toThrow();
  });
  it("tildifies case-insensitively with forward slashes", () => {
    expect(tildify("C:\\Users\\Me\\.claude\\skills", "c:\\users\\me")).toBe("~/.claude/skills");
    expect(tildify("D:\\other", "C:\\Users\\Me")).toBe("D:/other");
  });
  it("keeps the highest synced plugin generation", () => {
    expect(Object.fromEntries(latestGenerations(["prompt", "prompt~g2", "nexus", "x~g3", "x~g10"]))).toEqual({
      prompt: "prompt~g2",
      nexus: "nexus",
      x: "x~g10",
    });
    expect(pluginName("superpowers@claude-plugins-official")).toBe("superpowers");
  });
  it("cursor rules need a description, globs, or alwaysApply", () => {
    expect(mdcProblems("---\ndescription: x\n---\n")).toEqual([]);
    expect(mdcProblems("---\nalwaysApply: true\n---\n")).toEqual([]);
    expect(mdcProblems("---\nglobs: '*.ts'\n---\n")).toEqual([]);
    expect(mdcProblems("---\nalwaysApply: false\n---\n")).toHaveLength(1);
  });
});

describe("adapters against a synthetic home", () => {
  let root: string;
  let env: Env;

  beforeAll(() => {
    root = mkdtempSync(path.join(os.tmpdir(), "skm-"));
    const home = path.join(root, "home");
    const proj = path.join(root, "proj");
    env = { home, projectDir: proj };
    // Claude Code: global, project, a broken one, a folder without SKILL.md, two plugins
    put(path.join(home, ".claude/skills/alpha/SKILL.md"), skill("alpha"));
    put(path.join(home, ".claude/skills/broken/SKILL.md"), "no frontmatter here");
    put(path.join(home, ".claude/skills/not-a-skill/README.md"), "x");
    put(path.join(proj, ".claude/skills/proj-skill/SKILL.md"), skill("proj-skill"));
    const pluginDir = path.join(home, ".claude/plugins/cache/mkt/superpowers/1.0.0");
    put(path.join(pluginDir, "skills/tdd/SKILL.md"), skill("tdd"));
    put(
      path.join(home, ".claude/plugins/installed_plugins.json"),
      JSON.stringify({ version: 2, plugins: { "superpowers@mkt": [{ scope: "user", installPath: pluginDir }] } }),
    );
    const synced = path.join(home, ".claude/plugins/synced/acct");
    put(path.join(synced, "prompt/skills/prompt/SKILL.md"), skill("prompt", "old"));
    put(path.join(synced, "prompt~g2/skills/prompt/SKILL.md"), skill("prompt", "new"));
    // Codex: user, ~/.agents, .system, project
    put(path.join(home, ".codex/skills/hatch/SKILL.md"), skill("hatch"));
    put(path.join(home, ".codex/skills/.system/imagegen/SKILL.md"), skill("imagegen"));
    put(path.join(home, ".agents/skills/shared/SKILL.md"), skill("shared"));
    put(path.join(proj, ".agents/skills/repo-skill/SKILL.md"), skill("repo-skill"));
    // Cursor: project rules only
    put(path.join(proj, ".cursor/rules/style.mdc"), "---\ndescription: house style\n---\nuse tabs");
    put(path.join(proj, ".cursor/rules/sub/never.mdc"), "---\nalwaysApply: false\n---\n");
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const names = (xs: { name: string }[]) => xs.map((x) => x.name).sort();

  it("Claude Code lists global, project, and plugin skills", async () => {
    const [cc] = createAdapters(env);
    expect(await cc!.detect()).toBe(true);
    const skills = await cc!.listInstalled();
    expect(names(skills)).toEqual(["alpha", "broken", "proj-skill", "prompt", "tdd"]);
    expect(skills.find((s) => s.name === "broken")!.problems).toEqual(["no frontmatter"]);
    const tdd = skills.find((s) => s.name === "tdd")!;
    expect(tdd).toMatchObject({ origin: "plugin", plugin: "superpowers", readOnly: true });
    expect(skills.find((s) => s.name === "prompt")!.description).toBe("new");
    expect(skills.find((s) => s.name === "proj-skill")!.scope).toBe("project");
  });

  it("Codex lists ~/.codex/skills, ~/.agents/skills, .system, and project .agents/skills", async () => {
    const codex = createAdapters(env)[1]!;
    const skills = await codex.listInstalled();
    expect(names(skills)).toEqual(["hatch", "imagegen", "repo-skill", "shared"]);
    expect(skills.find((s) => s.name === "imagegen")).toMatchObject({ origin: "system", readOnly: true });
  });

  it("Cursor lists project .mdc rules and flags never-applied ones", async () => {
    const cursor = createAdapters(env)[2]!;
    expect(await cursor.detect()).toBe(true); // project has .cursor/
    const skills = await cursor.listInstalled();
    expect(names(skills)).toEqual(["style", "sub/never"]);
    expect(skills.find((s) => s.name === "sub/never")!.problems).toHaveLength(1);
    expect(() => cursor.installDir("global", "x")).toThrow(/no file-based global/);
  });

  it("resolves install dirs per tool and scope", () => {
    const [cc, codex, cursor] = createAdapters(env);
    expect(cc!.installDir("global", "x")).toBe(path.join(env.home, ".claude", "skills", "x"));
    expect(cc!.installDir("project", "x")).toBe(path.join(env.projectDir, ".claude", "skills", "x"));
    expect(codex!.installDir("global", "x")).toBe(path.join(env.home, ".codex", "skills", "x"));
    expect(codex!.installDir("project", "x")).toBe(path.join(env.projectDir, ".agents", "skills", "x"));
    expect(createAdapters({ ...env, codexHome: path.join(root, "ch") })[1]!.installDir("global", "x")).toBe(
      path.join(root, "ch", "skills", "x"),
    );
    expect(cursor!.installDir("project", "x")).toBe(path.join(env.projectDir, ".cursor", "rules", "x.mdc"));
    expect(() => cc!.installDir("global", "../evil")).toThrow();
  });

  it("accepts() matches skill format to tool", () => {
    const [cc, codex, cursor] = createAdapters(env);
    const md = { name: "x", format: "skill-md", repo: "o/r", pathInRepo: "x", ref: "HEAD" } as const;
    const mdc = { ...md, format: "cursor-mdc" } as const;
    expect([cc!.accepts(md), codex!.accepts(md), cursor!.accepts(md)]).toEqual([true, true, false]);
    expect([cc!.accepts(mdc), codex!.accepts(mdc), cursor!.accepts(mdc)]).toEqual([false, false, true]);
  });

  it("postInstallCheck passes good skills and fails broken ones", async () => {
    const [cc] = createAdapters(env);
    expect((await cc!.postInstallCheck(path.join(env.home, ".claude/skills/alpha"))).ok).toBe(true);
    expect((await cc!.postInstallCheck(path.join(env.home, ".claude/skills/broken"))).ok).toBe(false);
    expect((await cc!.postInstallCheck(path.join(env.home, "nope"))).ok).toBe(false);
  });

  it("inventory reports undetected tools without listing them", async () => {
    const bare = { home: path.join(root, "empty-home"), projectDir: path.join(root, "empty-proj") };
    const inv = await getInventory(bare);
    expect(inv.tools.map((t) => [t.tool, t.detected, t.skills.length])).toEqual([
      ["claude-code", false, 0],
      ["codex", false, 0],
      ["cursor", false, 0],
    ]);
  });

  it("records where a linked skill folder really lives", async () => {
    const target = path.join(env.home, ".agents/skills/shared");
    const link = path.join(env.home, ".claude/skills/shared");
    symlinkSync(target, link, "junction"); // both ends live in the temp dir; afterAll cleans up
    const skills = await createAdapters(env)[0]!.listInstalled();
    const s = skills.find((x) => x.name === "shared")!;
    expect(realpathSync(s.linkTarget!)).toBe(realpathSync(target));
    expect(skills.find((x) => x.name === "alpha")!.linkTarget).toBeUndefined();
  });

  it("groups skills by origin and root", async () => {
    const inv = await getInventory(env, ["claude-code"]);
    const headings = groupSkills(inv.tools[0]!.skills).map((g) => g.heading);
    expect(headings).toEqual(["global", "project", "via plugin superpowers (read-only)", "via plugin prompt (read-only)"]);
  });
});

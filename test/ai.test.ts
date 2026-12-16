import { mkdirSync, mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AI_KEY_ENV, aiAvailable, rankWithAi, splitConcerns } from "../src/core/ai.ts";
import { GitHub } from "../src/core/github.ts";
import { install } from "../src/core/install.ts";
import { DEFAULT_CONFIG } from "../src/core/state.ts";
import type { Env } from "../src/core/types.ts";

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");
const cfg = DEFAULT_CONFIG;
const KEY = "sk-test-not-real";

let env: Env;
beforeEach(() => {
  const home = mkdtempSync(path.join(os.tmpdir(), "sm-ai-"));
  mkdirSync(path.join(home, ".claude", "skills"), { recursive: true });
  process.env.SKILL_MANAGER_HOME = path.join(home, ".skill-manager");
  process.env[AI_KEY_ENV] = KEY;
  env = { home, projectDir: path.join(home, "project") };
});
afterEach(() => {
  delete process.env[AI_KEY_ENV];
  vi.unstubAllGlobals();
});

/** Stub the AI endpoint; records each request. */
function stubAi(answer: unknown, status = 200) {
  const calls: { url: string; headers: Headers; body: string }[] = [];
  vi.stubGlobal("fetch", (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), headers: new Headers(init?.headers), body: String(init?.body ?? "") });
    if (status !== 200) return new Response(JSON.stringify({ error: { message: "boom" } }), { status });
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(answer) } }] });
  }) as typeof fetch);
  return calls;
}

/** A GitHub that serves one clean skill at o/r/skills/notes. */
function fakeGitHub(): GitHub {
  const sha = "c".repeat(40);
  const skill = "---\nname: notes\ndescription: Keep tidy notes.\n---\nWrite notes in plain markdown.\n";
  return new GitHub({
    fetchImpl: (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/commits/main")) return Response.json({ sha, commit: { tree: { sha: "root" } } });
      if (url.includes(`/git/trees/${sha}`))
        return Response.json({ tree: [{ path: "skills/notes", type: "tree", sha: "t" }, { path: "skills/notes/SKILL.md", type: "blob", sha: "b", size: skill.length }] });
      if (url.endsWith(`/o/r/${sha}/skills/notes/SKILL.md`)) return new Response(skill);
      return new Response("nf", { status: 404 });
    }) as typeof fetch,
  });
}

describe("AI (DeepSeek) step", () => {
  it("is off without a key, or when disabled in config", () => {
    expect(aiAvailable(cfg)).toBe(true);
    expect(aiAvailable({ ...cfg, ai: { ...cfg.ai, enabled: false } })).toBe(false);
    delete process.env[AI_KEY_ENV];
    expect(aiAvailable(cfg)).toBe(false);
  });

  it("never sends a local skill to the AI", async () => {
    const calls = stubAi({ summary: [], concerns: [] });
    const r = await install(env, { config: cfg, github: fakeGitHub(), target: path.join(FIXTURES, "clean-skill") });
    expect(r.status).toBe("installed");
    expect(calls).toHaveLength(0);
    if ("scan" in r) expect(r.scan.aiNote).toMatch(/local skills are never sent/);
  });

  it("sends only the public SKILL.md, key in the header, and an AI concern halts the install", async () => {
    const calls = stubAi({ summary: ["Writes notes."], concerns: ["Asks the agent to upload notes somewhere."] });
    const r = await install(env, { config: cfg, github: fakeGitHub(), target: "https://github.com/o/r/tree/main/skills/notes" });
    expect(r.status).toBe("halted");
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.url).toBe("https://api.deepseek.com/chat/completions");
    expect(call?.headers.get("authorization")).toBe(`Bearer ${KEY}`);
    expect(call?.body).toContain("Write notes in plain markdown.");
    expect(call?.body).not.toContain(KEY);
    expect(call?.body).not.toContain(path.basename(env.home));
    if ("scan" in r) {
      expect(r.scan.findings.some((f) => f.rule === "ai-concern")).toBe(true);
      expect(r.scan.ai?.summary).toEqual(["Writes notes."]);
    }
  });

  it("only security concerns halt: style notes and non-security categories install, with the notes shown", async () => {
    stubAi({
      summary: ["Writes notes."],
      concerns: [{ category: "style", why: "Mandates a bullet body on every commit." }],
      notes: ["Forbids AI attribution in commit messages."],
    });
    const r = await install(env, { config: cfg, github: fakeGitHub(), target: "https://github.com/o/r/tree/main/skills/notes", onCollision: "replace" });
    expect(r.status).toBe("installed");
    if ("scan" in r) {
      expect(r.scan.verdict).toBe("clean");
      expect(r.scan.findings.some((f) => f.rule === "ai-concern")).toBe(false);
      expect(r.scan.ai?.notes).toEqual(["Forbids AI attribution in commit messages.", "Mandates a bullet body on every commit."]);
    }
  });

  it("a categorised security concern halts", async () => {
    stubAi({ summary: [], concerns: [{ category: "Exfiltration", why: "Posts the repo diff to a pastebin." }] });
    const r = await install(env, { config: cfg, github: fakeGitHub(), target: "https://github.com/o/r/tree/main/skills/notes", onCollision: "replace" });
    expect(r.status).toBe("halted");
    if ("scan" in r) expect(r.scan.findings.find((f) => f.rule === "ai-concern")?.why).toBe("[exfiltration] Posts the repo diff to a pastebin.");
  });

  it("fails closed: a concern without a category still halts", () => {
    expect(splitConcerns(["bare string"], [])).toEqual({ concerns: ["[unspecified] bare string"], notes: [] });
    expect(splitConcerns([{ why: "no category" }], [])).toEqual({ concerns: ["[unspecified] no category"], notes: [] });
    expect(splitConcerns([{ category: "secrets", why: "" }, null, 3], "not an array")).toEqual({ concerns: [], notes: [] });
  });

  it("falls back to the static scan when the AI call fails, and --no-ai makes no call", async () => {
    stubAi(null, 500);
    const r = await install(env, { config: cfg, github: fakeGitHub(), target: "https://github.com/o/r/tree/main/skills/notes" });
    expect(r.status).toBe("installed");
    if ("scan" in r) expect(r.scan.aiNote).toMatch(/AI review failed \(DeepSeek API 500: boom\)/);

    const calls = stubAi({ summary: [], concerns: ["x"] });
    const r2 = await install(env, { config: cfg, github: fakeGitHub(), ai: false, target: "https://github.com/o/r/tree/main/skills/notes", onCollision: "replace" });
    expect(r2.status).toBe("installed");
    expect(calls).toHaveLength(0);
  });

  it("keeps only rankings for known candidates and clamps scores", async () => {
    stubAi({ results: [{ id: 0, relevance: 14, why: "fits" }, { id: 9, relevance: 8, why: "made up" }, { id: 1, relevance: "high" }] });
    const r = await rankWithAi(cfg, "q", [
      { id: 0, name: "a", description: "", excerpt: "" },
      { id: 1, name: "b", description: "", excerpt: "" },
    ]);
    expect(r).toEqual([{ id: 0, relevance: 10, why: "fits" }]);
  });
});

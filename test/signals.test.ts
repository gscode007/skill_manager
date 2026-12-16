import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GitHub } from "../src/core/github.ts";
import { blendedScore, byTierThenScore, isTrending, isUnderused, popularityScore, starsSpeakForSkill } from "../src/core/rank.ts";
import { find } from "../src/core/scout.ts";
import { Web, hnBuzz, hnRepos, installsIndex, installsKey, skillsShSearch } from "../src/core/signals.ts";
import { DEFAULT_CONFIG } from "../src/core/state.ts";
import type { Env, RepoMeta, ScoredCandidate } from "../src/core/types.ts";

const NOW = Date.parse("2026-12-16T00:00:00Z");
const DAY = 86400;

const meta = (repo: string, stars: number): RepoMeta => ({ repo, stars, pushedAt: "2026-12-01T00:00:00Z", openIssues: 0, fork: false, archived: false, description: "" });

const webWith = (routes: Record<string, unknown>) =>
  new Web({
    now: () => NOW,
    fetchImpl: (async (input: string | URL | Request) => {
      const url = String(input);
      const hit = Object.entries(routes).find(([k]) => url.includes(k));
      return hit ? Response.json(hit[1]) : new Response("nf", { status: 404 });
    }) as typeof fetch,
  });

describe("popularity", () => {
  it("weighs installs over stars and leaves unknown signals out", () => {
    const used = popularityScore({ pathInRepo: "", meta: meta("a/b", 50), signals: { installs: 170_000, hnPoints: 0 } });
    const starred = popularityScore({ pathInRepo: "", meta: meta("c/d", 300), signals: { installs: 0, hnPoints: 0 } });
    expect(used).toBeGreaterThan(starred);
    // No skills.sh lookup: judged on stars alone, not dragged down by a missing install count.
    expect(popularityScore({ pathInRepo: "", meta: meta("e/f", 10_000) })).toBe(1);
    expect(popularityScore({ pathInRepo: "x" })).toBe(0.2);
  });

  it("ignores the stars of a repo that isn't about skills", () => {
    const lib = { ...meta("kellerza/sunsynk", 344), description: "Deye/Sunsynk Inverter Python library" };
    expect(starsSpeakForSkill({ meta: lib, pathInRepo: ".cursor/rules/kiss.mdc" })).toBe(false);
    expect(starsSpeakForSkill({ meta: lib, pathInRepo: "" })).toBe(true);
    expect(starsSpeakForSkill({ meta: { ...meta("o/agent-kit", 5), description: "" }, pathInRepo: "skills/x" })).toBe(true);
    expect(isUnderused({ relevance: 9, quality: 0.8, maintenance: 1, meta: lib, pathInRepo: "skills/kiss", signals: { installs: 0 } })).toBe(false);
  });

  it("blends relevance 0.45, popularity 0.4, maintenance 0.15", () => {
    expect(blendedScore(10, 1, 1)).toBe(1);
    expect(blendedScore(10, 0, 0)).toBe(0.45);
    expect(blendedScore(0, 1, 0)).toBe(0.4);
  });

  it("puts every strong match above good ones, then orders by score", () => {
    const c = (relevance: number, score: number) => ({ relevance, score }) as ScoredCandidate;
    const sorted = [c(7.9, 0.95), c(8, 0.5), c(9, 0.6)].sort(byTierThenScore);
    expect(sorted.map((x) => x.relevance)).toEqual([9, 8, 7.9]);
  });

  it("flags trending from recent Hacker News points and underused from few installs", () => {
    expect(isTrending({ signals: { hnRecentPoints: 25 } })).toBe(true);
    expect(isTrending({ signals: { hnRecentPoints: 5 } })).toBe(false);
    const base = { relevance: 9, quality: 0.8, maintenance: 1, meta: meta("a/b", 400), pathInRepo: "" };
    expect(isUnderused({ ...base, signals: { installs: 40 } })).toBe(true);
    expect(isUnderused({ ...base, signals: { installs: 40_000 } })).toBe(false);
    expect(isUnderused({ ...base, signals: {} })).toBe(false); // never looked up: unknown, not underused
    expect(isUnderused({ ...base, relevance: 7, signals: { installs: 40 } })).toBe(false);
  });
});

describe("outside sources", () => {
  it("parses skills.sh hits and indexes them by repo and skill name", async () => {
    const web = webWith({
      "skills.sh/api/search": { skills: [{ source: "o/r", skillId: "pony-tail", name: "pony-tail", installs: 12 }, { source: "not a repo", skillId: "x", installs: 1 }] },
    });
    const hits = await skillsShSearch(web, "pony");
    expect(hits).toEqual([{ repo: "o/r", skillId: "pony-tail", name: "pony-tail", installs: 12 }]);
    expect(installsIndex(hits).get(installsKey("O/R", "Pony_Tail"))).toBe(12);
    expect(web.contacted.has("skills.sh")).toBe(true);
  });

  it("counts only Hacker News posts that link into the exact repo, and recent points separately", async () => {
    const web = webWith({
      "hn.algolia.com": {
        hits: [
          { url: "https://github.com/o/r", points: 100, created_at_i: NOW / 1000 - 400 * DAY },
          { url: "https://github.com/o/r/tree/main/skill", points: 30, created_at_i: NOW / 1000 - 3 * DAY },
          { url: "https://github.com/o/r-other", points: 999, created_at_i: NOW / 1000 },
        ],
      },
    });
    expect(await hnBuzz(web, "o/r")).toEqual({ posts: 2, points: 130, recentPoints: 30 });
  });

  it("discovers GitHub repos linked from Hacker News posts, most upvoted first", async () => {
    const web = webWith({
      "hn.algolia.com": { hits: [{ url: "https://github.com/a/low", points: 3 }, { url: "https://blog.example.com/x", points: 500 }, { url: "https://github.com/b/high.git", points: 90 }] },
    });
    expect(await hnRepos(web, "pony")).toEqual([
      { repo: "b/high", points: 90 },
      { repo: "a/low", points: 3 },
    ]);
  });
});

describe("find with popularity", () => {
  const tempEnv = (): Env => {
    const home = mkdtempSync(path.join(os.tmpdir(), "sm-signals-"));
    return { home, projectDir: path.join(home, "proj") };
  };
  const skill = (name: string, desc: string) => `---\nname: ${name}\ndescription: ${desc}\n---\n# ${name}\n\n- step one\n`;

  it("ranks the widely installed original above a more-starred copy, and says what it sent where", async () => {
    const files: Record<string, string> = {
      "lists/awesome/HEAD/README.md": [
        "- [ponytail](https://github.com/fork/pt/tree/main/ponytail) - Lazy senior dev mode",
        "- [ponytail](https://github.com/orig/pt/tree/main/ponytail) - Forces the laziest solution that works",
      ].join("\n"),
      "fork/pt/main/ponytail/SKILL.md": skill("ponytail", "Lazy senior dev mode for coding tasks"),
      "orig/pt/main/ponytail/SKILL.md": skill("ponytail", "Forces the laziest solution that actually works"),
    };
    const repos: Record<string, RepoMeta> = { "fork/pt": meta("fork/pt", 300), "orig/pt": meta("orig/pt", 40) };
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith("https://raw.githubusercontent.com/")) {
        const body = files[url.slice("https://raw.githubusercontent.com/".length)];
        return new Response(body ?? "nf", { status: body ? 200 : 404 });
      }
      const m = /\/repos\/([^/]+\/[^/?]+)$/.exec(url);
      const r = m ? repos[m[1] as string] : undefined;
      if (r) return Response.json({ full_name: r.repo, stargazers_count: r.stars, pushed_at: r.pushedAt, open_issues_count: 0, fork: false, archived: false, description: "" });
      if (url.includes("/search/repositories")) return Response.json({ items: [] });
      return new Response("{}", { status: 404 });
    }) as typeof fetch;
    const web = webWith({
      "skills.sh/api/search": { skills: [{ source: "orig/pt", skillId: "ponytail", name: "ponytail", installs: 170_000 }] },
      "hn.algolia.com": { hits: [] },
    });

    const r = await find(tempEnv(), {
      query: "ponytail",
      mode: "heuristic",
      installed: [],
      github: new GitHub({ fetchImpl }),
      web,
      config: { ...DEFAULT_CONFIG, sources: [{ kind: "awesome-list", repo: "lists/awesome", path: "README.md" }] },
    });
    expect(r.results.map((c) => c.repo)).toEqual(["orig/pt", "fork/pt"]);
    expect(r.results[0]?.signals?.installs).toBe(170_000);
    expect(r.results[1]?.signals?.installs).toBe(0);
    expect(r.webSent).toMatch(/skills\.sh/);
    expect(r.webSent).toMatch(/hn\.algolia\.com/);
  });

  it("contacts no outside source when a test injects GitHub without a web client", async () => {
    const fetchImpl = (async () => Response.json({ items: [] })) as unknown as typeof fetch;
    const r = await find(tempEnv(), { query: "pdf", mode: "heuristic", installed: [], github: new GitHub({ fetchImpl }), config: { ...DEFAULT_CONFIG, sources: [] } });
    expect(r.webSent).toBeUndefined();
  });
});

describe("trending feed", () => {
  it("measures stars per day since creation, counting a brand-new repo as a week old", async () => {
    const { starsPerDay } = await import("../src/core/trending.ts");
    expect(starsPerDay({ ...meta("a/b", 700), createdAt: new Date(NOW - 70 * DAY * 1000).toISOString() }, NOW)).toBe(10);
    expect(starsPerDay({ ...meta("a/b", 700), createdAt: new Date(NOW - DAY * 1000).toISOString() }, NOW)).toBe(100);
    expect(starsPerDay(meta("a/b", 700), NOW)).toBe(0);
  });

  it("puts underused first, then trending, then the hottest", async () => {
    const { trendOrder } = await import("../src/core/trending.ts");
    const c = (name: string, o: Partial<ScoredCandidate>) => ({ name, ...o }) as ScoredCandidate;
    const sorted = [c("hot", { starsPerDay: 300 }), c("trend", { trending: true, starsPerDay: 5 }), c("under", { underused: true, starsPerDay: 1 })].sort(trendOrder);
    expect(sorted.map((x) => x.name)).toEqual(["under", "trend", "hot"]);
  });

  it("finds repos from recent Hacker News posts about skills", async () => {
    const { hnRecentSkillRepos } = await import("../src/core/signals.ts");
    const web = webWith({ "hn.algolia.com": { hits: [{ url: "https://github.com/a/skills", points: 40 }, { url: "https://example.com", points: 900 }] } });
    expect([...(await hnRecentSkillRepos(web))]).toEqual([["a/skills", 40]]);
  });
});

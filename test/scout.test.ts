import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GitHub, rateLimitWait, RateLimitedError } from "../src/core/github.ts";
import { capPerRepo, contentHash, dedupe, heuristicRelevance, maintenanceScore, qualityScore } from "../src/core/rank.ts";
import { find, heuristicQueries, isNameMatch, looksLikeName, markInstalled, recordLastSearch } from "../src/core/scout.ts";
import { parseAwesomeList, parseMarketplace, skillFilePath } from "../src/core/sources.ts";
import { DEFAULT_CONFIG, loadLastSearch } from "../src/core/state.ts";
import { queryTerms, stem } from "../src/core/text.ts";
import type { Env, InstalledSkill, RepoMeta, ScoredCandidate } from "../src/core/types.ts";

const meta = (repo: string, stars: number, pushedAt = "2026-12-01T00:00:00Z", extra: Partial<RepoMeta> = {}): RepoMeta => ({
  repo,
  stars,
  pushedAt,
  openIssues: 0,
  fork: false,
  archived: false,
  description: "",
  ...extra,
});

const cand = (o: Partial<ScoredCandidate> & { name: string; repo: string }): ScoredCandidate => ({
  format: "skill-md",
  pathInRepo: o.name,
  ref: "HEAD",
  description: "",
  excerpt: "",
  contentHash: o.name,
  wellFormed: true,
  sources: ["test"],
  tools: ["claude-code", "codex"],
  url: "",
  relevance: 8,
  maintenance: 1,
  quality: 1,
  score: 0.9,
  why: "",
  ...o,
});

describe("text", () => {
  it("stems plural and verb forms together", () => {
    expect(stem("messages")).toBe(stem("message"));
    expect(stem("commits")).toBe(stem("commit"));
    expect(stem("systems")).toBe(stem("system"));
  });

  it("weights generic verbs down and keeps adjacent strong words as phrases", () => {
    const q = queryTerms("write better git commit messages");
    expect(q.primary.find((t) => t.word === "better")?.weight).toBeLessThan(1);
    expect(q.primary.find((t) => t.word === "commit")?.weight).toBe(1);
    expect(q.phrases).toContainEqual([stem("commit"), stem("messages")]);
  });

  it("builds search queries from the strong words", () => {
    expect(heuristicQueries("turn a website into a design system")[0]).toBe("website design system");
    // Rewordings beyond the first, so skills described in other words still surface; a bare name stays one query.
    expect(heuristicQueries("turn a website into a design system")).toEqual(expect.arrayContaining(["design system", "website design"]));
    expect(heuristicQueries("write better git commit messages").length).toBeGreaterThanOrEqual(4);
    expect(heuristicQueries("ponytail")).toEqual(["ponytail"]);
  });
});

describe("relevance", () => {
  const q = "turn a website into a design system";

  it("scores an exact match high and a tangential one below the bar", () => {
    const exact = heuristicRelevance(q, {
      name: "extract-design-system",
      description: "Extract design tokens from a public website and generate a design system.",
      body: "",
    });
    const loose = heuristicRelevance(q, {
      name: "brand-identity",
      description: "Design a brand visual identity system covering logo and color.",
      body: "",
    });
    expect(exact.relevance).toBeGreaterThanOrEqual(9);
    expect(loose.relevance).toBeLessThan(6);
    expect(exact.matchedHead).toEqual(["website", "design", "system"]);
  });

  it("judges by content, not repo name, and counts synonyms", () => {
    const r = heuristicRelevance(q, { name: "site-to-tokens", description: "Turn any site URL into a design system of tokens.", body: "" });
    expect(r.relevance).toBeGreaterThanOrEqual(8);
  });

  it("gives body-only matches partial credit", () => {
    const head = heuristicRelevance("git commit messages", { name: "commit-helper", description: "git commit messages", body: "" });
    const body = heuristicRelevance("git commit messages", { name: "helper", description: "assists", body: "writes git commit messages" });
    expect(body.relevance).toBeGreaterThan(0);
    expect(body.relevance).toBeLessThan(head.relevance);
  });
});

describe("maintenance and quality", () => {
  const now = Date.parse("2026-12-10T00:00:00Z");
  it("rewards recent activity, zeroes archived repos", () => {
    expect(maintenanceScore(meta("a/b", 1, "2026-12-01T00:00:00Z"), now)).toBe(1);
    expect(maintenanceScore(meta("a/b", 1, "2024-01-01T00:00:00Z"), now)).toBe(0);
    expect(maintenanceScore(meta("a/b", 1, "2026-12-01T00:00:00Z", { archived: true }), now)).toBe(0);
    expect(maintenanceScore(undefined, now)).toBe(0.5);
  });

  it("rewards stars, frontmatter and structured instructions", () => {
    const body = "# Steps\n" + Array.from({ length: 12 }, (_, i) => `- step ${i}`).join("\n");
    expect(qualityScore(meta("a/b", 5000), true, body)).toBeGreaterThan(qualityScore(meta("a/b", 0), false, "do it"));
  });

});

describe("dedupe", () => {
  it("collapses copies by content hash into the most-starred original", () => {
    const out = dedupe([
      cand({ name: "x", repo: "fork/x", contentHash: "h1", meta: meta("fork/x", 3), sources: ["a"] }),
      cand({ name: "x", repo: "orig/x", contentHash: "h1", meta: meta("orig/x", 900), sources: ["b"] }),
      cand({ name: "y", repo: "orig/y", contentHash: "h2" }),
    ]);
    expect(out.map((c) => c.repo)).toEqual(["orig/x", "orig/y"]);
    expect(out[0]?.sources.sort()).toEqual(["a", "b"]);
  });

  it("collapses lightly edited copies by name + description, preferring the more recent on equal stars", () => {
    const out = dedupe([
      cand({ name: "x", repo: "a/x", contentHash: "h1", description: "Does X", meta: meta("a/x", 10, "2025-01-01T00:00:00Z") }),
      cand({ name: "x", repo: "b/x", contentHash: "h2", description: "Does  X", meta: meta("b/x", 10, "2026-06-01T00:00:00Z") }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]?.repo).toBe("b/x");
  });

  it("hashes ignoring whitespace and case", () => {
    expect(contentHash("Hello  World\n")).toBe(contentHash("hello world"));
  });

  it("caps results per repo", () => {
    const list = ["a", "b", "c"].map((n) => cand({ name: n, repo: "big/collection" }));
    expect(capPerRepo([...list, cand({ name: "d", repo: "other/r" })], 2).map((c) => c.name)).toEqual(["a", "b", "d"]);
  });
});

describe("curated sources", () => {
  it("parses awesome-list links to skill folders and skips repo roots and other files", () => {
    const md = [
      "- **[pdf](https://github.com/anthropics/skills/tree/main/skills/pdf)** - Extract text and tables from PDFs",
      "- [collection](https://github.com/someone/all-skills) - many skills",
      "- [readme](https://github.com/a/b/blob/main/README.md)",
      "- [rule](https://github.com/a/b/blob/main/.cursor/rules/react.mdc) - React rules",
      "- [file](https://github.com/a/b/blob/dev/tools/x/SKILL.md) - x",
    ].join("\n");
    const ps = parseAwesomeList(md, "list:test");
    expect(ps.map((p) => [p.repo, p.ref, p.pathInRepo, p.format])).toEqual([
      ["anthropics/skills", "main", "skills/pdf", "skill-md"],
      ["a/b", "main", ".cursor/rules/react.mdc", "cursor-mdc"],
      ["a/b", "dev", "tools/x", "skill-md"],
    ]);
    expect(ps[0]?.hint).toContain("Extract text and tables");
  });

  it("parses marketplace manifests relative to the plugin source", () => {
    const json = JSON.stringify({
      plugins: [
        { name: "docs", description: "Document skills", source: "./", skills: ["./skills/pdf", "./skills/xlsx"] },
        { name: "nested", source: "./plugins/n", skills: ["./skills/a"] },
        { name: "remote", source: { source: "github", repo: "x/y" }, skills: ["./s"] },
      ],
    });
    expect(parseMarketplace(json, "o/r", "HEAD", "m").map((p) => p.pathInRepo)).toEqual(["skills/pdf", "skills/xlsx", "plugins/n/skills/a"]);
    expect(parseMarketplace("not json", "o/r", "HEAD", "m")).toEqual([]);
  });

  it("knows which file to fetch", () => {
    expect(skillFilePath({ pathInRepo: "skills/pdf", format: "skill-md" })).toBe("skills/pdf/SKILL.md");
    expect(skillFilePath({ pathInRepo: "", format: "skill-md" })).toBe("SKILL.md");
    expect(skillFilePath({ pathInRepo: ".cursor/rules/a.mdc", format: "cursor-mdc" })).toBe(".cursor/rules/a.mdc");
  });
});

describe("github client", () => {
  it("reads rate-limit waits from retry-after or reset headers, and ignores other 403s", () => {
    expect(rateLimitWait(new Headers({ "retry-after": "30" }))).toBe(30);
    expect(rateLimitWait(new Headers({ "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1100" }), 1000_000)).toBe(100);
    expect(rateLimitWait(new Headers({}))).toBeUndefined();
  });

  it("gives up with RateLimitedError when the wait is too long", async () => {
    const f = (async () =>
      new Response("{}", {
        status: 403,
        headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 3600) },
      })) as typeof fetch;
    await expect(new GitHub({ fetchImpl: f }).api("/search/repositories?q=x")).rejects.toBeInstanceOf(RateLimitedError);
  });
});

function tempEnv(): Env {
  const home = mkdtempSync(path.join(os.tmpdir(), "sm-scout-"));
  process.env.SKILL_MANAGER_HOME = path.join(home, ".skill-manager");
  return { home, projectDir: home };
}

describe("markInstalled", () => {
  it("marks same-content and same-name installs, and flags upgrades from the manifest", async () => {
    const env = tempEnv();
    const dir = path.join(env.home, "s", "pdf");
    mkdirSync(dir, { recursive: true });
    const text = "---\nname: pdf\ndescription: d\n---\nbody";
    writeFileSync(path.join(dir, "SKILL.md"), text);
    const inst: InstalledSkill = {
      name: "pdf",
      description: "d",
      tool: "claude-code",
      scope: "global",
      origin: "user",
      format: "skill-md",
      path: dir,
      root: path.dirname(dir),
      readOnly: false,
      problems: [],
    };
    const same = cand({ name: "renamed", repo: "a/pdf", contentHash: contentHash(text) });
    const named = cand({ name: "pdf", repo: "b/pdf", pathInRepo: "skills/pdf", contentHash: "new" });
    const other = cand({ name: "xlsx", repo: "c/x" });
    const manifest = [
      {
        name: "pdf",
        upstreamName: "pdf",
        tool: "claude-code" as const,
        scope: "global" as const,
        path: dir,
        format: "skill-md" as const,
        source: "github" as const,
        repo: "b/pdf",
        pathInRepo: "skills/pdf",
        ref: "HEAD",
        sha: "s",
        contentHash: "old",
        files: {},
        installedAt: "",
        scanVerdict: "clean" as const,
      },
    ];
    const out = await markInstalled([same, named, other], [inst], manifest);
    expect(out[0]?.installed).toEqual({ as: "pdf", tool: "claude-code", sameContent: true });
    expect(out[1]?.upgrade).toBe(true);
    expect(out[2]?.installed).toBeUndefined();
  });
});

describe("find (mocked GitHub)", () => {
  it("searches, fetches, ranks, dedupes, and records last-search", async () => {
    const env = tempEnv();
    const skill = (name: string, desc: string) => `---\nname: ${name}\ndescription: ${desc}\n---\n# ${name}\n\n- step one\n`;
    const files: Record<string, string> = {
      "lists/awesome/HEAD/README.md": [
        "- [commit-msg](https://github.com/good/commit/tree/main/skills/commit-msg) - Write git commit messages",
        "- [commit-msg](https://github.com/copy/commit/tree/main/skills/commit-msg) - Write git commit messages",
        "- [pdf](https://github.com/x/pdf/tree/main/pdf) - PDF tools",
        "- [git-log](https://github.com/y/gl/tree/main/git-log) - pretty git log output",
      ].join("\n"),
      "good/commit/main/skills/commit-msg/SKILL.md": skill("commit-msg", "Generate clear git commit messages from staged changes"),
      "copy/commit/main/skills/commit-msg/SKILL.md": skill("commit-msg", "Generate clear git commit messages from staged changes"),
      "x/pdf/main/pdf/SKILL.md": skill("pdf", "Extract text from PDF files"),
      "y/gl/main/git-log/SKILL.md": skill("git-log", "Pretty git log output"),
    };
    const repos: Record<string, RepoMeta> = {
      "good/commit": meta("good/commit", 500),
      "copy/commit": meta("copy/commit", 2, undefined, { fork: true }),
    };
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith("https://raw.githubusercontent.com/")) {
        const body = files[url.slice("https://raw.githubusercontent.com/".length)];
        return new Response(body ?? "nf", { status: body ? 200 : 404 });
      }
      const m = /\/repos\/([^/]+\/[^/?]+)$/.exec(url);
      const r = m ? repos[m[1] as string] : undefined;
      if (r) {
        return Response.json({
          full_name: r.repo,
          stargazers_count: r.stars,
          pushed_at: r.pushedAt,
          open_issues_count: 0,
          fork: r.fork,
          archived: false,
          description: "",
        });
      }
      if (url.includes("/search/repositories")) return Response.json({ items: [] });
      return new Response("{}", { status: 404 });
    }) as typeof fetch;

    const r = await find(env, {
      query: "write better git commit messages",
      mode: "heuristic",
      installed: [],
      github: new GitHub({ fetchImpl }),
      config: { ...DEFAULT_CONFIG, sources: [{ kind: "awesome-list", repo: "lists/awesome", path: "README.md" }] },
    });
    expect(r.results.map((c) => c.repo)).toEqual(["good/commit"]);
    expect(r.results[0]?.why).toMatch(/commit/);
    expect(r.results[0]?.tools).toEqual(["claude-code", "codex"]);
    expect(r.warnings.join(" ")).toMatch(/gh auth login/);

    await recordLastSearch(env, r);
    expect((await loadLastSearch(env))?.results[0]).toMatchObject({ n: 1, name: "commit-msg", repo: "good/commit", pathInRepo: "skills/commit-msg" });
  });

  it("puts a skill searched by name first, even below the relevance bar, and keeps weaker ones under more", async () => {
    const env = tempEnv();
    const skill = (name: string, desc: string) => `---\nname: ${name}\ndescription: ${desc}\n---\n# ${name}\n\n- step one\n`;
    const files: Record<string, string> = {
      "lists/awesome/HEAD/README.md": [
        "- [frontend-design](https://github.com/a/fd/tree/main/frontend-design) - Bold UI",
        "- [frontend-tests](https://github.com/b/ft/tree/main/frontend-tests) - Frontend unit tests and design checks",
      ].join("\n"),
      "a/fd/main/frontend-design/SKILL.md": skill("frontend-design", "Make interfaces that look distinctive"),
      "b/ft/main/frontend-tests/SKILL.md": skill("frontend-tests", "Write frontend unit tests; check the design"),
    };
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith("https://raw.githubusercontent.com/")) {
        const body = files[url.slice("https://raw.githubusercontent.com/".length)];
        return new Response(body ?? "nf", { status: body ? 200 : 404 });
      }
      if (url.includes("/search/repositories")) return Response.json({ items: [] });
      return new Response("{}", { status: 404 });
    }) as typeof fetch;

    const r = await find(env, {
      query: "frontend-design",
      mode: "heuristic",
      installed: [],
      github: new GitHub({ fetchImpl }),
      config: { ...DEFAULT_CONFIG, minRelevance: 9.5, sources: [{ kind: "awesome-list", repo: "lists/awesome", path: "README.md" }] },
    });
    expect(r.results[0]).toMatchObject({ name: "frontend-design", nameMatch: true });
    expect(r.results.filter((c) => !c.nameMatch)).toEqual([]);
    expect(r.more.map((c) => c.name)).toEqual(["frontend-tests"]);
  });
});

describe("name matching", () => {
  it("matches names ignoring case and separators, and prefixes only for longer queries", () => {
    expect(isNameMatch("Frontend Design", "frontend-design")).toBe(true);
    expect(isNameMatch("frontend-design", "frontend-design-pro")).toBe(true);
    expect(isNameMatch("pdf", "pdf-tools")).toBe(false);
    expect(isNameMatch("pdf", "PDF")).toBe(true);
    expect(looksLikeName("frontend-design")).toBe(true);
    expect(looksLikeName("turn a website into a design system")).toBe(false);
  });
});

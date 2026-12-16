import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { cleanupReport, listingTokens } from "../src/core/cleanup.ts";
import { GitHub } from "../src/core/github.ts";
import { preview, uninstall } from "../src/core/install.ts";
import { DEFAULT_CONFIG } from "../src/core/state.ts";
import type { Env } from "../src/core/types.ts";

let env: Env;
beforeEach(() => {
  const home = mkdtempSync(path.join(os.tmpdir(), "sm-cleanup-"));
  mkdirSync(path.join(home, ".claude", "skills"), { recursive: true });
  process.env.SKILL_MANAGER_HOME = path.join(home, ".skill-manager");
  delete process.env.DEEPSEEK_API_KEY; // never call a real AI from tests
  env = { home, projectDir: path.join(home, "project") };
});

const skillsDir = () => path.join(env.home, ".claude", "skills");
function addSkill(folder: string, name: string, description: string, body = "Do the thing.") {
  const dir = path.join(skillsDir(), folder);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "SKILL.md"), `---\nname: ${name}\ndescription: ${description}\n---\n${body}\n`);
  return dir;
}

describe("cleanup report", () => {
  it("estimates listing cost from name and description", () => {
    expect(listingTokens("pdf", "x".repeat(97))).toBe(25 + 6);
  });

  it("groups identical copies and same-name skills, and totals what removing the extras saves", async () => {
    addSkill("notes", "notes", "Tidy meeting notes");
    addSkill("notes-copy", "notes", "Tidy meeting notes");
    addSkill("deploy", "deploy", "Ship the app");
    addSkill("deploy-old", "deploy", "Ship the app, the old way", "Different steps.");
    addSkill("solo", "solo", "Only one of me");

    const r = await cleanupReport(env);
    expect(r.tools.find((t) => t.tool === "claude-code")?.skills).toBe(5);

    const groups = r.duplicates.map((g) => [g.reason, g.keep.name, g.extra.length]).sort();
    expect(groups).toEqual([
      ["same-content", "notes", 1],
      ["same-name", "deploy", 1],
    ]);
    // With no other tie-breaker the shorter path is kept, and paths leave the report with ~.
    const notes = r.duplicates.find((g) => g.reason === "same-content");
    expect(notes?.keep.path).toMatch(/^~.*notes$/);
    expect(notes?.extra[0]?.path).toMatch(/notes-copy$/);

    // Only the identical copy counts as savable; the different "deploy" is the user's call.
    expect(r.savable.skills).toBe(1);
    expect(r.savable.tokens).toBe(notes?.extra[0]?.tokens);
    expect(r.heaviest[0]?.name).toBe("deploy");
  });

  it("removes exactly the copy asked for when two skills share a name", async () => {
    const keep = addSkill("deploy", "deploy", "Ship the app");
    const extra = addSkill("deploy-old", "deploy", "Ship the app, the old way");

    await expect(uninstall(env, { name: "deploy", path: path.join(skillsDir(), "nope"), force: true })).rejects.toThrow(/no installed skill/);
    const u = await uninstall(env, { name: "deploy", tool: "claude-code", path: extra, force: true });
    expect(u.status).toBe("uninstalled");
    expect(existsSync(extra)).toBe(false);
    expect(existsSync(keep)).toBe(true);
  });
});

describe("preview", () => {
  it("returns the skill text, its files and a scan, and leaves nothing on disk", async () => {
    const sha = "b".repeat(40);
    const raw: Record<string, string> = {
      "skills/pdf/SKILL.md": "---\nname: pdf\ndescription: Read PDFs\n---\nExtract text from a PDF.\n",
      "skills/pdf/ref/forms.md": "Forms.",
    };
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/commits/main")) return Response.json({ sha, commit: { tree: { sha: "root" } } });
      if (url.includes(`/git/trees/${sha}`)) {
        return Response.json({
          tree: [
            { path: "skills/pdf", type: "tree", sha: "tree-pdf" },
            { path: "skills/pdf/SKILL.md", type: "blob", sha: "b1", size: 60 },
            { path: "skills/pdf/ref", type: "tree", sha: "t2" },
            { path: "skills/pdf/ref/forms.md", type: "blob", sha: "b2", size: 6 },
          ],
        });
      }
      const m = new RegExp(`raw\\.githubusercontent\\.com/o/r/${sha}/(.+)$`).exec(url);
      if (m && raw[m[1] as string]) return new Response(raw[m[1] as string]);
      return new Response("nf", { status: 404 });
    }) as typeof fetch;

    const p = await preview(env, { url: "https://github.com/o/r/tree/main/skills/pdf", github: new GitHub({ fetchImpl }), config: DEFAULT_CONFIG });
    expect(p.name).toBe("pdf");
    expect(p.description).toBe("Read PDFs");
    expect(p.text).toMatch(/Extract text/);
    expect(p.truncated).toBe(false);
    expect(p.files.map((f) => f.path)).toEqual(["SKILL.md", "ref/forms.md"]);
    expect(p.scan.verdict).toBe("clean");

    // Nothing was installed, and the downloaded copy is gone.
    expect(readdirSync(skillsDir())).toEqual([]);
    const smHome = process.env.SKILL_MANAGER_HOME as string;
    const left = existsSync(smHome) ? readdirSync(smHome, { recursive: true }).map(String).filter((f) => f.endsWith("SKILL.md")) : [];
    expect(left).toEqual([]);
  });
});

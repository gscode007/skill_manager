# Build: Skill Manager — scout, inventory, and one-word install for AI agent skills

You are building a local tool in this repo (`c:\code\projects\skill_manager`, Windows 11, git initialized, `gh` CLI already authenticated). Read this whole brief before writing code.

## Why this exists
I use skills across Claude Code, Codex, and Cursor. Finding good ones today wastes my time: searches return irrelevant or abandoned repos, duplicates of what I already have, and I often never find the skill I actually needed. Installing means figuring out the right folder per tool by hand. This tool fixes three things:
1. **Scout**: I describe a skill in plain English; it searches GitHub and returns a short, ranked list of skills that genuinely fit, each with a one-line reason.
2. **Inventory**: it shows every skill I already have, across all tools, in one place.
3. **Install**: I say "install" (or "install 2"), and it does every step, safely.

Optimize every decision for: relevant results, few results, no wasted steps for me.

## Architecture (one core, two front ends)
- **Language:** TypeScript throughout. Node 20+.
- **`src/core/`**: all logic (adapters, search, ranking, security scan, install, manifest). No UI code here. Fully unit-testable.
- **CLI** (`skills` command via a `bin` entry, run with `tsx` or compiled): `find "<description>"`, `list`, `install <n|name|github-url> [--project] [--tool <id>]`, `update [name|--all]`, `uninstall <name>`, `ui`. Every command supports `--json` for machine-readable output.
- **Claude Code skill** at `~/.claude/skills/skill-manager/SKILL.md`: lets me say "find me a skill that…", "show my skills", "install 2" in a Claude Code session. It calls the CLI with `--json`, and in this mode Claude does the relevance ranking itself in-session (`find --no-llm` returns raw candidates), so no API cost.
- **Local app/widget**: Next.js (App Router) + React + Tailwind. API routes call `src/core` directly. Bind to `127.0.0.1` only. Compact widget layout (~440px wide, works when resized larger), installable as a PWA. `skills ui` starts the server and opens it in its own app window (`msedge --app=http://127.0.0.1:<port>` or Chrome equivalent, fallback to default browser).
- **State** in `~/.skill-manager/`: `manifest.json` (what this tool installed), `last-search.json` (so "install 2" resolves), `cache/` (search + curated-list cache, 24h TTL), `trash/` (uninstall backups), `config.json`.
- **LLM calls** (UI mode only): Anthropic SDK, key from `ANTHROPIC_API_KEY`. Use `claude-haiku-5-5` for query expansion and ranking, `claude-sonnet-5-5` for the security summary; make both configurable. If no key is set, fall back to heuristic ranking and say so in the UI.

## Tool adapters
Define one interface and implement it per tool, so adding a tool later is one file:
```ts
interface ToolAdapter {
  id: "claude-code" | "codex" | "cursor";
  detect(): Promise<boolean>;                       // is this tool present on this machine
  listInstalled(): Promise<InstalledSkill[]>;
  installDir(scope: "global" | "project", name: string): string;
  accepts(candidate: SkillCandidate): boolean;      // can this skill format run on this tool
  postInstallCheck(path: string): Promise<CheckResult>;
}
```
Starting locations (verify each one against the tool's current docs or the real filesystem before relying on it, and note in the README what you confirmed; paths change between versions):
- Claude Code: `~/.claude/skills/<name>/SKILL.md` (global), `.claude/skills/` (project). Also *list* plugin skills under `~/.claude/plugins/` as read-only entries labeled "via plugin <x>".
- Codex: its skills directory under `~/.codex/` (confirm the current path).
- Cursor: `.cursor/rules/*.mdc` (project). If Cursor has no file-based global location, say so in `list` output instead of guessing.

Default install scope is **global**; `--project` (or a toggle in the UI) installs into the current/selected project.

## Scout pipeline
1. **Expand the query**: turn my description into 3–5 search phrasings plus keywords (LLM in UI mode; in skill mode, Claude generates them and passes `--queries`).
2. **Search sources in parallel**, using `gh` for everything on GitHub:
   - `gh search code` for `SKILL.md` files (and `.mdc` for Cursor) matching the keywords
   - `gh search repos` on relevant topics (e.g. `claude-skills`, `agent-skills`, `cursor-rules`)
   - Curated "awesome" skill lists and plugin marketplace manifests: keep the list of these sources in `config.json`, fetch and cache them.
   Respect GitHub rate limits: back off on 403/429, and cap per-search candidates (~30) before fetching content.
3. **Fetch** each candidate's `SKILL.md` frontmatter and the first ~60 lines of its body.
4. **Dedupe** by repo+path and by content hash (forks and copies collapse into the most-starred, most-recent original). **Mark** anything I already have installed and drop it from the top results unless it's an upgrade.
5. **Rank** with this rubric:
   - Relevance to my description, judged from the SKILL.md content, not the repo name (0–10, weight 0.6)
   - Maintenance: last commit recency, open issues vs activity (weight 0.2)
   - Quality: stars, well-formed frontmatter (name + description), clear instructions (weight 0.2)
   Drop anything with relevance below 6.
6. **Return 5–8 results max**, numbered, each with: name, tool(s) it fits, repo, stars, last updated, and a one-line "why it matches." If nothing clears the bar, say so plainly and suggest a sharper query. Never pad the list with weak matches, because padding is exactly the time-waste this tool exists to remove.

## Install flow ("install" / "install 2")
1. Resolve the target: a number from `last-search.json`, a name, or a GitHub URL. Bare "install" with one top result picks #1; if ambiguous, ask which.
2. Pick the tool via `adapter.accepts()`. If more than one tool fits, install for the one I'm currently using (Claude Code in skill mode, ask in UI mode).
3. Download **only the skill's folder** at a pinned commit SHA into a quarantine dir (`~/.skill-manager/quarantine/`). Never execute anything from it.
4. **Security scan**: static checks first, then an LLM summary of the static findings plus the SKILL.md:
   - Executable files or scripts (`.sh`, `.ps1`, `.py`, `.js`, etc.) and what they do
   - Hooks or settings changes; instructions telling the agent to modify settings, permissions, or other skills
   - Network calls, downloads, `curl | sh` patterns
   - Requests for secrets, tokens, env vars, credentials
   - Obfuscation (base64 blobs, minified code, encoded payloads), hidden or prompt-injection-style instructions
   - Dependencies to install (`package.json`, `requirements.txt`)
   Always show me a 3–5 line summary. If the scan is clean (plain instructions, no scripts or only clearly benign ones), proceed automatically. If anything is flagged, **halt**, show exactly what was flagged and why, and wait for my explicit go-ahead. Never auto-install dependencies; list them and ask.
5. Handle name collisions: if a skill with that name exists, show both and ask (keep / replace / install as `<name>-2`).
6. Move from quarantine to the install dir, run `postInstallCheck` (file exists, frontmatter parses, appears in `list`), and record it in `manifest.json`: name, tool, scope, path, source repo, path-in-repo, commit SHA, content hash, installed_at, scan verdict.
7. Report in one or two lines: what was installed, where, and how to invoke it.

**Update**: compare manifest SHA to upstream; show a short summary of what changed; re-run the security scan on the new version; same halt rule applies.
**Uninstall**: move the folder to `trash/` (not permanent delete) and remove the manifest entry. Only touch skills this tool installed unless I pass `--force`.

## UI (widget)
Three tabs: **Find** (search box → ranked cards with why-it-matches, stars, updated date, "Installed" badge, Install button), **Installed** (grouped by tool, filter box, Update/Uninstall per item, source link), **Updates** (available updates with Update-all). Install shows a live progress panel: fetching → scanning → summary → installed, or halted with the flagged items and Proceed/Cancel. Keep it dense and fast, since it's a utility widget and not a landing page.

## Build order
Work in phases. After each phase, run it for real (not just unit tests), show me the output, and commit before moving on.
1. **Core + inventory**: adapters, `skills list`. Done when: `list` shows my actual installed Claude Code skills (I have many) plus anything found for Codex and Cursor.
2. **Scout**: `skills find`. Done when: `find "turn a website into a design system"` and `find "write better git commit messages"` each return ≤8 relevant, deduped results with why-lines, in under ~30s.
3. **Install / update / uninstall + security scan**: done when you've installed a real clean skill end-to-end, demonstrated a halt using a local test fixture that contains a `curl | sh` script, and uninstalled it to trash.
4. **Claude Code skill**: done when "find me a skill for X" then "install 2" works inside a Claude Code session.
5. **Next.js widget + `skills ui`**: done when all three tabs work against the same core and the app opens in its own window.

## Working rules
- Ask me only when a decision is genuinely mine (e.g., an ambiguous tool path you can't verify). Otherwise choose sensibly, note the choice in the README, and keep going.
- Write unit tests for core logic (ranking, dedupe, scan rules, path resolution, manifest) as you go.
- Don't claim a phase is done until you've run its acceptance check and seen it pass. If something fails, say so with the output.
- Finish with a README covering setup, commands, config, verified tool paths, and known limitations.

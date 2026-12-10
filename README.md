# skill-manager

Scout, inventory, and install AI agent skills across Claude Code, Codex, and Cursor.

Status: **Phase 1 (inventory)** and **Phase 2 (scout)** done. Install, the Claude Code skill and the widget come in later phases. See `BUILD_PROMPT.md`.

## Setup

```sh
npm install
node bin/skills.js list          # or: npm run skills -- list
npm link                         # optional: puts `skills` on your PATH
```

Needs Node 20 or newer. There is no build step: `bin/skills.js` runs the TypeScript sources through `tsx`.

## Commands

| Command | What it does |
|---|---|
| `skills list` | Every installed skill, grouped by tool and by where it lives |
| `skills list --long` | One per line, with descriptions |
| `skills list --tool <claude-code\|codex\|cursor>` | One tool only |
| `skills list --project-dir <dir>` | Inspect another project's project-scoped skills (default: current directory) |
| `skills list --json` | Machine-readable output |

| `skills find "<description>"` | Search GitHub for skills that fit, return at most 8 ranked results with a one-line "why it matches" |
| `skills find "<description>" --queries "a;b;c"` | Use these search phrasings instead of expanding the description |
| `skills find "<description>" --no-llm --json` | Raw candidates (up to 25, heuristic scores and SKILL.md excerpts) for Claude to rank in-session, at no API cost |

Skills with broken frontmatter are marked `[!]`, with the reason. `find` saves its numbered list to `~/.skill-manager/last-search.json` so a later `install 2` resolves.

## How `find` works

1. **Query expansion.** With `ANTHROPIC_API_KEY` set, `claude-haiku-5-5` writes 3–5 search phrasings plus keywords. Without a key it uses the description's content words and the phrases in it (e.g. "website design system", "design system"). In skill mode Claude passes `--queries`.
2. **Sources, in parallel.**
   - Curated lists from `config.json`, fetched as raw files (no API quota): the `anthropics/skills` marketplace manifest and the `travisvn`, `ComposioHQ` and `VoltAgent` awesome lists.
   - GitHub repo search, then each of the top 3 repos' file trees, to find their `SKILL.md` and `.cursor/rules/*.mdc` files.
   - GitHub code search for `SKILL.md` and `.mdc` (only when signed in: GitHub requires auth for code search).
3. **Pre-filter and fetch.** Pointers are scored on what is known before fetching (list text, path). The best 45 have their `SKILL.md` fetched from `raw.githubusercontent.com`: frontmatter plus the first 60 body lines.
4. **Rank** with the brief's rubric: relevance 0–10 judged from the skill's own name, description and body, never the repo name (weight 0.6). Maintenance from last push, archived status, and open issues on stale repos (0.2). Quality from stars on a log scale, well-formed frontmatter, and structured instructions (0.2). Anything below relevance 6 is dropped.
   - LLM mode: Haiku judges relevance and writes the why-line.
   - Heuristic mode: weighted word and phrase coverage, light stemming, and a small synonym table. Generic verbs ("write", "better", "turn") count less, and an exact phrase ("design system") counts more than its two words apart.
5. **Dedupe** by repo+path, by content hash (whitespace and case ignored), and by identical name+description. The most-starred, most recent non-fork copy is kept. At most 2 results come from any one repo, so a big collection can't fill the list.
6. **Already installed** (same content, or same name as anything in `skills list`) is left out and named on one line. The exception: a skill this tool installed whose upstream changed is shown as `[update available]`.

GitHub responses and fetched files are cached for 24h in `~/.skill-manager/cache/`. On a 403/429 rate limit the client waits once if the reset is under 8s. Otherwise it skips that source and reports it in a `note:` line.

## Config (`~/.skill-manager/config.json`, written with defaults on first run)

| Key | Default | Meaning |
|---|---|---|
| `sources` | 1 marketplace + 3 awesome lists | `{kind: "awesome-list" \| "marketplace", repo, path, ref?}` |
| `models.expand` / `models.rank` | `claude-haiku-5-5` | Query expansion and ranking (only when `ANTHROPIC_API_KEY` is set) |
| `models.security` | `claude-sonnet-5-5` | Security summary (Phase 3) |
| `cacheTtlHours` | 24 | Cache lifetime |
| `maxResults` | 8 | Hard cap on results |
| `minRelevance` | 6 | Relevance bar (0–10) |

Set `SKILL_MANAGER_HOME` to move the state dir.

## Tool paths (verified on Windows 11, 2026-12-10)

| Tool | Global | Project | Also listed (read-only) |
|---|---|---|---|
| Claude Code | `~/.claude/skills/<name>/SKILL.md` | `.claude/skills/<name>/SKILL.md` | Plugin skills: `<installPath>/skills/*/SKILL.md` for each entry in `~/.claude/plugins/installed_plugins.json`, plus `~/.claude/plugins/synced/<account>/<plugin>[~gN]/skills/` (only the highest `~gN` generation) |
| Codex | `$CODEX_HOME/skills/<name>` (default `~/.codex/skills`); also reads `~/.agents/skills` | `.agents/skills/<name>` | Bundled skills in `~/.codex/skills/.system` |
| Cursor | **None.** User Rules live in Cursor's settings, not in files | `.cursor/rules/*.mdc` | — |

How each was confirmed:
- **Claude Code**: read from the real filesystem.
  - `~/.claude/skills` holds 127 skills. Folders without a `SKILL.md` are skipped: `learned/`, `synced/`, and dot-folders like `.trash/`.
  - Plugin skills are taken from `installed_plugins.json`, so only the active plugin version is listed (for example vercel 0.56.0, not the stale 0.50.0 cache).
  - Nested `skills/<x>/upstream/SKILL.md` copies inside plugins are not skills Claude Code loads, so they are skipped.
- **Codex**: the skill-installer instructions bundled in `codex-cli 0.154.0` say it "installs into `$CODEX_HOME/skills/<skill-name>` (defaults to `~/.codex/skills`)" and that `.system` skills come preinstalled. The binary also references `.agents/skills`, and `~/.agents/skills` exists on this machine, so both are listed. New installs go to `$CODEX_HOME/skills`.
- **Cursor**: not installed on this machine. It is detected by `~/.cursor`, `%LOCALAPPDATA%\Programs\cursor`, or a project `.cursor/` folder. Global install is refused with a clear message instead of guessing a location.

## Notes and known limitations

- **Shared folders.** On this machine 110 entries in `~/.claude/skills` are symlinks into `~/.agents/skills`, so one folder serves both Claude Code and Codex. `list` reports this, and each skill records `linkTarget` in `--json`. Later phases use it so uninstall never trashes a shared target and "already installed" counts a skill once.
- **Plugin and system skills are read-only.** The plugin system or the tool owns them, and this tool will never modify them.
- **Disabled plugins.** Plugins disabled in Claude Code settings are still listed if they are in `installed_plugins.json`.

- **GitHub sign-in.** `find` uses the gh CLI's token (`gh auth token`, or `GH_TOKEN`/`GITHUB_TOKEN`) for direct REST calls, not a `gh` process per request: same auth, less overhead. Not signed in, it still works from curated lists and repo search, but GitHub allows no code search and only 60 API calls/hour. Run `gh auth login` for full results.
- **Heuristic ranking is lexical.** Without an API key, a skill that describes the task in different words can be missed, and a skill sharing two loose words can scrape past the bar. Example: `brand-identity` scored 6.1 for "website → design system". LLM mode (`ANTHROPIC_API_KEY`) and skill mode (Claude ranks `--no-llm` output) judge meaning instead.
- **LLM use in the CLI.** The brief scopes LLM calls to the UI. The CLI also uses them when `ANTHROPIC_API_KEY` is set, because that gives better ranking. `--no-llm` (what the Claude Code skill uses) never calls the API.
- **Freshness** is the repo's last push, not the last commit to the skill's own folder; finding that would cost one API call per candidate.

## Development

```sh
npm test            # vitest unit tests (synthetic home dir; never touches your real ~/.claude)
npm run typecheck
```

Layout: `src/core/` holds all logic with no UI code: `adapters/` (one file per tool), `scout.ts` (find pipeline), `sources.ts` (curated lists, code/repo search), `rank.ts` (rubric, dedupe), `text.ts` (tokenizing), `github.ts` (REST + raw client, rate limits), `llm.ts` (Haiku expansion/ranking), `state.ts` (config, cache, last-search, manifest). `src/cli/` is the `skills` command.

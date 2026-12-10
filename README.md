# skill-manager

Scout, inventory, and install AI agent skills across Claude Code, Codex, and Cursor.

Status: **Phase 1 (core + inventory)** done. Scout, install, the Claude Code skill and the widget come in later phases. See `BUILD_PROMPT.md`.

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

Skills with broken frontmatter are marked `[!]`, with the reason.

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

## Development

```sh
npm test            # vitest unit tests (synthetic home dir; never touches your real ~/.claude)
npm run typecheck
```

Layout: `src/core/` holds all logic with no UI code (`adapters/` has one file per tool). `src/cli/` is the `skills` command.

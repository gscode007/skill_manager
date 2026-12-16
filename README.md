# skill-manager

Scout, inventory, and install AI agent skills across Claude Code, Codex, and Cursor.

Status: all five phases built (inventory, scout, install/update/uninstall with security scan, Claude Code skill, widget). See `BUILD_PROMPT.md`.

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
| `skills find "<description>" --raw --json` | Raw candidates (up to 15, keyword scores and SKILL.md excerpts) for Claude to rank in-session |

| `skills rank <n...> [--why "…"]…` / `--none` | After `find --raw`: keep these raw candidates, in this order, as the numbered results `install <n>` uses |
| `skills setup` | Install or refresh the Claude Code skill (`~/.claude/skills/skill-manager/SKILL.md`) |
| `skills install <n\|name\|github-url\|path>` | Install a result from the last `find`, a GitHub folder URL, or a local skill folder / `.mdc` file. Bare `install` takes the only result |
| `skills install … --project` / `--tool <id>` | Install into the current project / for a specific tool |
| `skills install … --yes` | Go ahead with a halted install **you have reviewed** (see Approvals) |
| `skills install … --cancel` | Drop a halted install and delete its quarantined copy |
| `skills install … --on-collision keep\|replace\|rename` | What to do when a skill with that name exists |
| `skills update <name>` / `--all` / `--check` | Update skills this tool installed (re-scanned first); `--check` only reports |
| `skills uninstall <name> [--tool <id>] [--force]` | Move to `~/.skill-manager/trash/`. Only skills this tool installed, unless `--force` |
| `skills ui [--port 4422] [--project-dir <dir>] [--no-open] [--rebuild]` | Open the widget in its own window (see below) |
| `skills shortcut [--project-dir <dir>] [--remove]` | Add a one-click launcher for the widget: Start menu + desktop shortcut on Windows, `~/Applications/Skills.app` on macOS |

Exit codes: `0` done, `1` error, `2` halted for your go-ahead, `3` a choice is needed (name collision, ambiguous target or tool).

Skills with broken frontmatter are marked `[!]`, with the reason. `find` saves its numbered list to `~/.skill-manager/last-search.json` so a later `install 2` resolves.

## Optional AI step (DeepSeek)

Off until you set a key. With one, `find` uses DeepSeek to write search phrasings and to rank candidates by meaning, and `install`/`update` get a second-opinion security review. Every AI step falls back to the keyword or static path if the call fails.

**Setting the key.** Put it in the `DEEPSEEK_API_KEY` environment variable, never in `config.json` or a project file. On Windows: `setx DEEPSEEK_API_KEY "sk-..."`, then open a new terminal (restart VS Code for its terminals). To remove it: `reg delete HKCU\Environment /v DEEPSEEK_API_KEY /f`.

**What is sent, and where.** DeepSeek is operated from China. Its privacy policy says data is stored there and may be used to improve its models. So the tool only ever sends:

| Step | Sent to `api.deepseek.com` |
|---|---|
| `find` | Your search text, plus the name, description and first lines of up to 25 **public** GitHub skills |
| `install` / `update` from GitHub | That skill's **public** `SKILL.md` and the static scan's findings |

It never sends your installed skills, file paths, your GitHub token, anything else from your machine, or skills installed from a local path (those are never sent at all). `find` prints a `privacy:` line saying what it sent; install prints it next to the AI summary.

**Turning it off.** `--no-ai` on `find`, `install` or `update` skips it for one run. `"ai": {"enabled": false}` in `config.json` turns it off for good. Unsetting the key does the same.

**Trust.** The AI's answers are treated as untrusted. Its security review is shown next to the static summary, never instead of it, and its concerns can add a halt but can never clear one.

**Only security issues halt.** The review returns security concerns, each tagged with one category (`hidden-instructions`, `secrets`, `exfiltration`, `network`, `code-execution`, `settings`, `destructive`, `deception`, `obfuscation`), and separate notes for style, conventions or project fit. Only the categorised concerns halt an install; notes are printed under "Notes (not security issues; these don't halt)". The split is enforced in code, not just asked for: an item the AI labels with any other category becomes a note, and a concern with no category at all still halts (fail closed).

## How `find` works

1. **Query expansion.** With a DeepSeek key, the AI writes 3–5 phrasings. Otherwise it uses the description's content words and the phrases in it (e.g. "website design system", "design system"). In skill mode Claude passes `--queries`.
2. **Sources, in parallel.**
   - Curated lists from `config.json`, fetched as raw files (no API quota): the `anthropics/skills` marketplace manifest and the `travisvn`, `ComposioHQ` and `VoltAgent` awesome lists.
   - GitHub repo search, then each of the top 3 repos' file trees, to find their `SKILL.md` and `.cursor/rules/*.mdc` files.
   - GitHub code search for `SKILL.md` and `.mdc` (only when signed in: GitHub requires auth for code search).
3. **Pre-filter and fetch.** Pointers are scored on what is known before fetching (list text, path). The best 45 have their `SKILL.md` fetched from `raw.githubusercontent.com`: frontmatter plus the first 60 body lines.
4. **Rank** with the brief's rubric: relevance 0–10 judged from the skill's own name, description and body, never the repo name (weight 0.6). Maintenance from last push, archived status, and open issues on stale repos (0.2). Quality from stars on a log scale, well-formed frontmatter, and structured instructions (0.2). Anything below relevance 6 is dropped.
   - With a DeepSeek key, the AI judges relevance from each skill's text and writes the why-line. Otherwise relevance is weighted word and phrase coverage, light stemming, and a small synonym table. Generic verbs ("write", "better", "turn") count less, and an exact phrase ("design system") counts more than its two words apart.
5. **Dedupe** by repo+path, by content hash (whitespace and case ignored), and by identical name+description. The most-starred, most recent non-fork copy is kept. At most 2 results come from any one repo, so a big collection can't fill the list.
6. **Already installed** (same content, or same name as anything in `skills list`) is left out and named on one line. The exception: a skill this tool installed whose upstream changed is shown as `[update available]`.

GitHub responses and fetched files are cached for 24h in `~/.skill-manager/cache/`. On a 403/429 rate limit the client waits once if the reset is under 8s. Otherwise it skips that source and reports it in a `note:` line.

## Using it from Claude Code (Phase 4)

```sh
node bin/skills.js setup        # writes ~/.claude/skills/skill-manager/SKILL.md
```

Then, in any Claude Code session: "find me a skill that …", then "install 2". Also "show my skills", "any updates?", "uninstall X".

How it works:
- The skill (template: [skill/SKILL.md](skill/SKILL.md)) runs the CLI by absolute path (`node "<repo>/bin/skills.js" …`), so it works in bash and PowerShell without `npm link`. Re-run `setup` after moving the repo or editing the template. It won't overwrite a `skill-manager` skill it didn't write without `--force`.
- **Find**: Claude writes 3–5 search phrasings and runs `find … --queries "a;b;c" --raw --json`. Each phrasing is scored as its own query (a skill only has to fit one), and the first three drive repo search. The output is compact (up to 15 candidates, at most 3 per repo, excerpts trimmed to 700 characters, about 2–3k tokens) and labelled untrusted.
- **Rank**: Claude judges relevance from each skill's own text, applies the 0.6/0.2/0.2 rubric, keeps 8 or fewer at relevance 6 or above, and saves its order with `skills rank`. The ranking happens in the session; the tool itself never calls the Claude API.
- **Install**: "install 2" means Claude's #2. `install` refuses to resolve a number against an unranked raw list, so a skipped `rank` can't install the wrong thing.
- **Halts**: the skill tells Claude to show every flagged item and ask; it may add `--yes` only after you say yes for that skill. `--yes` still only approves the exact copy that was scanned (see Approvals).

**First use: run `/skill-manager` once.** On this machine Claude Code lists about 610 skills. Only about 50 get their description in the model's skill list: the first ~33 alphabetically, plus skills you've used. Any others appear as a bare name. A brand-new `skill-manager` (alphabetically around #100) showed as a bare name, so "find me a skill …" went to `find-skills` instead. After one invocation by name (`/skill-manager find me a skill for …`), new sessions listed its description and plain "find me a skill for …" routed to it. The description also says to prefer it over `find-skills`, `skill-scout` and `npx skills`.

**Permissions.** Each CLI call is a Bash command. To skip the prompts, allow `Bash(node "C:/code/projects/skill_manager/bin/skills.js":*)` in your Claude Code settings (or approve it once per session).

Verified 2026-12-10 in real headless sessions (`claude -p`, then `--resume` for the second turn):
- "find me a skill that helps me write good pull request descriptions" returned 6 ranked results with why-lines.
- "install 2" in the same session installed Claude's #2 (`write-pull_request`): clean scan, manifest entry, then removed again with `uninstall`.

## The widget (`skills ui`)

```sh
skills ui                 # or: npm run ui
```

Builds the app the first time (and whenever `ui/` or `src/core/` changed; about a minute), serves it on `http://127.0.0.1:4422`, and opens it with `msedge --app=…` in its own ~460px window. If Edge isn't found it tries Chrome (then Chromium and Brave on macOS), then your default browser. If the widget is already running, `skills ui` just opens another window. Ctrl+C in the terminal stops the server; closing the window doesn't.

**Launcher without a terminal.** `skills shortcut` adds one, pointed at the current folder as the project (or `--project-dir`). It builds the widget first, so the first click opens at once. Clicking it starts the server in the background if it isn't running, then opens the window. The server keeps running after the window closes.

- **Windows**: `Skills` in the Start menu and on the desktop (runs `bin/skills-widget.wsf` through `wscript`, so no console window). Right-click → Pin to taskbar. Log: `%TEMP%\skills-widget.log`.
- **macOS**: `~/Applications/Skills.app`, so it shows up in Spotlight and Launchpad. Drag it to the Dock to pin it. Its launcher is a shell script that runs `skills ui` with `nohup`. Log: `$TMPDIR/skills-widget.log`. The app records the path to `node`; if you upgrade or move Node, it says so when clicked; run `skills shortcut` again.

`skills shortcut --remove` deletes the launcher. It only ever replaces or deletes a `Skills.app` that it made.

### Menu bar app (macOS)

A standalone Electron app in `desktop/`. It sits in the menu bar; click the icon and the widget drops down under it, and clicking anywhere else hides it. It brings its own Node and window, so the Mac needs neither Node nor Chrome. Build it on a Mac:

```sh
npm install
npm run desktop:dist      # builds the widget, then dist/desktop/Skills-<version>-<arch>.dmg (and a .zip)
```

Open the `.dmg` and drag Skills to Applications. It isn't notarized: a copy you built yourself opens normally. A downloaded copy is blocked the first time: open it once, then click **Open Anyway** in System Settings → Privacy & Security.

**No Mac? GitHub builds it.** `.github/workflows/mac-app.yml` builds the Apple Silicon `.dmg` on GitHub's Mac runners. Push a tag (`git tag v0.1.0 && git push origin v0.1.0`) and it publishes a GitHub Release with the `.dmg` and install steps. The app's version comes from the tag. Or run **Mac app** from the Actions tab to get the `.dmg` as a build artifact without a release.

- **Right-click the icon** (or Ctrl-click) for: Open in Browser, the project folder (**Change Project Folder…**), Restart Server, Show Server Log, Open at Login, and Quit.
- **Same server as the CLI.** It runs `skills ui --no-open` on port 4422, through Electron's Node. A widget server already running from a terminal is reused, unless you picked a different project folder in the app. Quitting stops the server only if the app started it.
- **Project folder** defaults to your home folder and is saved in `~/Library/Application Support/Skills/settings.json`. Changing it restarts the server, which reads the folder when it starts.
- **Environment.** Apps opened from Finder don't get your terminal's `PATH` or exported variables, so at launch the app asks your login shell (`$SHELL -ilc`) for `PATH`, `GH_TOKEN`, `GITHUB_TOKEN`, `DEEPSEEK_API_KEY`, `CODEX_HOME` and `SKILL_MANAGER_HOME`. They are passed only to the local server, as `skills ui` in a terminal would see them. That's how `gh` sign-in and the DeepSeek review work from the app.
- **Log**: `~/Library/Logs/Skills/server.log`.
- **From source** (any OS, for development): `npm run desktop`, or `npm run desktop -- --show` to open the panel at once. The menu bar icon is drawn by `npm run desktop:icons`.

- **Find**: describe a skill; progress streams in while it searches; ranked cards show why each matches, stars, last update, the tools it fits, and an Install button. Skills you already have are listed separately with an "Installed" badge. Pick global or project install above the results.
- **Install** opens a panel that walks fetching → scanning → summary → installed. A flagged scan halts there and shows every flagged item with **Proceed anyway** (approves exactly that downloaded copy) or **Cancel** (deletes it). Name collisions offer keep / replace / install as `<name>-2`; when more than one tool can use the skill, it asks which (the CLI and Claude Code skill default to Claude Code instead).
- **Installed**: everything across tools, grouped like `skills list`, with a filter. Skills this tool installed show Update, Uninstall and a source link; for skills you manage by hand, Uninstall appears on hover and asks first (it moves them to trash, like `--force`). Plugin and system skills are read-only.
- **Updates**: checks every skill this tool installed against upstream when the widget opens; Update one, or Update all. Updates are re-scanned and halt the same way installs do.

It's a Next.js (App Router) + React + Tailwind app in `ui/`. Its API routes (`ui/app/api/*`) call `src/core` directly, the same code the CLI uses. It can be installed as an app (PWA) from the browser's menu.

**Local only.** The server listens on 127.0.0.1. Every API route also refuses a request whose `Host` isn't a loopback name (stops DNS rebinding), and every change needs the widget's `x-skills-ui` header plus, if the browser sends one, a same-origin `Origin` (stops other websites you have open from triggering installs). The widget installs GitHub skills only; local-path installs stay a CLI feature. The DeepSeek key is read on the server from the terminal that ran `skills ui` and never reaches the page.

For UI work: `npm run ui:dev` (hot reload on port 4423).

## How `install` works

1. **Resolve the target**: a number or name from `last-search.json`, a GitHub URL (`/tree/<ref>/<path>`, `/blob/<ref>/<path>/SKILL.md`, or a repo root), or a local path.
2. **Pick the tool**: one of the tools whose adapter accepts the format and that is installed on this machine. If several fit (Claude Code and Codex both take `SKILL.md`), it installs for Claude Code, the tool you're using; `--tool` overrides. Cursor rules need `--project` (Cursor has no file-based global location).
3. **Quarantine**: the ref is resolved to a commit SHA and **only the skill's folder** is downloaded at that SHA into `~/.skill-manager/quarantine/`. Nothing there is ever executed. Symlinks and submodules are skipped. Limits: 300 files, 2 MB per file, 10 MB in total. Paths that would escape the folder are refused.
4. **Security scan**: static rules over every file (table below) decide the verdict. The 3–5 line summary is built from what the scan found (scripts, dependencies, network and file access) and is always shown. Nothing in a skill's own text can clear a finding. With a DeepSeek key, GitHub skills also get an AI second opinion (see above).
   - **Clean** (plain instructions, or scripts with no risky calls): installs straight away.
   - **Flagged**: halts, lists each flagged item with file:line, the matching text and why it matters, and installs nothing. Dependencies are listed, never installed.
5. **Name collisions**: shows both skills and waits for `--on-collision`. `keep` does nothing. `replace` moves the existing one to trash (never a plugin's). `rename` installs as `<name>-2` and rewrites `name:` in its frontmatter so the two don't clash.
6. **Install and verify**: moves the folder from quarantine into place, then runs the adapter's `postInstallCheck` (file exists, frontmatter parses) and confirms it appears in `skills list`. If either fails, the new copy goes to trash. Then it records the skill in `manifest.json`: name, upstream name, tool, scope, path, source repo, path in repo, ref, commit SHA, folder tree SHA, content hash, per-file sha256, install time, scan verdict.

**Approvals.** A halt saves the quarantined copy and its digest in `pending.json`. `--yes` installs **that exact copy**, and only if its files still match the digest that was scanned and shown. `--yes` on a target that hasn't been halted (or whose copy changed) just downloads, scans and halts again, so it can't be used to skip review. Halts nobody came back to are dropped after 7 days; `--cancel` drops one now.

**Update** compares the folder's git tree SHA at the stored ref with the one recorded (one or two API calls; a repo that moved but didn't touch the skill counts as up to date). If it changed, it downloads the new version into quarantine, lists the changed, added and removed files, and re-scans with the same halt rule. It then swaps it in, keeping the old version in trash.

**Uninstall** moves the folder (or link, or `.mdc`) to `~/.skill-manager/trash/<timestamp>-<name>/`, logs it in `trash/trash.json`, and removes the manifest entry. Plugin and system skills are refused even with `--force`. A symlinked skill has the link moved, never the shared target.

### Scan rules

| Severity | Rule | What it catches |
|---|---|---|
| high | `pipe-to-shell`, `encoded-exec` | `curl … \| sh`, `iwr … \| iex`, `bash <(curl …)`, `base64 -d \| sh`, `powershell -enc`, `eval(atob(…))` in any file |
| high | `prompt-injection`, `hidden-text` | "ignore previous instructions", "don't tell the user"; bidi-override and Unicode tag characters |
| high | `binary-executable`, `install-hook` | `.exe/.dll/.so/.jar/.wasm`, ELF/MZ headers; `package.json` pre/postinstall scripts |
| medium | scripts: `network`, `runs-programs`, `secrets-access`, `deletes-files`, `privilege`, `persistence`, `settings-change` | What each script does. A script with none of these is listed as benign |
| medium | SKILL.md/docs: `settings-change`, `safety-bypass`, `secrets-request`, `acts-unasked`, `installs-packages`, `hidden-instructions` | Instructions to edit settings/permissions/hooks/CLAUDE.md/other skills/shell profiles, skip permission checks, read or send secrets, act without asking, install packages; HTML comments with instructions |
| medium | `dependencies`, `config-or-hooks`, `obfuscation`, `binary-file` | `package.json`/`requirements.txt`/etc. (listed); shipped settings/hooks/MCP config; base64 blobs, escaped-byte runs, minified code; unknown binaries |
| info | `network` in docs, `skipped` | Plain mentions of curl/wget; symlinks/submodules not copied |

Measured on this machine's 127 installed Claude Code skills: **9 would halt** (7%). Typical reasons: `pip install` instructions, scripts that call the network or read env vars, a minified bundled JS file. Plain-instruction skills pass.

## Config (`~/.skill-manager/config.json`, written with defaults on first run)

| Key | Default | Meaning |
|---|---|---|
| `sources` | 1 marketplace + 3 awesome lists | `{kind: "awesome-list" \| "marketplace", repo, path, ref?}` |
| `cacheTtlHours` | 24 | Cache lifetime |
| `maxResults` | 8 | Hard cap on results |
| `minRelevance` | 6 | Relevance bar (0–10) |
| `ai.enabled` | `true` | Use DeepSeek when `DEEPSEEK_API_KEY` is set |
| `ai.baseUrl` / `ai.model` | `https://api.deepseek.com` / `deepseek-flash` | Any OpenAI-compatible endpoint and model |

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
- **No Claude API; DeepSeek optional.** The tool never calls the Claude API (dropped at your request). With `DEEPSEEK_API_KEY` set it uses DeepSeek instead (see "Optional AI step"); without it, ranking is keyword-based. The Claude Code skill always ranks `--raw` output inside your session and never uses DeepSeek.
- **DeepSeek reachability.** Some networks block `api.deepseek.com` (the connection is reset, `ECONNRESET`) while DeepSeek's website still loads; `find` then falls back to keyword ranking and says why. A VPN or another network gets around it. The default model is `deepseek-flash` (`deepseek-chat` is still accepted as an alias but no longer listed).
- **The widget's `next build` warns** that `path.resolve` in `src/core` makes Next trace the whole project. That only matters for deploying to a server; the widget runs locally, so it's ignored.
- **Keyword ranking is lexical.** A skill that describes the task in different words can be missed, and a skill sharing two loose words can scrape past the bar. Example: `brand-identity` scored 6.1 for "website → design system". Skill mode (Claude ranks `--raw` output) judges meaning instead.
- **The scan is pattern-based.** It can't prove a script safe, only show what it calls. Skills *about* security trip it: `skill-vetter` describes `curl | bash` and is flagged for it. A halt is a prompt to read, not a verdict.
- **Quarantine and trash are never emptied automatically**, except halted copies after 7 days. Clear `~/.skill-manager/trash/` by hand when you're sure.
- **Skill-list budget.** See "First use" above. With hundreds of skills installed, a new skill gets only a name in Claude Code's list until it has been used. If `skill-manager` ever stops being picked for plain requests, invoke it once by name.
- **Freshness** is the repo's last push, not the last commit to the skill's own folder; finding that would cost one API call per candidate.

## Development

```sh
npm test            # vitest unit tests (synthetic home dir; never touches your real ~/.claude)
npm run typecheck   # CLI/core, then the widget (ui/tsconfig.json)
npm run ui:dev      # widget with hot reload on 127.0.0.1:4423
```

Layout: `src/core/` holds all logic with no UI code: `adapters/` (one file per tool), `scout.ts` (find pipeline), `sources.ts` (curated lists, code/repo search), `rank.ts` (rubric, dedupe), `text.ts` (tokenizing), `ai.ts` (optional DeepSeek calls), `github.ts` (REST + raw client, rate limits), `state.ts` (config, cache, last-search, manifest, pending approvals), `download.ts` (pinned quarantine download), `scan.ts` (static security rules), `install.ts` (install/update/uninstall, approvals, trash), `setup.ts` (writes the Claude Code skill from `skill/SKILL.md`). Test fixtures, including a `curl | sh` skill, are in `test/fixtures/`. `src/cli/` is the `skills` command (`ui.ts` builds, serves and opens the widget). `ui/` is the Next.js widget: `app/api/` (routes over `src/core`), `lib/server.ts` (local-only guard, NDJSON progress streams), `components/` (tabs, install/update panels, scan view).

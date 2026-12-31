# Gemini Bundles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Bundles section (UI tab plus `skills bundles` CLI) showing role-based skill bundles that Gemini scouts from the public web, verified against GitHub and refreshed daily or weekly.

**Architecture:**
- `src/core/gemini.ts` is a plain-`fetch` Gemini client, used for grounded search and JSON grouping.
- `src/core/bundleStore.ts` owns the on-disk bundle file, the starter seed, staleness, the lock and the failure backoff.
- `src/core/bundles.ts` runs the scout pipeline (search → verify → group), the installed marking and the bundle install.
- The CLI and the Next.js routes are thin layers over those three files.
- The UI tab reuses `InstallPanel` and `PreviewSheet`.

**Tech Stack:** TypeScript (ESM, run with `tsx`), vitest, commander, Next.js 16 route handlers, React 19, Tailwind 4.

**Spec:** `docs/superpowers/specs/2026-12-16-gemini-bundles-design.md`

## Global Constraints

- No Claude/Anthropic API anywhere. No Gemini SDK: use plain `fetch` only.
- The key comes only from the `GEMINI_API_KEY` env var. Never write it to config, logs, errors or output.
- Gemini runs only when `GEMINI_API_KEY` is set **and** `config.gemini.enabled === true`. `enabled` defaults to `false`.
- Gemini may receive fixed theme/search text and public skill text (name, URL, public description). Never installed-skill names, paths, local files or tokens.
- Every refresh reports: `privacy: sent search queries and public skill descriptions to generativelanguage.googleapis.com`.
- Interval is `"daily"` = 24h or `"weekly"` = 7d, default `"weekly"`. Auto-retry backoff after a failure is 6h. A lock older than 30 min is stale.
- Bundles have 3–10 skills each, at most 15 bundles. At most 8 Gemini calls per refresh.
- The CLI never auto-refreshes. Only the UI does, on open.
- Bundle install never approves a flagged skill. Each skill goes through the normal `install()` path with `yes: false`.
- Commit messages follow the repo's `commit-message` skill: `type(context): summary` plus a bullet list, and no AI attribution.
- After code changes, run `graphify update .`.

## Review Focus

1. **Gemini returns prose, a fenced block, a cut-off answer, or no candidates (safety block).** That pass is skipped with a warning and the other passes continue. The refresh fails only if verification leaves fewer than 9 skills. Tests in Task 3.
2. **GitHub rate limit in the middle of verification.** Partial results are fine, but under 9 verified skills aborts the refresh, keeps the old file, and records a failure with backoff. Test in Task 3.
3. **Two refreshes at once** (two UI windows, or UI plus CLI). The second gets "a refresh is already running" and never writes. Test in Task 2.
4. **`bundles.json` is corrupt, from an unknown version, or half-written.** It's treated as missing: the app falls back to the seed and doesn't crash. Test in Task 2.
5. **A skill was deleted from GitHub after scouting.** Its install fails with a message, the other skills still install, and the exit code is 2. Test in Task 4.

---

### Task 1: Gemini config and client

**Files:**
- Create: `src/core/gemini.ts`
- Modify: `src/core/state.ts` (Config gets `gemini`, `loadConfig` merges it, plus `setGeminiEnabled`)
- Modify: `desktop/shellEnv.mjs:8` (add `"GEMINI_API_KEY"` to `KEYS`)
- Test: `test/gemini.test.ts`

**Interfaces:**
- Produces:
  - `GEMINI_KEY_ENV = "GEMINI_API_KEY"`, `GEMINI_HOST = "generativelanguage.googleapis.com"`
  - `interface GeminiSettings { enabled: boolean; model: string; interval: "daily" | "weekly"; baseUrl: string }`
  - `DEFAULT_GEMINI = { enabled: false, model: "gemini-flash-latest", interval: "weekly", baseUrl: "https://generativelanguage.googleapis.com" }`. Task 8 confirms the model name.
  - `Config.gemini: GeminiSettings`
  - `geminiAvailable(cfg: Config): boolean`, `geminiHasKey(): boolean`
  - `interface GeminiAnswer { text: string; groundingUrls: string[]; searchSuggestion?: string }`, where `searchSuggestion` is `searchEntryPoint.renderedContent`
  - `generate(cfg: Config, o: { system: string; prompt: string; grounded: boolean; maxTokens?: number }): Promise<GeminiAnswer>`
  - `parseLooseJson(text: string): unknown`: strips code fences, parses the outermost `{…}`, and throws `"Gemini returned no JSON"` otherwise
  - `setGeminiEnabled(env: Env, enabled: boolean): Promise<void>` in state.ts: reads `config.json`, sets `gemini.enabled`, writes it back with `writeJson`

- [ ] **Step 1: Write failing tests** in `test/gemini.test.ts`. Stub `fetch` the way `test/ai.test.ts` does (`stubAi`), recording url, headers and body.
  - `geminiAvailable is false with a key but enabled=false, and true with both`
  - `sends the key only in x-goog-api-key`: the header equals the key; the URL and body don't contain the key; the URL is `${baseUrl}/v1beta/models/${model}:generateContent`
  - `grounded call adds the google_search tool and no responseMimeType`: `JSON.parse(body).tools` deep-equals `[{ google_search: {} }]`
  - `ungrounded call sets responseMimeType application/json and no tools`
  - `returns grounding urls and search suggestion`: the stub returns `candidates[0].groundingMetadata = { groundingChunks: [{ web: { uri: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc" } }], searchEntryPoint: { renderedContent: "<div>s</div>" } }`. Expect `groundingUrls` to equal that uri and `searchSuggestion` to equal `"<div>s</div>"`.
  - `throws a short error on HTTP 429 without echoing the key`: the message matches `/Gemini API 429/` and doesn't contain the key
  - `throws "Gemini returned no answer" when candidates is empty or finishReason is SAFETY`
  - `parseLooseJson handles fenced json, leading prose, and throws on none`
- [ ] **Step 2: Run** `npx vitest run test/gemini.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `gemini.ts` and the `state.ts` changes.
  - The request body is `{ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], tools?, generationConfig: { temperature: 0, maxOutputTokens, responseMimeType? } }`.
  - The answer text is all `candidates[0].content.parts[].text`, joined.
  - Copy the network-error and status-error handling from `ai.ts` `jsonCall`, labelled `Gemini API`. Use a 90s timeout.
  - Merge `gemini: { ...DEFAULT_GEMINI, ...(user.gemini ?? {}) }` in `loadConfig`.
  - Add `"GEMINI_API_KEY"` to `KEYS` in `desktop/shellEnv.mjs`.
- [ ] **Step 4: Run** `npx vitest run test/gemini.test.ts && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit**, e.g. `feat(gemini): add opt-in Gemini client with search grounding`.

### Task 2: Bundle store, seed, staleness, lock, backoff

**Files:**
- Create: `src/core/bundleStore.ts`
- Create: `src/data/bundles.seed.json`. A placeholder for now: `{ "version": 1, "generatedAt": "1970-01-01T00:00:00.000Z", "model": "none", "seed": true, "bundles": [], "skills": {}, "searchSuggestions": [] }`. Task 8 replaces it.
- Test: `test/bundleStore.test.ts`

**Interfaces:**
- Produces:
  ```ts
  interface BundleSkill { url: string; name: string; repo: string; pathInRepo: string; ref: string; format: SkillFormat; description: string; contentHash: string; stars?: number; sources: string[] }
  interface Bundle { id: string; name: string; description: string; skills: string[] /* BundleSkill urls */; sourceCount: number; sources: string[] }
  interface BundlesFile { version: 1; generatedAt: string; model: string; seed?: boolean; bundles: Bundle[]; skills: Record<string, BundleSkill>; searchSuggestions: string[] }
  interface RefreshState { lastFailureAt?: string; lastFailure?: string }
  ```
  - `bundlesFile(env)` = `<stateDir>/bundles.json`, `refreshStateFile(env)` = `<stateDir>/bundles-refresh.json`, `lockFile(env)` = `<stateDir>/bundles.lock`
  - `loadBundles(env: Env): Promise<BundlesFile>` returns the saved file if it's valid (`version === 1` and `Array.isArray(bundles)`), otherwise the seed
  - `saveBundles(env, f: BundlesFile): Promise<void>` writes atomically with `writeJson`
  - `isStale(f: BundlesFile, interval: "daily" | "weekly", now = Date.now()): boolean`: a seed is always stale
  - `loadRefreshState(env)`, `recordFailure(env, message: string, now = Date.now())`, `clearFailure(env)`
  - `inBackoff(s: RefreshState, now = Date.now()): boolean`: true when the last failure was less than 6h ago
  - `acquireLock(env, now = Date.now()): Promise<boolean>`: create with the `wx` flag, contents `{ pid, at }`; take over a lock older than 30 min; return false if a fresh lock is held
  - `releaseLock(env): Promise<void>`, `isLocked(env, now = Date.now()): Promise<boolean>`
  - `shouldAutoRefresh(env: Env, cfg: Config, now = Date.now()): Promise<boolean>` = `geminiAvailable(cfg) && isStale(...) && !inBackoff(...) && !(await isLocked(...))`

- [ ] **Step 1: Write failing tests** (temp `SKILL_MANAGER_HOME` as in `ai.test.ts`):
  - `loadBundles returns the seed when no file exists`: `seed === true`
  - `loadBundles falls back to the seed on corrupt JSON and on version 2`: write `"{not json"`, then `{version:2}`; expect `seed === true` both times
  - `isStale: weekly file 6d old is fresh, 8d old is stale; daily 25h old is stale; seed always stale`
  - `inBackoff true at 5h59m, false at 6h01m`
  - `second acquireLock returns false while the first is held; true after releaseLock; true when the lock is 31 min old`
  - `shouldAutoRefresh false when gemini disabled, when locked, when in backoff; true when enabled, keyed, stale, unlocked`
- [ ] **Step 2: Run** `npx vitest run test/bundleStore.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `bundleStore.ts`. Read the seed with `readJson` using a path resolved from `import.meta.url` (`../data/bundles.seed.json`), so it works from `src` under both `tsx` and Next.
- [ ] **Step 4: Run** the tests and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit**, e.g. `feat(bundles): add bundle store with staleness, lock and backoff`.

### Task 3: Scout pipeline (search → verify → group)

**Files:**
- Create: `src/core/bundles.ts`
- Test: `test/bundles.test.ts`

**Interfaces:**
- Consumes:
  - `generate`, `parseLooseJson`, `geminiAvailable`, `GEMINI_HOST` (Task 1)
  - `BundlesFile`, `BundleSkill`, `Bundle`, `saveBundles`, `acquireLock`, `releaseLock`, `recordFailure`, `clearFailure` (Task 2)
  - From existing code: `GitHub` (`raw`, `tree`, `repoMeta`), `pMap`, `repoPointers`, `skillFilePath`, `toCandidate`, `parseGitHubUrl` (install.ts), `Web`, `skillsShSearch`, `createAdapters`, `Cache`
- Produces:
  - `interface Mention { name: string; url?: string; role: string; sourceUrl?: string }`
  - `THEMES: string[]`, the fixed search themes. One general theme ("skill packs and agent setups people share for Claude Code, Codex and Cursor") plus marketing & growth, coding quality & performance, frontend & design, security, data & research, writing & docs. The builder may merge them to stay at 7 or fewer grounded calls, since grouping is the 8th call.
  - `searchPass(cfg, theme: string): Promise<{ mentions: Mention[]; groundingUrls: string[]; searchSuggestion?: string }>`
  - `resolveRedirect(url: string): Promise<string | undefined>`: for a `vertexaisearch.cloud.google.com` URL, `fetch(url, { method: "HEAD", redirect: "manual" })` and return the `location` header; other URLs come back unchanged; failures return `undefined`
  - `verifyMentions(mentions: Mention[], deps: { gh: GitHub; web?: Web; adapters }): Promise<Record<string, BundleSkill>>`
    - A GitHub skill-folder URL means fetching that SKILL.md.
    - A repo-root URL means `repoPointers` and picking the pointer whose folder name matches `name` (case-insensitive, non-alphanumerics stripped), or the only one if there's just one.
    - With no URL, use `skillsShSearch(web, name)` and take a hit whose `skillId` or `name` matches, then find its folder in `gh.tree(repo)` (the path ending `/<skillId>/SKILL.md`).
    - Build each skill with `toCandidate` and merge `sources` across duplicate URLs.
    - Cap at 120 mentions; `pMap` concurrency 8.
  - `groupBundles(cfg, skills: Record<string, BundleSkill>, roles: Map<string, string[]>): Promise<Bundle[]>`
    - Sends `[{ url, name, description (≤200 chars), mentions: sources.length, roles }]` and asks for `{ bundles: [{ id, name, description, skills: [url] }] }`.
    - **Then code enforces:** drop unknown URLs, de-duplicate skills inside a bundle, drop bundles with fewer than 3 skills, truncate to 10 skills, slugify and de-duplicate ids, compute `sources` as the union of the skills' sources and `sourceCount = sources.length`, sort by `sourceCount` descending, and keep at most 15.
  - `refreshBundles(env: Env, o?: { config?: Config; github?: GitHub; web?: Web; onProgress?: (m: string) => void }): Promise<{ file: BundlesFile; privacy: string; warnings: string[] }>`
    - Takes the lock (and throws `"a refresh is already running"` if it can't).
    - Runs the passes. A failed pass adds a warning and the next pass runs.
    - Resolves the redirect source URLs and verifies the mentions.
    - **Fewer than 9 verified skills throws `"too few skills verified (N)"`.**
    - Groups, saves, clears the failure state, and returns the privacy line from Global Constraints.
    - On any throw it records the failure, leaves `bundles.json` untouched, and releases the lock in `finally`.

- [ ] **Step 1: Write failing tests.** Use a fake `GitHub` built like `test/ai.test.ts`'s fixture GitHub, serving a handful of skills, and a stubbed `fetch` for Gemini and HEAD redirects.
  - `groupBundles drops unknown urls, bundles under 3 skills, caps at 10 skills and 15 bundles, computes sourceCount from verification not the model`: the model claims extra URLs and a bogus `sourceCount: 99`
  - `verifyMentions resolves a folder URL, a repo-root URL by name, and a bare name via skills.sh; drops a 404 skill`
  - `resolveRedirect returns the Location header and leaves non-Google URLs alone`
  - `refreshBundles skips a pass that returns prose or SAFETY and still succeeds`
  - `refreshBundles with fewer than 9 verified skills throws, keeps the previous bundles.json byte-identical, and records a failure`
  - `refreshBundles throws "a refresh is already running" when the lock is held`
  - `no local data reaches Gemini`: set up an installed skill named `secret-local-skill` under the temp home and a temp path. Assert that every recorded Gemini request body contains neither `secret-local-skill` nor the temp home path, and that no request body contains the key.
  - `makes at most 8 Gemini calls`: count the stub calls to `generateContent`
- [ ] **Step 2: Run** `npx vitest run test/bundles.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `bundles.ts`.** Prompts ask for JSON only and name the exact shape. The search prompt asks for real skill names plus GitHub URLs where the page gives them. Progress messages follow the style of `trending.ts`.
- [ ] **Step 4: Run** the tests and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit**, e.g. `feat(bundles): scout role bundles with Gemini search and GitHub verification`.

### Task 4: Installed marking, bundle install, CLI

**Files:**
- Modify: `src/core/scout.ts:501` (make `markInstalled` generic)
- Modify: `src/core/bundles.ts` (add the view and install functions)
- Modify: `src/cli/index.ts` (the `bundles` command group)
- Test: `test/bundles.test.ts` (extend it)

**Interfaces:**
- Consumes: `loadBundles`, `isStale` (Task 2); `install` (install.ts); `getInventory`; `loadManifest`
- Produces:
  - `markInstalled<T extends Pick<ScoredCandidate, "name" | "contentHash" | "repo" | "pathInRepo">>(cands: T[], installed, manifest): Promise<(T & Pick<ScoredCandidate, "installed" | "upgrade">)[]>`. Existing callers compile unchanged.
  - `interface BundleSkillView extends BundleSkill { installed?: { as: string; tool: ToolId; sameContent: boolean } }`
  - `interface BundleView extends Omit<Bundle, "skills"> { skills: BundleSkillView[]; missing: number }`
  - `interface BundlesView { generatedAt: string; seed: boolean; stale: boolean; enabled: boolean; hasKey: boolean; refreshing: boolean; autoRefresh: boolean; lastFailure?: string; searchSuggestions: string[]; bundles: BundleView[] }`
  - `bundlesView(env: Env, cfg?: Config): Promise<BundlesView>`: installed marks are computed locally
  - `type BundleInstallResult = { url: string; name: string; outcome: InstallOutcome | { status: "skipped"; message: string } }`
  - `installBundle(env: Env, id: string, o: { urls?: string[]; tool?: ToolId; scope?: Scope; preferTool?: ToolId | null; onProgress?: (m: string) => void }): Promise<{ bundle: BundleView; results: BundleInstallResult[] }>`
    - It installs the given `urls`, or every missing skill when none are given, one at a time, through `install(env, { target: url, yes: false, ... })`.
    - A throw becomes `{ status: "skipped", message }`.
    - An unknown `id` throws `` `no bundle "${id}"` ``.
- CLI (`skills bundles`):
  - `skills bundles [--json]` lists each bundle: id, name, `N skills · M installed`, plus a header line `updated <ago>` with `(stale)` and/or `(starter set)` as needed. It never refreshes.
  - `skills bundles refresh [--json]` runs `refreshBundles` with progress on stderr like `progressTo`. If `!geminiAvailable(cfg)` it exits 1 with a message naming whichever of `GEMINI_API_KEY` / `skills bundles enable` is missing. It prints the privacy line.
  - `skills bundles enable` / `skills bundles disable` call `setGeminiEnabled`. `enable` prints the privacy line and whether the key is set in this terminal.
  - `skills bundles install <id> [--yes] [--tool <id>] [--project] [--json]`
    - Without `--yes` it prints the missing skills (name, URL, description) plus `Run again with --yes to install these. Each is scanned; flagged ones stop for your approval.` and exits 0.
    - With `--yes` it calls `installBundle`, prints one line per result, and for each `halted` result prints `` `skills install <url> --yes` ``.
    - Exit code: 0 only if every result is `installed`, otherwise 2.

- [ ] **Step 1: Write failing tests:**
  - `bundlesView marks a skill installed by same name, and by same content under a different name`
  - `installBundle never passes yes:true`: spy on `install` via a module mock and assert every call has `yes: false`
  - `installBundle continues after a skill that 404s and reports it as not installed`
  - `installBundle installs only missing skills when no urls are given`
  - `installBundle throws for an unknown id`
  - Existing `scout.test.ts` markInstalled tests still pass
- [ ] **Step 2: Run** `npx vitest run test/bundles.test.ts test/scout.test.ts`. Expected: new tests FAIL.
- [ ] **Step 3: Implement** the generic `markInstalled`, `bundlesView`, `installBundle`, and the CLI command group (follow the existing `install` command's option style and `exitFor`).
- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: PASS. Then run `npx tsx src/cli/index.ts bundles`, which should print the "starter set" header with zero bundles (placeholder seed), exit 0.
- [ ] **Step 5: Commit**, e.g. `feat(cli): add skills bundles list, refresh, enable and install`.

### Task 5: API routes

**Files:**
- Create: `ui/app/api/bundles/route.ts` (GET)
- Create: `ui/app/api/bundles/refresh/route.ts` (POST)
- Create: `ui/app/api/bundles/enable/route.ts` (POST, body `{ enabled: boolean }`)
- Modify: `ui/lib/client.ts` (re-export the `BundlesView`, `BundleView`, `BundleSkillView` types)
- Test: `test/ui.test.ts` (extend it, following how it tests existing routes)

**Interfaces:**
- GET `/api/bundles` → `guard(req, false)` → `Response.json(await bundlesView(uiEnv()))`
- POST `/api/bundles/refresh` → `guard(req, true)` → `ndjson((progress) => refreshBundles(env, { onProgress: progress }))`. If Gemini isn't available it answers 400 with `{ error }`.
- POST `/api/bundles/enable` → `guard(req, true)` → `setGeminiEnabled(env, !!body.enabled)` → returns the fresh `bundlesView`

- [ ] **Step 1: Write failing tests:**
  - `GET /api/bundles returns the seed view with enabled:false`
  - `POST /api/bundles/refresh without the CSRF header is rejected`
  - `POST /api/bundles/refresh with gemini disabled returns 400`
  - `POST /api/bundles/enable flips enabled in config.json`
- [ ] **Step 2: Run** `npx vitest run test/ui.test.ts`. Expected: new tests FAIL.
- [ ] **Step 3: Implement** the routes (`export const dynamic = "force-dynamic"`, like the existing ones).
- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit**, e.g. `feat(ui): add bundles API routes`.

### Task 6: Bundles tab

**Files:**
- Create: `ui/components/BundlesTab.tsx`
- Modify: `ui/components/Widget.tsx` (the `Tab` union gets `"bundles"`, plus a sidebar `SideItem`, a narrow-layout `TabButton` and a panel `<div hidden=…>`)

**Interfaces:**
- Consumes: `/api/bundles`, `/api/bundles/refresh`, `/api/bundles/enable`; `getJson`, `postJson`, `postStream`, `ago` from `ui/lib/client.ts`; `InstallPanel({ target, name, project, onClose, onInstalled })`; `PreviewSheet`; `Sheet`
- Produces: `BundlesTab({ onChanged }: { onChanged: () => void })`

Behaviour (copy is fixed where quoted):
- On mount, `GET /api/bundles`. If `autoRefresh`, start `postStream("/api/bundles/refresh")` in the background, keep showing the current bundles, and show `updated <ago> · refreshing…` with the latest progress message. When it finishes, re-GET.
- Header: `updated <ago>`, or `starter bundles · <date>` when `seed`, plus a **Refresh** button. It's disabled while refreshing; when `!enabled || !hasKey` it's replaced by the note below. After a refresh, the privacy line appears under the header.
- When `!enabled`, show a note: `Scouting is off. Turning it on sends search queries and public skill text to Google (Gemini) <interval> when you open the app.` plus a **Turn on scouting** button that POSTs to `/api/bundles/enable`. With `enabled && !hasKey`: `Set GEMINI_API_KEY and restart the app to scout fresh bundles.`
- When `lastFailure` is set: a small non-blocking line `Last refresh failed: <message>`.
- Each card shows the name, `N skills · M installed`, the description, skill-name chips (✓ for installed), `Seen in: N sources`, and **Install N missing** (hidden when nothing is missing). The layout follows the spec sketch.
- Clicking a card opens a `Sheet` with:
  - a checkbox list, with missing skills ticked and installed ones disabled with ✓;
  - a Preview button per skill (opens `PreviewSheet` for its URL);
  - the source links (`target="_blank" rel="noreferrer"`);
  - the Google search suggestions, rendered in a sandboxed `<iframe sandbox="" srcDoc={…}>` sized to its content, never with `dangerouslySetInnerHTML`.
- **Install** runs a queue: it renders `InstallPanel` for the current URL, and on `onInstalled` or `onClose` moves to the next one, showing `k of n`. At the end it shows a summary (installed / skipped) and calls `onChanged()`.

- [ ] **Step 1: Implement** `BundlesTab.tsx` and the `Widget.tsx` changes, following the existing tabs' structure and Tailwind tokens (`text-fg-3`, `List`, `Button` from `ui.tsx`).
- [ ] **Step 2: Run** `npm run typecheck && npm test`. Expected: PASS.
- [ ] **Step 3: Verify in the real app** with the `run` skill. Start `npm run ui:dev`, open the Bundles tab in both the wide and the narrow layout, and confirm:
  - the scouting-off note shows;
  - **Turn on scouting** flips it;
  - the tab doesn't spin when there's no key.
- [ ] **Step 4: Commit**, e.g. `feat(ui): add Bundles tab with per-skill queued install`.

### Task 7: Docs and the Claude Code skill

**Files:**
- Modify: `skill/SKILL.md`. Add a rule: on "install the X bundle", run `skills bundles install <id>` (without `--yes`), show the user the list, and run with `--yes` only after they say go. Flagged skills are then approved one by one with `skills install <url> --yes`, as today.
- Modify: `README.md`. Add a Bundles section covering what Gemini receives, `GEMINI_API_KEY`, `skills bundles enable`, the interval config, and the CLI commands.

- [ ] **Step 1: Edit both files.**
- [ ] **Step 2: Run** `npm test`. Expected: PASS (in case `skillmode.test.ts` asserts on SKILL.md).
- [ ] **Step 3: Commit**, e.g. `docs(bundles): document bundles and the bundle install rule`.

### Task 8: Real starter scout and seed (needs the user's key)

**Files:**
- Modify: `src/data/bundles.seed.json`

The key is saved in the Windows **User** environment, but this session's process can't see it. Load it only inside the command and never print it.

- [ ] **Step 1: Confirm the model.** In PowerShell, run:
  ```powershell
  $env:GEMINI_API_KEY = [Environment]::GetEnvironmentVariable("GEMINI_API_KEY","User"); $r = Invoke-RestMethod -Headers @{ "x-goog-api-key" = $env:GEMINI_API_KEY } "https://generativelanguage.googleapis.com/v1beta/models"; $r.models.name | Select-String flash
  ```
  If `gemini-flash-latest` isn't listed, change `DEFAULT_GEMINI.model` to the newest listed Flash model that supports grounding, and rerun Task 1's tests.
- [ ] **Step 2: Run the scout** against a throwaway state dir so the user's real `~/.skill-manager` is untouched:
  ```powershell
  $env:GEMINI_API_KEY = [Environment]::GetEnvironmentVariable("GEMINI_API_KEY","User"); $env:SKILL_MANAGER_HOME = "<scratchpad>\seed-home"; npx tsx src/cli/index.ts bundles enable; npx tsx src/cli/index.ts bundles refresh
  ```
  Expected: the privacy line, 8–15 bundles, exit 0.
- [ ] **Step 3: Review by hand.** Read `<scratchpad>\seed-home\bundles.json`:
  - every bundle's skills fit its role;
  - no duplicates across nearly identical bundles;
  - source links are real pages, not `vertexaisearch` redirects.

  Remove clearly wrong skills or bundles, still respecting the 3–10 rule.
- [ ] **Step 4: Copy it** to `src/data/bundles.seed.json` with `"seed": true` added. Run `npm test` and `npx tsx src/cli/index.ts bundles`. Expected: the starter set is listed.
- [ ] **Step 5: Commit**, e.g. `feat(bundles): ship reviewed starter bundles`. Then run `graphify update .`.

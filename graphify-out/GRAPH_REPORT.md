# Graph Report - skill_manager  (2026-12-17)

## Corpus Check
- 92 files · ~60,672 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .example 1, .ico 1)

## Summary
- 829 nodes · 2339 edges · 42 communities (32 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 51 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `364614d2`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- skill_manager
- install.ts
- package.json
- scan.ts
- skill-manager
- clean-skill/SKILL.md
- types.ts
- compilerOptions
- Build: Skill Manager — scout, inventory, and one-word install for AI agent skills
- AGENTS.md
- ghLogin.ts
- setup.sh
- curl-pipe-skill/SKILL.md
- install
- state.ts
- FindTab.tsx
- compilerOptions
- cli/index.ts
- dependencies
- tray-icons.mjs
- Bundles: role-based skill sets scouted from the web by Gemini
- ScoredCandidate
- scripts
- main.mjs
- ThemeToggle.tsx
- build
- download.ts
- ai.ts
- layout.tsx
- scout.ts
- github.ts
- guard
- scout.test.ts
- devDependencies
- Web
- trending.ts
- sources.ts

## God Nodes (most connected - your core abstractions)
1. `find()` - 59 edges
2. `install()` - 34 edges
3. `trending()` - 34 edges
4. `GitHub` - 29 edges
5. `guard()` - 29 edges
6. `Env` - 26 edges
7. `uiEnv()` - 22 edges
8. `InstalledSkill` - 21 edges
9. `updateOne()` - 21 edges
10. `ToolId` - 20 edges

## Surprising Connections (you probably didn't know these)
- `1. Gemini client: `src/core/gemini.ts`` --references--> `loadConfig()`  [INFERRED]
  docs/superpowers/specs/2026-12-16-gemini-bundles-design.md → src/core/state.ts
- `2. Scout pipeline: `src/core/bundles.ts`` --references--> `stateDir()`  [INFERRED]
  docs/superpowers/specs/2026-12-16-gemini-bundles-design.md → src/core/paths.ts
- `3. When refreshes run` --references--> `stateDir()`  [INFERRED]
  docs/superpowers/specs/2026-12-16-gemini-bundles-design.md → src/core/paths.ts
- `Left to the builder` --references--> `InstallPanel()`  [INFERRED]
  docs/superpowers/specs/2026-12-16-gemini-bundles-design.md → ui/components/InstallPanel.tsx
- `How `find` works` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts

## Import Cycles
- None detected.

## Communities (42 total, 10 thin omitted)

### Community 1 - "install.ts"
Cohesion: 0.16
Nodes (27): diffFiles(), Downloaded, sourceKey(), exists(), cancelPending(), Common, dropPending(), haltMessage() (+19 more)

### Community 2 - "package.json"
Cohesion: 0.08
Nodes (23): author, bin, skills, description, engines, node, license, main (+15 more)

### Community 3 - "scan.ts"
Cohesion: 0.11
Nodes (21): CODE_RULES, CONFIG_FILES, DEP_FILES, dependencyItems(), DOC_EXT, DOC_RULES, excerptOf(), EXEC_BINARY_EXT (+13 more)

### Community 4 - "skill-manager"
Cohesion: 0.11
Nodes (17): Commands, Config (`~/.skill-manager/config.json`, written with defaults on first run), Development, How `find` works, How `install` works, Menu bar app (macOS), Notes and known limitations, Scan rules (+9 more)

### Community 6 - "types.ts"
Cohesion: 0.05
Nodes (52): 5. Bundles tab (UI), vitest, ClaudeCodeAdapter, InstalledPluginsFile, latestGenerations(), pluginName(), CodexAdapter, checkSkillMd() (+44 more)

### Community 7 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, noUncheckedIndexedAccess, skipLibCheck (+4 more)

### Community 8 - "Build: Skill Manager — scout, inventory, and one-word install for AI agent skills"
Cohesion: 0.20
Nodes (9): Architecture (one core, two front ends), Build order, Build: Skill Manager — scout, inventory, and one-word install for AI agent skills, Install flow ("install" / "install 2"), Scout pipeline, Tool adapters, UI (widget), Why this exists (+1 more)

### Community 10 - "ghLogin.ts"
Cohesion: 0.15
Nodes (26): ghTokenWithSource(), deleteStoredToken(), DeviceCode, GITHUB_CLIENT_ID, pollForToken(), PollResult, post(), readStoredToken() (+18 more)

### Community 13 - "install"
Cohesion: 0.13
Nodes (16): Optional AI step (DeepSeek), Using it from Claude Code (Phase 4), createAdapters(), defaultGitHub(), findClash(), install(), invokeHint(), pickTool() (+8 more)

### Community 14 - "state.ts"
Cohesion: 0.19
Nodes (18): readJson(), moveToTrash(), stateDir(), rankLastSearch(), rankNone(), CuratedSource, LastSearch, LastSearchEntry (+10 more)

### Community 15 - "FindTab.tsx"
Cohesion: 0.07
Nodes (77): react, InstallOutcome, PreviewResult, ScanResult, UninstallOutcome, UpdateOutcome, Page(), CleanupPanel() (+69 more)

### Community 16 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 17 - "cli/index.ts"
Cohesion: 0.07
Nodes (37): tsx, compact(), formatFind(), program, assertOursOrAbsent(), defaultMacAppsDir(), exists(), icnsFromPng() (+29 more)

### Community 20 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, commander, @fontsource-variable/geist, @fontsource-variable/geist-mono, next, react, react-dom, tailwindcss (+7 more)

### Community 21 - "tray-icons.mjs"
Cohesion: 0.21
Nodes (12): alphaAt(), chunk(), CRC, crc32(), inCapsule(), inRoundRect(), OUT, plus (+4 more)

### Community 22 - "Bundles: role-based skill sets scouted from the web by Gemini"
Cohesion: 0.14
Nodes (13): 1. Gemini client: `src/core/gemini.ts`, 2. Scout pipeline: `src/core/bundles.ts`, 3. When refreshes run, 4. Starter set, 6. Tests, Anti-goals (a failure even if it works), Approaches considered, Bundles: role-based skill sets scouted from the web by Gemini (+5 more)

### Community 23 - "ScoredCandidate"
Cohesion: 0.67
Nodes (3): FindResult, TrendingResult, ScoredCandidate

### Community 24 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, desktop, desktop:dist, desktop:icons, skills, test, typecheck, ui (+1 more)

### Community 25 - "main.mjs"
Cohesion: 0.15
Nodes (27): bringUp(), chooseProject(), createTray(), createWindow(), esc(), loadSettings(), logFile(), menu() (+19 more)

### Community 27 - "ThemeToggle.tsx"
Cohesion: 0.29
Nodes (10): Icon(), LABEL, NEXT, ThemeToggle(), applyTheme(), BAR, readPref(), savePref() (+2 more)

### Community 28 - "build"
Cohesion: 0.11
Nodes (18): build, appId, asar, directories, dmg, files, mac, npmRebuild (+10 more)

### Community 31 - "download.ts"
Cohesion: 0.15
Nodes (21): Budget, Copied, describeSource(), digestDir(), digestOf(), download(), finish(), fromGitHub() (+13 more)

### Community 32 - "ai.ts"
Cohesion: 0.13
Nodes (17): AI_KEY_ENV, aiAvailable(), aiHost(), AiJudgement, AiReview, AiSettings, DEFAULT_AI, Expansion (+9 more)

### Community 33 - "layout.tsx"
Cohesion: 0.15
Nodes (7): @fontsource-variable/geist, @fontsource-variable/geist-mono, next, metadata, viewport, config, root

### Community 34 - "scout.ts"
Cohesion: 0.17
Nodes (25): expandQuery(), jsonCall(), rankWithAi(), pMap(), byTierThenScore(), heuristicWhy(), tierOf(), truncate() (+17 more)

### Community 35 - "github.ts"
Cohesion: 0.14
Nodes (11): AuthRequiredError, GhRepo, GitHub, GitHubOptions, RateLimitedError, rateLimitWait(), sleep(), TokenSource (+3 more)

### Community 37 - "guard"
Cohesion: 0.11
Nodes (33): Constraints, TOOL_IDS, defaultEnv(), recordLastSearch(), dynamic, POST(), dynamic, GET() (+25 more)

### Community 38 - "scout.test.ts"
Cohesion: 0.12
Nodes (25): adjacent(), capPerRepo(), contentHash(), dedupe(), heuristicRelevance(), hiddenDepth(), logNorm(), preferOriginal() (+17 more)

### Community 39 - "devDependencies"
Cohesion: 0.50
Nodes (4): devDependencies, electron, electron-builder, vitest

### Community 40 - "Web"
Cohesion: 0.33
Nodes (5): FindOptions, Web, Config, TrendingOptions, webWith()

### Community 41 - "trending.ts"
Cohesion: 0.16
Nodes (27): ghToken(), blendedScore(), isTrending(), isUnderused(), maintenanceScore(), popularityScore(), qualityScore(), round2() (+19 more)

### Community 42 - "sources.ts"
Cohesion: 0.22
Nodes (11): toRepoMeta(), codeSearch(), CodeSearchResult, curatedPointers(), Marketplace, parseAwesomeList(), parseMarketplace(), Pointer (+3 more)

## Knowledge Gaps
- **216 isolated node(s):** `Why`, `Goals`, `Non-goals`, `Anti-goals (a failure even if it works)`, `Approaches considered` (+211 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 267 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `types.ts` to `ai.ts`, `package.json`, `scout.test.ts`, `trending.ts`, `ghLogin.ts`, `install`, `cli/index.ts`?**
  _High betweenness centrality (0.092) - this node is a cross-community bridge._
- **Why does `build` connect `build` to `package.json`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Why does `react` connect `FindTab.tsx` to `layout.tsx`, `package.json`, `ThemeToggle.tsx`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `find()` (e.g. with `Commands` and `How `find` works`) actually correct?**
  _`find()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **Are the 5 inferred relationships involving `install()` (e.g. with `Commands` and `How `install` works`) actually correct?**
  _`install()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Why`, `Goals`, `Non-goals` to the rest of the system?**
  _216 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08333333333333333 - nodes in this community are weakly interconnected._
# Graph Report - skill_manager  (2026-12-16)

## Corpus Check
- 85 files · ~55,292 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .example 1, .ico 1)

## Summary
- 782 nodes · 2163 edges · 44 communities (29 shown, 15 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 38 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4ed08d72`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- skill_manager
- text.ts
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
- ai.ts
- FindTab.tsx
- compilerOptions
- cli/index.ts
- dependencies
- next
- scripts
- main.mjs
- ThemeToggle.tsx
- build
- install.ts
- layout.tsx
- scout.ts
- scout.test.ts
- Cache
- server.ts
- rank.ts
- devDependencies
- Web
- trending.ts
- fromGitHub
- engines

## God Nodes (most connected - your core abstractions)
1. `find()` - 59 edges
2. `install()` - 34 edges
3. `trending()` - 34 edges
4. `GitHub` - 27 edges
5. `Env` - 24 edges
6. `guard()` - 24 edges
7. `updateOne()` - 21 edges
8. `InstalledSkill` - 18 edges
9. `Widget()` - 18 edges
10. `uiEnv()` - 18 edges

## Surprising Connections (you probably didn't know these)
- `How `find` works` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts
- `Notes and known limitations` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts
- `Commands` --references--> `install()`  [INFERRED]
  README.md → src/core/install.ts
- `How `install` works` --references--> `install()`  [INFERRED]
  README.md → src/core/install.ts
- `Commands` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts

## Import Cycles
- None detected.

## Communities (44 total, 15 thin omitted)

### Community 1 - "text.ts"
Cohesion: 0.19
Nodes (16): adjacent(), heuristicRelevance(), round1(), heuristicQueries(), suggestion(), isWeak(), QueryTerm, queryTerms() (+8 more)

### Community 2 - "package.json"
Cohesion: 0.09
Nodes (21): author, bin, skills, description, license, main, name, productName (+13 more)

### Community 3 - "scan.ts"
Cohesion: 0.11
Nodes (21): CODE_RULES, CONFIG_FILES, DEP_FILES, dependencyItems(), DOC_EXT, DOC_RULES, excerptOf(), EXEC_BINARY_EXT (+13 more)

### Community 4 - "skill-manager"
Cohesion: 0.11
Nodes (17): Commands, Config (`~/.skill-manager/config.json`, written with defaults on first run), Development, How `find` works, How `install` works, Menu bar app (macOS), Notes and known limitations, Scan rules (+9 more)

### Community 6 - "types.ts"
Cohesion: 0.06
Nodes (42): ClaudeCodeAdapter, InstalledPluginsFile, latestGenerations(), pluginName(), CodexAdapter, checkSkillMd(), CursorAdapter, mdcProblems() (+34 more)

### Community 7 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, noUncheckedIndexedAccess, skipLibCheck (+4 more)

### Community 8 - "Build: Skill Manager — scout, inventory, and one-word install for AI agent skills"
Cohesion: 0.20
Nodes (9): Architecture (one core, two front ends), Build order, Build: Skill Manager — scout, inventory, and one-word install for AI agent skills, Install flow ("install" / "install 2"), Scout pipeline, Tool adapters, UI (widget), Why this exists (+1 more)

### Community 10 - "ghLogin.ts"
Cohesion: 0.14
Nodes (27): ghTokenWithSource(), TokenSource, deleteStoredToken(), DeviceCode, GITHUB_CLIENT_ID, pollForToken(), PollResult, post() (+19 more)

### Community 13 - "ai.ts"
Cohesion: 0.09
Nodes (28): alphaAt(), chunk(), CRC, crc32(), inCapsule(), inRoundRect(), OUT, plus (+20 more)

### Community 15 - "FindTab.tsx"
Cohesion: 0.09
Nodes (69): react, InstallOutcome, ScanResult, UninstallOutcome, UpdateOutcome, FindResult, TrendingResult, ScoredCandidate (+61 more)

### Community 16 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 17 - "cli/index.ts"
Cohesion: 0.07
Nodes (37): tsx, compact(), formatFind(), program, assertOursOrAbsent(), defaultMacAppsDir(), exists(), icnsFromPng() (+29 more)

### Community 20 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, commander, @fontsource-variable/geist, @fontsource-variable/geist-mono, next, react, react-dom, tailwindcss (+7 more)

### Community 21 - "next"
Cohesion: 0.33
Nodes (3): next, config, root

### Community 24 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, desktop, desktop:dist, desktop:icons, skills, test, typecheck, ui (+1 more)

### Community 25 - "main.mjs"
Cohesion: 0.15
Nodes (27): bringUp(), chooseProject(), createTray(), createWindow(), esc(), loadSettings(), logFile(), menu() (+19 more)

### Community 27 - "ThemeToggle.tsx"
Cohesion: 0.33
Nodes (9): Icon(), LABEL, NEXT, ThemeToggle(), applyTheme(), BAR, readPref(), savePref() (+1 more)

### Community 28 - "build"
Cohesion: 0.11
Nodes (18): build, appId, asar, directories, dmg, files, mac, npmRebuild (+10 more)

### Community 31 - "install.ts"
Cohesion: 0.06
Nodes (79): Optional AI step (DeepSeek), Using it from Claude Code (Phase 4), createAdapters(), aiAvailable(), aiHost(), describeSource(), diffFiles(), digestDir() (+71 more)

### Community 33 - "layout.tsx"
Cohesion: 0.25
Nodes (5): @fontsource-variable/geist, @fontsource-variable/geist-mono, metadata, viewport, THEME_BOOT_SCRIPT

### Community 34 - "scout.ts"
Cohesion: 0.15
Nodes (29): capPerRepo(), contentHash(), heuristicWhy(), tierOf(), truncate(), addSignals(), bodyOf(), find() (+21 more)

### Community 35 - "scout.test.ts"
Cohesion: 0.13
Nodes (15): AuthRequiredError, GhRepo, GitHub, RateLimitedError, rateLimitWait(), sleep(), toRepoMeta(), CodeSearchResult (+7 more)

### Community 36 - "Cache"
Cohesion: 0.32
Nodes (3): GitHubOptions, WebOptions, Cache

### Community 37 - "server.ts"
Cohesion: 0.12
Nodes (29): vitest, TOOL_IDS, defaultEnv(), recordLastSearch(), dynamic, POST(), dynamic, POST() (+21 more)

### Community 38 - "rank.ts"
Cohesion: 0.16
Nodes (18): blendedScore(), byTierThenScore(), dedupe(), hiddenDepth(), isUnderused(), logNorm(), maintenanceScore(), popularityScore() (+10 more)

### Community 39 - "devDependencies"
Cohesion: 0.50
Nodes (4): devDependencies, electron, electron-builder, vitest

### Community 40 - "Web"
Cohesion: 0.33
Nodes (5): FindOptions, Web, Config, TrendingOptions, webWith()

### Community 41 - "trending.ts"
Cohesion: 0.29
Nodes (13): ghToken(), pMap(), isTrending(), markInstalled(), hnRecentSkillRepos(), repoPointers(), repoSearch(), heat() (+5 more)

### Community 42 - "fromGitHub"
Cohesion: 0.24
Nodes (7): Budget, fromGitHub(), fromLocal(), oversizedMedia(), safeJoin(), walkContents(), writeFile()

## Knowledge Gaps
- **203 isolated node(s):** `ROOT`, `projectDir`, `OUT`, `squares`, `plus` (+198 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 252 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `server.ts` to `package.json`, `scout.test.ts`, `types.ts`, `rank.ts`, `ghLogin.ts`, `ai.ts`, `cli/index.ts`, `install.ts`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Why does `build` connect `build` to `package.json`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Why does `find()` connect `scout.ts` to `text.ts`, `scout.test.ts`, `skill-manager`, `Cache`, `rank.ts`, `server.ts`, `Web`, `trending.ts`, `ai.ts`, `cli/index.ts`, `install.ts`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `find()` (e.g. with `Commands` and `How `find` works`) actually correct?**
  _`find()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **Are the 5 inferred relationships involving `install()` (e.g. with `Commands` and `How `install` works`) actually correct?**
  _`install()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `ROOT`, `projectDir`, `OUT` to the rest of the system?**
  _203 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.09090909090909091 - nodes in this community are weakly interconnected._
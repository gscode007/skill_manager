# Graph Report - skill_manager  (2026-12-16)

## Corpus Check
- 91 files · ~58,799 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .example 1, .ico 1)

## Summary
- 812 nodes · 2312 edges · 43 communities (29 shown, 14 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 38 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9d03cf1d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- skill_manager
- text.ts
- package.json
- scan.ts
- skill-manager
- clean-skill/SKILL.md
- state.ts
- compilerOptions
- Build: Skill Manager — scout, inventory, and one-word install for AI agent skills
- AGENTS.md
- ghLogin.ts
- setup.sh
- curl-pipe-skill/SKILL.md
- next
- FindTab.tsx
- compilerOptions
- cli/index.ts
- dependencies
- scripts
- main.mjs
- ThemeToggle.tsx
- build
- install.ts
- tray-icons.mjs
- layout.tsx
- scout.ts
- github.ts
- guard
- scout.test.ts
- devDependencies
- Web
- trending.ts
- sources.ts
- ai.ts

## God Nodes (most connected - your core abstractions)
1. `find()` - 59 edges
2. `install()` - 34 edges
3. `trending()` - 34 edges
4. `GitHub` - 28 edges
5. `guard()` - 28 edges
6. `Env` - 26 edges
7. `uiEnv()` - 22 edges
8. `updateOne()` - 21 edges
9. `ToolId` - 20 edges
10. `InstalledSkill` - 20 edges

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

## Communities (43 total, 14 thin omitted)

### Community 1 - "text.ts"
Cohesion: 0.24
Nodes (13): heuristicQueries(), suggestion(), isWeak(), QueryTerm, queryTerms(), searchKeywords(), stem(), STOP (+5 more)

### Community 2 - "package.json"
Cohesion: 0.08
Nodes (24): author, bin, skills, description, engines, node, license, main (+16 more)

### Community 3 - "scan.ts"
Cohesion: 0.11
Nodes (21): CODE_RULES, CONFIG_FILES, DEP_FILES, dependencyItems(), DOC_EXT, DOC_RULES, excerptOf(), EXEC_BINARY_EXT (+13 more)

### Community 4 - "skill-manager"
Cohesion: 0.11
Nodes (17): Commands, Config (`~/.skill-manager/config.json`, written with defaults on first run), Development, How `find` works, How `install` works, Menu bar app (macOS), Notes and known limitations, Scan rules (+9 more)

### Community 6 - "state.ts"
Cohesion: 0.05
Nodes (57): vitest, ClaudeCodeAdapter, InstalledPluginsFile, latestGenerations(), pluginName(), CodexAdapter, checkSkillMd(), CursorAdapter (+49 more)

### Community 7 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, noUncheckedIndexedAccess, skipLibCheck (+4 more)

### Community 8 - "Build: Skill Manager — scout, inventory, and one-word install for AI agent skills"
Cohesion: 0.20
Nodes (9): Architecture (one core, two front ends), Build order, Build: Skill Manager — scout, inventory, and one-word install for AI agent skills, Install flow ("install" / "install 2"), Scout pipeline, Tool adapters, UI (widget), Why this exists (+1 more)

### Community 10 - "ghLogin.ts"
Cohesion: 0.15
Nodes (26): ghTokenWithSource(), deleteStoredToken(), DeviceCode, GITHUB_CLIENT_ID, pollForToken(), PollResult, post(), readStoredToken() (+18 more)

### Community 13 - "next"
Cohesion: 0.33
Nodes (3): next, config, root

### Community 15 - "FindTab.tsx"
Cohesion: 0.08
Nodes (78): react, InstallOutcome, PreviewResult, ScanResult, UninstallOutcome, UpdateOutcome, TrendingResult, Page() (+70 more)

### Community 16 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 17 - "cli/index.ts"
Cohesion: 0.08
Nodes (35): compact(), formatFind(), program, assertOursOrAbsent(), defaultMacAppsDir(), exists(), icnsFromPng(), infoPlist() (+27 more)

### Community 20 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, commander, @fontsource-variable/geist, @fontsource-variable/geist-mono, next, react, react-dom, tailwindcss (+7 more)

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
Cohesion: 0.07
Nodes (70): Optional AI step (DeepSeek), Using it from Claude Code (Phase 4), createAdapters(), aiAvailable(), Budget, Copied, describeSource(), diffFiles() (+62 more)

### Community 32 - "tray-icons.mjs"
Cohesion: 0.19
Nodes (12): alphaAt(), chunk(), CRC, crc32(), inCapsule(), inRoundRect(), OUT, plus (+4 more)

### Community 33 - "layout.tsx"
Cohesion: 0.25
Nodes (5): @fontsource-variable/geist, @fontsource-variable/geist-mono, metadata, viewport, THEME_BOOT_SCRIPT

### Community 34 - "scout.ts"
Cohesion: 0.24
Nodes (17): heuristicWhy(), truncate(), bodyOf(), find(), hiddenDepth(), isNameMatch(), lastSeg(), looksLikeName() (+9 more)

### Community 35 - "github.ts"
Cohesion: 0.10
Nodes (12): AuthRequiredError, GhRepo, GitHub, GitHubOptions, RateLimitedError, rateLimitWait(), sleep(), TokenSource (+4 more)

### Community 37 - "guard"
Cohesion: 0.10
Nodes (41): TOOL_IDS, aiHost(), cleanupReport, CollisionChoice, getInventory(), defaultEnv(), tildify(), dynamic (+33 more)

### Community 38 - "scout.test.ts"
Cohesion: 0.10
Nodes (24): adjacent(), blendedScore(), byTierThenScore(), capPerRepo(), contentHash(), dedupe(), heuristicRelevance(), hiddenDepth() (+16 more)

### Community 39 - "devDependencies"
Cohesion: 0.50
Nodes (4): devDependencies, electron, electron-builder, vitest

### Community 40 - "Web"
Cohesion: 0.29
Nodes (6): AiSettings, FindOptions, Web, Config, TrendingOptions, webWith()

### Community 41 - "trending.ts"
Cohesion: 0.17
Nodes (25): ghToken(), pMap(), isTrending(), isUnderused(), popularityScore(), starsSpeakForSkill(), addSignals(), hnBuzz (+17 more)

### Community 42 - "sources.ts"
Cohesion: 0.20
Nodes (12): toRepoMeta(), codeSearch(), CodeSearchResult, curatedPointers(), Marketplace, parseAwesomeList(), parseMarketplace(), Pointer (+4 more)

### Community 43 - "ai.ts"
Cohesion: 0.24
Nodes (12): AI_KEY_ENV, AiJudgement, AiReview, DEFAULT_AI, expandQuery(), Expansion, jsonCall(), rankWithAi() (+4 more)

## Knowledge Gaps
- **209 isolated node(s):** `ROOT`, `projectDir`, `OUT`, `squares`, `plus` (+204 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 258 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **14 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `state.ts` to `package.json`, `github.ts`, `scout.test.ts`, `trending.ts`, `ghLogin.ts`, `cli/index.ts`, `install.ts`?**
  _High betweenness centrality (0.093) - this node is a cross-community bridge._
- **Why does `build` connect `build` to `package.json`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Why does `react` connect `FindTab.tsx` to `layout.tsx`, `package.json`, `ThemeToggle.tsx`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `find()` (e.g. with `Commands` and `How `find` works`) actually correct?**
  _`find()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **Are the 5 inferred relationships involving `install()` (e.g. with `Commands` and `How `install` works`) actually correct?**
  _`install()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `ROOT`, `projectDir`, `OUT` to the rest of the system?**
  _209 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._
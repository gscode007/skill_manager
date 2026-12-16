# Graph Report - skill_manager  (2026-12-16)

## Corpus Check
- 91 files · ~58,393 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .example 1, .ico 1)

## Summary
- 807 nodes · 2305 edges · 45 communities (31 shown, 14 thin omitted)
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
- tray-icons.mjs
- client.ts
- compilerOptions
- shortcut-mac.ts
- dependencies
- ui.ts
- scripts
- main.mjs
- ThemeToggle.tsx
- build
- install.ts
- layout.tsx
- scout.ts
- github.ts
- skillmode.test.ts
- guard
- scout.test.ts
- devDependencies
- Web
- trending.ts
- cli/index.ts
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

## Communities (45 total, 14 thin omitted)

### Community 1 - "text.ts"
Cohesion: 0.24
Nodes (13): heuristicQueries(), suggestion(), isWeak(), QueryTerm, queryTerms(), searchKeywords(), stem(), STOP (+5 more)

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
Cohesion: 0.07
Nodes (31): ClaudeCodeAdapter, InstalledPluginsFile, latestGenerations(), pluginName(), CodexAdapter, checkSkillMd(), CursorAdapter, mdcProblems() (+23 more)

### Community 7 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, noUncheckedIndexedAccess, skipLibCheck (+4 more)

### Community 8 - "Build: Skill Manager — scout, inventory, and one-word install for AI agent skills"
Cohesion: 0.20
Nodes (9): Architecture (one core, two front ends), Build order, Build: Skill Manager — scout, inventory, and one-word install for AI agent skills, Install flow ("install" / "install 2"), Scout pipeline, Tool adapters, UI (widget), Why this exists (+1 more)

### Community 10 - "ghLogin.ts"
Cohesion: 0.14
Nodes (27): ghTokenWithSource(), TokenSource, deleteStoredToken(), DeviceCode, GITHUB_CLIENT_ID, pollForToken(), PollResult, post() (+19 more)

### Community 13 - "tray-icons.mjs"
Cohesion: 0.21
Nodes (12): alphaAt(), chunk(), CRC, crc32(), inCapsule(), inRoundRect(), OUT, plus (+4 more)

### Community 15 - "client.ts"
Cohesion: 0.08
Nodes (75): react, CleanupSkill, InstallOutcome, PreviewResult, ScanResult, UninstallOutcome, UpdateOutcome, FindResult (+67 more)

### Community 16 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 17 - "shortcut-mac.ts"
Cohesion: 0.22
Nodes (15): assertOursOrAbsent(), defaultMacAppsDir(), exists(), icnsFromPng(), infoPlist(), launcher(), MAC_BUNDLE_ID, MacAppOptions (+7 more)

### Community 20 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, commander, @fontsource-variable/geist, @fontsource-variable/geist-mono, next, react, react-dom, tailwindcss (+7 more)

### Community 21 - "ui.ts"
Cohesion: 0.20
Nodes (16): browserCandidates(), BUILD_ID, buildNext(), builtAfter(), ensureBuilt(), needsBuild(), newestMtime(), nextBin() (+8 more)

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

### Community 31 - "install.ts"
Cohesion: 0.05
Nodes (92): Optional AI step (DeepSeek), Using it from Claude Code (Phase 4), createAdapters(), aiAvailable(), cleanupReport, DuplicateGroup, groupDuplicates(), key() (+84 more)

### Community 33 - "layout.tsx"
Cohesion: 0.15
Nodes (7): @fontsource-variable/geist, @fontsource-variable/geist-mono, next, metadata, viewport, config, root

### Community 34 - "scout.ts"
Cohesion: 0.18
Nodes (23): expandQuery(), jsonCall(), rankWithAi(), contentHash(), heuristicWhy(), truncate(), bodyOf(), find() (+15 more)

### Community 35 - "github.ts"
Cohesion: 0.13
Nodes (11): AuthRequiredError, GhRepo, ghToken(), GitHub, GitHubOptions, RateLimitedError, rateLimitWait(), sleep() (+3 more)

### Community 36 - "skillmode.test.ts"
Cohesion: 0.20
Nodes (10): vitest, renderSkill(), REPO, setupClaudeSkill(), skillsCommand(), DEFAULT_CONFIG, fakeGitHub(), FIXTURES (+2 more)

### Community 37 - "guard"
Cohesion: 0.11
Nodes (35): TOOL_IDS, aiHost(), defaultEnv(), recordLastSearch(), dynamic, POST(), dynamic, GET() (+27 more)

### Community 38 - "scout.test.ts"
Cohesion: 0.13
Nodes (20): adjacent(), blendedScore(), capPerRepo(), dedupe(), heuristicRelevance(), hiddenDepth(), logNorm(), maintenanceScore() (+12 more)

### Community 39 - "devDependencies"
Cohesion: 0.50
Nodes (4): devDependencies, electron, electron-builder, vitest

### Community 40 - "Web"
Cohesion: 0.33
Nodes (5): FindOptions, Web, Config, TrendingOptions, webWith()

### Community 41 - "trending.ts"
Cohesion: 0.17
Nodes (24): pMap(), byTierThenScore(), isTrending(), isUnderused(), starsSpeakForSkill(), addSignals(), markInstalled(), hnBuzz (+16 more)

### Community 42 - "cli/index.ts"
Cohesion: 0.17
Nodes (6): tsx, compact(), formatFind(), program, CollisionChoice, FindMode

### Community 43 - "sources.ts"
Cohesion: 0.22
Nodes (11): toRepoMeta(), codeSearch(), CodeSearchResult, curatedPointers(), Marketplace, parseAwesomeList(), parseMarketplace(), Pointer (+3 more)

### Community 44 - "ai.ts"
Cohesion: 0.24
Nodes (10): AI_KEY_ENV, AiJudgement, AiReview, AiSettings, DEFAULT_AI, Expansion, SECURITY_CATEGORIES, securityReview() (+2 more)

## Knowledge Gaps
- **206 isolated node(s):** `ROOT`, `projectDir`, `OUT`, `squares`, `plus` (+201 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 255 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **14 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `skillmode.test.ts` to `package.json`, `scout.test.ts`, `types.ts`, `trending.ts`, `ghLogin.ts`, `shortcut-mac.ts`, `install.ts`?**
  _High betweenness centrality (0.094) - this node is a cross-community bridge._
- **Why does `build` connect `build` to `package.json`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Why does `react` connect `client.ts` to `layout.tsx`, `package.json`, `ThemeToggle.tsx`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `find()` (e.g. with `Commands` and `How `find` works`) actually correct?**
  _`find()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **Are the 5 inferred relationships involving `install()` (e.g. with `Commands` and `How `install` works`) actually correct?**
  _`install()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `ROOT`, `projectDir`, `OUT` to the rest of the system?**
  _206 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08333333333333333 - nodes in this community are weakly interconnected._
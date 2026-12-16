# Graph Report - skill_manager  (2026-12-16)

## Corpus Check
- 79 files · ~46,504 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .example 1, .ico 1)

## Summary
- 699 nodes · 1843 edges · 36 communities (25 shown, 11 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 32 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d09998d0`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- skill_manager
- scout.ts
- package.json
- scan.ts
- skill-manager
- clean-skill/SKILL.md
- claude-code.ts
- compilerOptions
- Build: Skill Manager — scout, inventory, and one-word install for AI agent skills
- AGENTS.md
- install.ts
- setup.sh
- curl-pipe-skill/SKILL.md
- server.ts
- types.ts
- client.ts
- compilerOptions
- cli/index.ts
- cursor.ts
- ref_node_path
- dependencies
- next
- ClaudeCodeAdapter
- ToolAdapter
- scripts
- main.mjs
- ThemeToggle.tsx
- build
- github.ts
- layout.tsx
- tray-icons.mjs
- Cache
- devDependencies

## God Nodes (most connected - your core abstractions)
1. `find()` - 41 edges
2. `install()` - 34 edges
3. `GitHub` - 23 edges
4. `Env` - 22 edges
5. `guard()` - 22 edges
6. `updateOne()` - 21 edges
7. `compilerOptions` - 17 edges
8. `InstalledSkill` - 16 edges
9. `ToolAdapter` - 16 edges
10. `ToolId` - 16 edges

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

## Communities (36 total, 11 thin omitted)

### Community 1 - "scout.ts"
Cohesion: 0.06
Nodes (72): AI_KEY_ENV, AiJudgement, AiReview, AiSettings, DEFAULT_AI, expandQuery(), Expansion, jsonCall() (+64 more)

### Community 2 - "package.json"
Cohesion: 0.08
Nodes (24): author, bin, skills, description, engines, node, license, main (+16 more)

### Community 3 - "scan.ts"
Cohesion: 0.11
Nodes (22): ScanResult, CODE_RULES, CONFIG_FILES, DEP_FILES, dependencyItems(), DOC_EXT, DOC_RULES, excerptOf() (+14 more)

### Community 4 - "skill-manager"
Cohesion: 0.11
Nodes (17): Commands, Config (`~/.skill-manager/config.json`, written with defaults on first run), Development, How `find` works, How `install` works, Menu bar app (macOS), Notes and known limitations, Scan rules (+9 more)

### Community 6 - "claude-code.ts"
Cohesion: 0.18
Nodes (12): InstalledPluginsFile, latestGenerations(), pluginName(), isDir(), linkTargetOf(), readJson(), readSkillDir(), readSkillRoot() (+4 more)

### Community 7 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, noUncheckedIndexedAccess, skipLibCheck (+4 more)

### Community 8 - "Build: Skill Manager — scout, inventory, and one-word install for AI agent skills"
Cohesion: 0.20
Nodes (9): Architecture (one core, two front ends), Build order, Build: Skill Manager — scout, inventory, and one-word install for AI agent skills, Install flow ("install" / "install 2"), Scout pipeline, Tool adapters, UI (widget), Why this exists (+1 more)

### Community 10 - "install.ts"
Cohesion: 0.06
Nodes (77): Optional AI step (DeepSeek), Using it from Claude Code (Phase 4), createAdapters(), aiAvailable(), aiHost(), Budget, Copied, describeSource() (+69 more)

### Community 13 - "server.ts"
Cohesion: 0.10
Nodes (39): TOOL_IDS, defaultEnv(), dynamic, POST(), dynamic, POST(), dynamic, GET() (+31 more)

### Community 14 - "types.ts"
Cohesion: 0.20
Nodes (10): TrashRecord, UninstallOptions, groupSkills(), Inventory, ToolInventory, LastSearchEntry, ManifestEntry, SkillFormat (+2 more)

### Community 15 - "client.ts"
Cohesion: 0.10
Nodes (50): react, InstallOutcome, UninstallOutcome, UpdateOutcome, Page(), Card(), FindTab(), GitHubSheet() (+42 more)

### Community 16 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 17 - "cli/index.ts"
Cohesion: 0.07
Nodes (38): program, assertOursOrAbsent(), defaultMacAppsDir(), exists(), icnsFromPng(), infoPlist(), launcher(), MAC_BUNDLE_ID (+30 more)

### Community 18 - "cursor.ts"
Cohesion: 0.22
Nodes (5): CursorAdapter, mdcProblems(), assertSafeName(), CheckResult, Scope

### Community 19 - "ref_node_path"
Cohesion: 0.26
Nodes (3): CodexAdapter, checkSkillMd(), Env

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
Cohesion: 0.12
Nodes (17): build, appId, asar, directories, dmg, files, mac, npmRebuild (+9 more)

### Community 32 - "github.ts"
Cohesion: 0.11
Nodes (19): vitest, walkContents(), AuthRequiredError, GhRepo, GitHub, rateLimitWait(), sleep(), toRepoMeta() (+11 more)

### Community 33 - "layout.tsx"
Cohesion: 0.25
Nodes (5): @fontsource-variable/geist, @fontsource-variable/geist-mono, metadata, viewport, THEME_BOOT_SCRIPT

### Community 37 - "tray-icons.mjs"
Cohesion: 0.21
Nodes (12): alphaAt(), chunk(), CRC, crc32(), inCapsule(), inRoundRect(), OUT, plus (+4 more)

### Community 39 - "devDependencies"
Cohesion: 0.50
Nodes (4): devDependencies, electron, electron-builder, vitest

## Knowledge Gaps
- **190 isolated node(s):** `name`, `productName`, `version`, `description`, `skills` (+185 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 236 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `github.ts` to `scout.ts`, `package.json`, `install.ts`, `types.ts`, `cli/index.ts`?**
  _High betweenness centrality (0.098) - this node is a cross-community bridge._
- **Why does `build` connect `build` to `package.json`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **Why does `dependencies` connect `dependencies` to `package.json`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `find()` (e.g. with `Commands` and `How `find` works`) actually correct?**
  _`find()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 5 inferred relationships involving `install()` (e.g. with `Commands` and `How `install` works`) actually correct?**
  _`install()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `productName`, `version` to the rest of the system?**
  _190 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `scout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.058519793459552494 - nodes in this community are weakly interconnected._
# Graph Report - skill_manager  (2026-12-16)

## Corpus Check
- 66 files · ~38,679 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .example 1, .css 1)

## Summary
- 559 nodes · 1535 edges · 27 communities (17 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 28 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `830c8732`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- skill_manager
- scout.ts
- package.json
- scan.ts
- skill-manager
- clean-skill/SKILL.md
- types.ts
- compilerOptions
- Build: Skill Manager — scout, inventory, and one-word install for AI agent skills
- github.ts
- install.ts
- setup.sh
- curl-pipe-skill/SKILL.md
- server.ts
- client.ts
- compilerOptions
- cli/index.ts
- dependencies
- layout.tsx
- state.ts
- scripts
- skills.js
- bin
- devDependencies
- engines

## God Nodes (most connected - your core abstractions)
1. `find()` - 41 edges
2. `install()` - 34 edges
3. `GitHub` - 23 edges
4. `Env` - 22 edges
5. `updateOne()` - 21 edges
6. `guard()` - 17 edges
7. `compilerOptions` - 17 edges
8. `ToolId` - 16 edges
9. `InstalledSkill` - 16 edges
10. `ToolAdapter` - 16 edges

## Surprising Connections (you probably didn't know these)
- `How `find` works` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts
- `Notes and known limitations` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts
- `Commands` --references--> `install()`  [INFERRED]
  README.md → src/core/install.ts
- `Commands` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts
- `Optional AI step (DeepSeek)` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts

## Import Cycles
- None detected.

## Communities (27 total, 10 thin omitted)

### Community 1 - "scout.ts"
Cohesion: 0.07
Nodes (62): expandQuery(), jsonCall(), rankWithAi(), pMap(), toRepoMeta(), adjacent(), capPerRepo(), contentHash() (+54 more)

### Community 2 - "package.json"
Cohesion: 0.12
Nodes (15): author, description, license, name, type, version, commander, react-dom (+7 more)

### Community 3 - "scan.ts"
Cohesion: 0.11
Nodes (22): ScanResult, CODE_RULES, CONFIG_FILES, DEP_FILES, dependencyItems(), DOC_EXT, DOC_RULES, excerptOf() (+14 more)

### Community 4 - "skill-manager"
Cohesion: 0.11
Nodes (16): Commands, Config (`~/.skill-manager/config.json`, written with defaults on first run), Development, How `find` works, How `install` works, Notes and known limitations, Scan rules, Setup (+8 more)

### Community 6 - "types.ts"
Cohesion: 0.07
Nodes (34): ClaudeCodeAdapter, InstalledPluginsFile, latestGenerations(), pluginName(), CodexAdapter, checkSkillMd(), CursorAdapter, mdcProblems() (+26 more)

### Community 7 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, noUncheckedIndexedAccess, skipLibCheck (+4 more)

### Community 8 - "Build: Skill Manager — scout, inventory, and one-word install for AI agent skills"
Cohesion: 0.20
Nodes (9): Architecture (one core, two front ends), Build order, Build: Skill Manager — scout, inventory, and one-word install for AI agent skills, Install flow ("install" / "install 2"), Scout pipeline, Tool adapters, UI (widget), Why this exists (+1 more)

### Community 9 - "github.ts"
Cohesion: 0.11
Nodes (11): fromGitHub(), walkContents(), AuthRequiredError, GhRepo, GitHub, GitHubOptions, RateLimitedError, rateLimitWait() (+3 more)

### Community 10 - "install.ts"
Cohesion: 0.08
Nodes (65): Optional AI step (DeepSeek), Using it from Claude Code (Phase 4), createAdapters(), Budget, Copied, describeSource(), diffFiles(), digestDir() (+57 more)

### Community 13 - "server.ts"
Cohesion: 0.13
Nodes (26): TOOL_IDS, defaultEnv(), dynamic, POST(), dynamic, POST(), Body, COLLISION (+18 more)

### Community 15 - "client.ts"
Cohesion: 0.12
Nodes (41): react, InstallOutcome, UninstallOutcome, UpdateOutcome, Page(), Card(), FindTab(), Group (+33 more)

### Community 16 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 17 - "cli/index.ts"
Cohesion: 0.09
Nodes (22): program, browserCandidates(), BUILD_ID, buildNext(), needsBuild(), newestMtime(), nextBin(), openAppWindow() (+14 more)

### Community 20 - "dependencies"
Cohesion: 0.15
Nodes (13): dependencies, commander, next, react, react-dom, tailwindcss, @tailwindcss/postcss, tsx (+5 more)

### Community 21 - "layout.tsx"
Cohesion: 0.18
Nodes (5): next, metadata, viewport, config, root

### Community 22 - "state.ts"
Cohesion: 0.10
Nodes (27): vitest, AI_KEY_ENV, aiAvailable(), aiHost(), AiJudgement, AiReview, AiSettings, DEFAULT_AI (+19 more)

### Community 24 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, skills, test, typecheck, ui, ui:dev

## Knowledge Gaps
- **146 isolated node(s):** `Setup`, `The widget (`skills ui`)`, `Scan rules`, `Config (`~/.skill-manager/config.json`, written with defaults on first run)`, `Tool paths (verified on Windows 11, 2026-12-10)` (+141 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 190 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `state.ts` to `scout.ts`, `package.json`, `types.ts`, `install.ts`, `server.ts`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **Why does `find()` connect `scout.ts` to `skill-manager`, `github.ts`, `install.ts`, `server.ts`, `cli/index.ts`, `state.ts`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Why does `skill-manager` connect `skill-manager` to `install.ts`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `find()` (e.g. with `Commands` and `How `find` works`) actually correct?**
  _`find()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 5 inferred relationships involving `install()` (e.g. with `Commands` and `How `install` works`) actually correct?**
  _`install()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Setup`, `The widget (`skills ui`)`, `Scan rules` to the rest of the system?**
  _146 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `scout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07433489827856025 - nodes in this community are weakly interconnected._
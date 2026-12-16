# Graph Report - skill_manager  (2026-12-16)

## Corpus Check
- 71 files · ~41,055 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .example 1, .ico 1)

## Summary
- 586 nodes · 1615 edges · 33 communities (16 shown, 17 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 29 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `19808b9f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- skill_manager
- scout.ts
- package.json
- scan.ts
- skill-manager
- clean-skill/SKILL.md
- state.ts
- compilerOptions
- Build: Skill Manager — scout, inventory, and one-word install for AI agent skills
- AGENTS.md
- install.ts
- setup.sh
- curl-pipe-skill/SKILL.md
- server.ts
- client.ts
- compilerOptions
- cli/index.ts
- dependencies
- layout.tsx
- ai.ts
- scripts
- skills.js
- bin
- devDependencies
- engines
- Cache

## God Nodes (most connected - your core abstractions)
1. `find()` - 41 edges
2. `install()` - 34 edges
3. `GitHub` - 23 edges
4. `Env` - 22 edges
5. `updateOne()` - 21 edges
6. `guard()` - 20 edges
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
- `How `install` works` --references--> `install()`  [INFERRED]
  README.md → src/core/install.ts
- `Commands` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts

## Import Cycles
- None detected.

## Communities (33 total, 17 thin omitted)

### Community 1 - "scout.ts"
Cohesion: 0.06
Nodes (67): AuthRequiredError, GhRepo, pMap(), RateLimitedError, rateLimitWait(), sleep(), toRepoMeta(), TreeEntry (+59 more)

### Community 2 - "package.json"
Cohesion: 0.12
Nodes (15): author, description, license, name, type, version, commander, react-dom (+7 more)

### Community 3 - "scan.ts"
Cohesion: 0.11
Nodes (21): CODE_RULES, CONFIG_FILES, DEP_FILES, dependencyItems(), DOC_EXT, DOC_RULES, excerptOf(), EXEC_BINARY_EXT (+13 more)

### Community 4 - "skill-manager"
Cohesion: 0.11
Nodes (16): Commands, Config (`~/.skill-manager/config.json`, written with defaults on first run), Development, How `find` works, How `install` works, Notes and known limitations, Scan rules, Setup (+8 more)

### Community 6 - "state.ts"
Cohesion: 0.07
Nodes (37): ClaudeCodeAdapter, InstalledPluginsFile, latestGenerations(), pluginName(), CodexAdapter, checkSkillMd(), CursorAdapter, mdcProblems() (+29 more)

### Community 7 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, noUncheckedIndexedAccess, skipLibCheck (+4 more)

### Community 8 - "Build: Skill Manager — scout, inventory, and one-word install for AI agent skills"
Cohesion: 0.20
Nodes (9): Architecture (one core, two front ends), Build order, Build: Skill Manager — scout, inventory, and one-word install for AI agent skills, Install flow ("install" / "install 2"), Scout pipeline, Tool adapters, UI (widget), Why this exists (+1 more)

### Community 10 - "install.ts"
Cohesion: 0.06
Nodes (69): Optional AI step (DeepSeek), Using it from Claude Code (Phase 4), createAdapters(), aiAvailable(), Budget, Copied, describeSource(), diffFiles() (+61 more)

### Community 13 - "server.ts"
Cohesion: 0.09
Nodes (43): TOOL_IDS, ghToken(), defaultEnv(), dynamic, POST(), dynamic, POST(), dynamic (+35 more)

### Community 15 - "client.ts"
Cohesion: 0.14
Nodes (44): react, InstallOutcome, ScanResult, UninstallOutcome, UpdateOutcome, Page(), Card(), FindTab() (+36 more)

### Community 16 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 17 - "cli/index.ts"
Cohesion: 0.09
Nodes (26): program, q(), shortcut(), ShortcutOptions, browserCandidates(), BUILD_ID, buildNext(), ensureBuilt() (+18 more)

### Community 20 - "dependencies"
Cohesion: 0.15
Nodes (13): dependencies, commander, next, react, react-dom, tailwindcss, @tailwindcss/postcss, tsx (+5 more)

### Community 21 - "layout.tsx"
Cohesion: 0.18
Nodes (5): next, metadata, viewport, config, root

### Community 22 - "ai.ts"
Cohesion: 0.12
Nodes (21): vitest, AI_KEY_ENV, aiHost(), AiJudgement, AiReview, AiSettings, DEFAULT_AI, expandQuery() (+13 more)

### Community 24 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, skills, test, typecheck, ui, ui:dev

## Knowledge Gaps
- **151 isolated node(s):** `name`, `version`, `description`, `skills`, `ui` (+146 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 195 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **17 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `ai.ts` to `scout.ts`, `package.json`, `state.ts`, `install.ts`, `server.ts`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **Why does `find()` connect `scout.ts` to `skill-manager`, `install.ts`, `server.ts`, `cli/index.ts`, `ai.ts`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Why does `skill-manager` connect `skill-manager` to `install.ts`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `find()` (e.g. with `Commands` and `How `find` works`) actually correct?**
  _`find()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 5 inferred relationships involving `install()` (e.g. with `Commands` and `How `install` works`) actually correct?**
  _`install()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `description` to the rest of the system?**
  _151 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `scout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06481481481481481 - nodes in this community are weakly interconnected._
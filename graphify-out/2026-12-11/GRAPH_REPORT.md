# Graph Report - skill_manager  (2026-12-10)

## Corpus Check
- 38 files · ~27,768 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .example 1)

## Summary
- 394 nodes · 1058 edges · 15 communities (11 shown, 4 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 25 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `68374a4b`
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
- download.ts
- install.ts
- setup.sh
- curl-pipe-skill/SKILL.md
- state.ts
- cli/index.ts

## God Nodes (most connected - your core abstractions)
1. `find()` - 37 edges
2. `install()` - 29 edges
3. `GitHub` - 21 edges
4. `updateOne()` - 20 edges
5. `Env` - 20 edges
6. `InstalledSkill` - 16 edges
7. `ToolAdapter` - 15 edges
8. `parseFrontmatter()` - 14 edges
9. `ClaudeCodeAdapter` - 13 edges
10. `createAdapters()` - 13 edges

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

## Communities (15 total, 4 thin omitted)

### Community 1 - "scout.ts"
Cohesion: 0.07
Nodes (60): AuthRequiredError, GhRepo, ghToken(), pMap(), RateLimitedError, rateLimitWait(), sleep(), toRepoMeta() (+52 more)

### Community 2 - "package.json"
Cohesion: 0.06
Nodes (32): author, bin, skills, dependencies, @anthropic-ai/sdk, commander, tsx, yaml (+24 more)

### Community 3 - "scan.ts"
Cohesion: 0.11
Nodes (22): ScanResult, CODE_RULES, CONFIG_FILES, DEP_FILES, dependencyItems(), DOC_EXT, DOC_RULES, excerptOf() (+14 more)

### Community 4 - "skill-manager"
Cohesion: 0.12
Nodes (15): Commands, Config (`~/.skill-manager/config.json`, written with defaults on first run), Development, How `find` works, How `install` works, Notes and known limitations, Scan rules, Setup (+7 more)

### Community 6 - "types.ts"
Cohesion: 0.07
Nodes (29): ClaudeCodeAdapter, InstalledPluginsFile, latestGenerations(), pluginName(), CodexAdapter, checkSkillMd(), CursorAdapter, mdcProblems() (+21 more)

### Community 7 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, noUncheckedIndexedAccess, skipLibCheck (+4 more)

### Community 8 - "Build: Skill Manager — scout, inventory, and one-word install for AI agent skills"
Cohesion: 0.20
Nodes (9): Architecture (one core, two front ends), Build order, Build: Skill Manager — scout, inventory, and one-word install for AI agent skills, Install flow ("install" / "install 2"), Scout pipeline, Tool adapters, UI (widget), Why this exists (+1 more)

### Community 9 - "download.ts"
Cohesion: 0.11
Nodes (23): Budget, Copied, digestDir(), digestOf(), download(), finish(), fromGitHub(), fromLocal() (+15 more)

### Community 10 - "install.ts"
Cohesion: 0.09
Nodes (50): Using it from Claude Code (Phase 4), createAdapters(), describeSource(), diffFiles(), Downloaded, sourceKey(), exists(), cancelPending() (+42 more)

### Community 13 - "state.ts"
Cohesion: 0.12
Nodes (21): readJson(), GitHubOptions, TrashRecord, UninstallOptions, ToolInventory, stateDir(), rankLastSearch(), rankNone() (+13 more)

### Community 14 - "cli/index.ts"
Cohesion: 0.13
Nodes (12): program, TOOL_IDS, CollisionChoice, defaultEnv(), tildify(), FindMode, renderSkill(), REPO (+4 more)

## Knowledge Gaps
- **89 isolated node(s):** `name`, `version`, `description`, `skills`, `test` (+84 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 122 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `package.json` to `scout.ts`, `install.ts`, `types.ts`, `cli/index.ts`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **Why does `find()` connect `scout.ts` to `skill-manager`, `download.ts`, `install.ts`, `state.ts`, `cli/index.ts`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **Why does `skill-manager` connect `skill-manager` to `install.ts`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `find()` (e.g. with `Commands` and `How `find` works`) actually correct?**
  _`find()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Are the 4 inferred relationships involving `install()` (e.g. with `Commands` and `How `install` works`) actually correct?**
  _`install()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `description` to the rest of the system?**
  _89 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `scout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07191780821917808 - nodes in this community are weakly interconnected._
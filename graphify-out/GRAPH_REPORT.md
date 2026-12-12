# Graph Report - skill_manager  (2026-12-11)

## Corpus Check
- 39 files · ~29,200 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .example 1)

## Summary
- 403 nodes · 1101 edges · 15 communities (11 shown, 4 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 28 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `764a003f`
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
- cli/index.ts
- github.ts

## God Nodes (most connected - your core abstractions)
1. `find()` - 38 edges
2. `install()` - 32 edges
3. `GitHub` - 23 edges
4. `Env` - 21 edges
5. `updateOne()` - 21 edges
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
- `Commands` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts
- `Optional AI step (DeepSeek)` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts
- `Commands` --references--> `install()`  [INFERRED]
  README.md → src/core/install.ts

## Import Cycles
- None detected.

## Communities (15 total, 4 thin omitted)

### Community 1 - "scout.ts"
Cohesion: 0.07
Nodes (59): aiHost(), expandQuery(), jsonCall(), rankWithAi(), GhRepo, ghToken(), pMap(), RateLimitedError (+51 more)

### Community 2 - "package.json"
Cohesion: 0.07
Nodes (28): author, bin, skills, dependencies, commander, tsx, yaml, description (+20 more)

### Community 3 - "scan.ts"
Cohesion: 0.11
Nodes (22): ScanResult, CODE_RULES, CONFIG_FILES, DEP_FILES, dependencyItems(), DOC_EXT, DOC_RULES, excerptOf() (+14 more)

### Community 4 - "skill-manager"
Cohesion: 0.12
Nodes (15): Commands, Config (`~/.skill-manager/config.json`, written with defaults on first run), Development, How `find` works, How `install` works, Notes and known limitations, Scan rules, Setup (+7 more)

### Community 6 - "types.ts"
Cohesion: 0.07
Nodes (31): ClaudeCodeAdapter, InstalledPluginsFile, latestGenerations(), pluginName(), CodexAdapter, checkSkillMd(), CursorAdapter, mdcProblems() (+23 more)

### Community 7 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, noUncheckedIndexedAccess, skipLibCheck (+4 more)

### Community 8 - "Build: Skill Manager — scout, inventory, and one-word install for AI agent skills"
Cohesion: 0.20
Nodes (9): Architecture (one core, two front ends), Build order, Build: Skill Manager — scout, inventory, and one-word install for AI agent skills, Install flow ("install" / "install 2"), Scout pipeline, Tool adapters, UI (widget), Why this exists (+1 more)

### Community 9 - "download.ts"
Cohesion: 0.18
Nodes (17): Budget, Copied, describeSource(), digestDir(), digestOf(), download(), finish(), fromGitHub() (+9 more)

### Community 10 - "install.ts"
Cohesion: 0.08
Nodes (61): Optional AI step (DeepSeek), Using it from Claude Code (Phase 4), createAdapters(), diffFiles(), Downloaded, sourceKey(), exists(), cancelPending() (+53 more)

### Community 13 - "cli/index.ts"
Cohesion: 0.12
Nodes (17): program, TOOL_IDS, CollisionChoice, defaultEnv(), tildify(), FindMode, rankLastSearch(), rankNone() (+9 more)

### Community 14 - "github.ts"
Cohesion: 0.08
Nodes (22): AI_KEY_ENV, aiAvailable(), AiJudgement, AiReview, AiSettings, DEFAULT_AI, Expansion, securityReview() (+14 more)

## Knowledge Gaps
- **90 isolated node(s):** `program`, `Expansion`, `AiJudgement`, `AiReview`, `RelevanceResult` (+85 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 123 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `package.json` to `scout.ts`, `types.ts`, `install.ts`, `cli/index.ts`, `github.ts`?**
  _High betweenness centrality (0.082) - this node is a cross-community bridge._
- **Why does `find()` connect `scout.ts` to `install.ts`, `skill-manager`, `cli/index.ts`, `github.ts`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Why does `skill-manager` connect `skill-manager` to `install.ts`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `find()` (e.g. with `Commands` and `How `find` works`) actually correct?**
  _`find()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 5 inferred relationships involving `install()` (e.g. with `Commands` and `How `install` works`) actually correct?**
  _`install()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `program`, `Expansion`, `AiJudgement` to the rest of the system?**
  _90 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `scout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07374254049445865 - nodes in this community are weakly interconnected._
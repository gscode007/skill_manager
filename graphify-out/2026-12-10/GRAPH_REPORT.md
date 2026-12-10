# Graph Report - skill_manager  (2026-12-10)

## Corpus Check
- 35 files · ~24,869 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .example 1)

## Summary
- 376 nodes · 992 edges · 13 communities (9 shown, 4 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 22 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `deda73a1`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- skill_manager
- scout.ts
- cli/index.ts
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

## God Nodes (most connected - your core abstractions)
1. `find()` - 36 edges
2. `install()` - 28 edges
3. `GitHub` - 21 edges
4. `updateOne()` - 20 edges
5. `Env` - 18 edges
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

## Communities (13 total, 4 thin omitted)

### Community 1 - "scout.ts"
Cohesion: 0.07
Nodes (62): AuthRequiredError, GhRepo, ghToken(), GitHub, pMap(), RateLimitedError, rateLimitWait(), sleep() (+54 more)

### Community 2 - "cli/index.ts"
Cohesion: 0.05
Nodes (34): author, bin, skills, dependencies, @anthropic-ai/sdk, commander, tsx, yaml (+26 more)

### Community 3 - "scan.ts"
Cohesion: 0.08
Nodes (28): @anthropic-ai/sdk, scanDownloaded(), ScanResult, Expansion, llmAvailable(), LlmJudgement, securityReview, CODE_RULES (+20 more)

### Community 4 - "skill-manager"
Cohesion: 0.18
Nodes (10): Commands, Config (`~/.skill-manager/config.json`, written with defaults on first run), Development, How `find` works, How `install` works, Notes and known limitations, Scan rules, Setup (+2 more)

### Community 6 - "types.ts"
Cohesion: 0.07
Nodes (36): ClaudeCodeAdapter, InstalledPluginsFile, latestGenerations(), pluginName(), CodexAdapter, checkSkillMd(), CursorAdapter, mdcProblems() (+28 more)

### Community 7 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, noUncheckedIndexedAccess, skipLibCheck (+4 more)

### Community 8 - "Build: Skill Manager — scout, inventory, and one-word install for AI agent skills"
Cohesion: 0.20
Nodes (9): Architecture (one core, two front ends), Build order, Build: Skill Manager — scout, inventory, and one-word install for AI agent skills, Install flow ("install" / "install 2"), Scout pipeline, Tool adapters, UI (widget), Why this exists (+1 more)

### Community 9 - "download.ts"
Cohesion: 0.15
Nodes (18): Budget, Copied, describeSource(), digestDir(), digestOf(), download(), finish(), fromGitHub() (+10 more)

### Community 10 - "install.ts"
Cohesion: 0.07
Nodes (61): createAdapters(), diffFiles(), Downloaded, newQuarantineDir(), sourceKey(), readJson(), GitHubOptions, cancelPending() (+53 more)

## Knowledge Gaps
- **85 isolated node(s):** `name`, `version`, `description`, `skills`, `test` (+80 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 120 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `cli/index.ts` to `scout.ts`, `install.ts`, `types.ts`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **Why does `find()` connect `scout.ts` to `scan.ts`, `cli/index.ts`, `install.ts`, `skill-manager`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **Why does `GitHub` connect `scout.ts` to `download.ts`, `install.ts`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `find()` (e.g. with `Commands` and `How `find` works`) actually correct?**
  _`find()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Are the 3 inferred relationships involving `install()` (e.g. with `Commands` and `How `install` works`) actually correct?**
  _`install()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `description` to the rest of the system?**
  _85 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `scout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06726606726606726 - nodes in this community are weakly interconnected._
# Graph Report - skill_manager  (2026-12-10)

## Corpus Check
- 28 files · ~14,086 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .example 1)

## Summary
- 262 nodes · 632 edges · 16 communities (9 shown, 7 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 10 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `988e618a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- skill_manager
- scout.ts
- package.json
- cli/index.ts
- CursorAdapter
- cursor.ts
- claude-code.ts
- compilerOptions
- Build: Skill Manager — scout, inventory, and one-word install for AI agent skills
- scout.test.ts
- state.ts
- types.ts
- ToolAdapter
- CodexAdapter
- core.test.ts
- Scope

## God Nodes (most connected - your core abstractions)
1. `find()` - 36 edges
2. `InstalledSkill` - 15 edges
3. `Env` - 15 edges
4. `ToolAdapter` - 14 edges
5. `ClaudeCodeAdapter` - 13 edges
6. `CodexAdapter` - 12 edges
7. `CursorAdapter` - 12 edges
8. `parseFrontmatter()` - 12 edges
9. `GitHub` - 12 edges
10. `queryTerms()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `Commands` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts
- `How `find` works` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts
- `Notes and known limitations` --references--> `find()`  [INFERRED]
  README.md → src/core/scout.ts
- `SkillGroup` --references--> `InstalledSkill`  [EXTRACTED]
  src/core/inventory.ts → src/core/types.ts
- `ClaudeCodeAdapter` --implements--> `ToolAdapter`  [EXTRACTED]
  src/core/adapters/claude-code.ts → src/core/types.ts

## Import Cycles
- None detected.

## Communities (16 total, 7 thin omitted)

### Community 1 - "scout.ts"
Cohesion: 0.06
Nodes (51): Commands, Config (`~/.skill-manager/config.json`, written with defaults on first run), Development, How `find` works, Notes and known limitations, Setup, skill-manager, Tool paths (verified on Windows 11, 2026-12-10) (+43 more)

### Community 2 - "package.json"
Cohesion: 0.06
Nodes (30): author, bin, skills, dependencies, @anthropic-ai/sdk, commander, tsx, yaml (+22 more)

### Community 3 - "cli/index.ts"
Cohesion: 0.15
Nodes (12): program, TOOL_IDS, groupSkills(), Inventory, SkillGroup, ToolInventory, defaultEnv(), tildify() (+4 more)

### Community 5 - "cursor.ts"
Cohesion: 0.29
Nodes (10): mdcProblems(), Frontmatter, parseFrontmatter(), skillMdProblems(), str(), exists(), linkTargetOf(), readSkillDir() (+2 more)

### Community 6 - "claude-code.ts"
Cohesion: 0.21
Nodes (8): ClaudeCodeAdapter, InstalledPluginsFile, latestGenerations(), pluginName(), isDir(), readSkillRoot(), subdirs(), InstalledSkill

### Community 7 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, noUncheckedIndexedAccess, skipLibCheck (+4 more)

### Community 8 - "Build: Skill Manager — scout, inventory, and one-word install for AI agent skills"
Cohesion: 0.20
Nodes (9): Architecture (one core, two front ends), Build order, Build: Skill Manager — scout, inventory, and one-word install for AI agent skills, Install flow ("install" / "install 2"), Scout pipeline, Tool adapters, UI (widget), Why this exists (+1 more)

### Community 9 - "scout.test.ts"
Cohesion: 0.11
Nodes (25): adjacent(), capPerRepo(), dedupe(), finalScore(), heuristicRelevance(), maintenanceScore(), preferOriginal(), qualityScore() (+17 more)

### Community 10 - "state.ts"
Cohesion: 0.21
Nodes (11): readJson(), GitHubOptions, stateDir(), Cache, LastSearch, lastSearchFile(), loadConfig(), loadLastSearch() (+3 more)

## Knowledge Gaps
- **60 isolated node(s):** `name`, `version`, `description`, `skills`, `test` (+55 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 87 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `package.json` to `scout.test.ts`, `core.test.ts`?**
  _High betweenness centrality (0.108) - this node is a cross-community bridge._
- **Why does `find()` connect `scout.ts` to `scout.test.ts`, `state.ts`, `cli/index.ts`, `core.test.ts`?**
  _High betweenness centrality (0.089) - this node is a cross-community bridge._
- **Why does `ToolAdapter` connect `ToolAdapter` to `CursorAdapter`, `cursor.ts`, `claude-code.ts`, `types.ts`, `CodexAdapter`, `core.test.ts`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `find()` (e.g. with `Commands` and `How `find` works`) actually correct?**
  _`find()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `description` to the rest of the system?**
  _60 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `scout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06398809523809523 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
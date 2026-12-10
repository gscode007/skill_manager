# Graph Report - skill_manager  (2026-12-10)

## Corpus Check
- 20 files · ~5,886 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .example 1)

## Summary
- 153 nodes · 305 edges · 9 communities (8 shown, 1 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `eac2a48c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- skill_manager
- skill-manager
- package.json
- core.test.ts
- codex.ts
- cursor.ts
- claude-code.ts
- compilerOptions
- Build: Skill Manager — scout, inventory, and one-word install for AI agent skills

## God Nodes (most connected - your core abstractions)
1. `ToolAdapter` - 14 edges
2. `ClaudeCodeAdapter` - 13 edges
3. `CodexAdapter` - 12 edges
4. `CursorAdapter` - 12 edges
5. `InstalledSkill` - 12 edges
6. `Env` - 11 edges
7. `compilerOptions` - 11 edges
8. `parseFrontmatter()` - 9 edges
9. `Build: Skill Manager — scout, inventory, and one-word install for AI agent skills` - 9 edges
10. `isDir()` - 8 edges

## Surprising Connections (you probably didn't know these)
- `ClaudeCodeAdapter` --implements--> `ToolAdapter`  [EXTRACTED]
  src/core/adapters/claude-code.ts → src/core/types.ts
- `createAdapters()` --calls--> `ClaudeCodeAdapter`  [EXTRACTED]
  src/core/adapters/index.ts → src/core/adapters/claude-code.ts
- `createAdapters()` --calls--> `CodexAdapter`  [EXTRACTED]
  src/core/adapters/index.ts → src/core/adapters/codex.ts
- `createAdapters()` --calls--> `CursorAdapter`  [EXTRACTED]
  src/core/adapters/index.ts → src/core/adapters/cursor.ts
- `ToolInventory` --references--> `InstalledSkill`  [EXTRACTED]
  src/core/inventory.ts → src/core/types.ts

## Import Cycles
- None detected.

## Communities (9 total, 1 thin omitted)

### Community 1 - "skill-manager"
Cohesion: 0.29
Nodes (6): Commands, Development, Notes and known limitations, Setup, skill-manager, Tool paths (verified on Windows 11, 2026-12-10)

### Community 2 - "package.json"
Cohesion: 0.07
Nodes (27): author, bin, skills, dependencies, commander, tsx, yaml, description (+19 more)

### Community 3 - "core.test.ts"
Cohesion: 0.15
Nodes (14): commander, program, createAdapters(), TOOL_IDS, getInventory(), groupSkills(), Inventory, ToolInventory (+6 more)

### Community 4 - "codex.ts"
Cohesion: 0.11
Nodes (6): CodexAdapter, CursorAdapter, assertSafeName(), Scope, SkillCandidate, ToolAdapter

### Community 5 - "cursor.ts"
Cohesion: 0.21
Nodes (11): checkSkillMd(), mdcProblems(), Frontmatter, parseFrontmatter(), skillMdProblems(), str(), exists(), linkTargetOf() (+3 more)

### Community 6 - "claude-code.ts"
Cohesion: 0.18
Nodes (10): ClaudeCodeAdapter, InstalledPluginsFile, latestGenerations(), pluginName(), isDir(), readJson(), readSkillRoot(), subdirs() (+2 more)

### Community 7 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, allowImportingTsExtensions, esModuleInterop, module, moduleResolution, noEmit, noUncheckedIndexedAccess, skipLibCheck (+4 more)

### Community 8 - "Build: Skill Manager — scout, inventory, and one-word install for AI agent skills"
Cohesion: 0.20
Nodes (9): Architecture (one core, two front ends), Build order, Build: Skill Manager — scout, inventory, and one-word install for AI agent skills, Install flow ("install" / "install 2"), Scout pipeline, Tool adapters, UI (widget), Why this exists (+1 more)

## Knowledge Gaps
- **51 isolated node(s):** `name`, `version`, `description`, `skills`, `test` (+46 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 70 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `package.json` to `core.test.ts`?**
  _High betweenness centrality (0.114) - this node is a cross-community bridge._
- **Why does `ToolAdapter` connect `codex.ts` to `core.test.ts`, `cursor.ts`, `claude-code.ts`?**
  _High betweenness centrality (0.068) - this node is a cross-community bridge._
- **Why does `ClaudeCodeAdapter` connect `claude-code.ts` to `core.test.ts`, `codex.ts`, `cursor.ts`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **What connects `name`, `version`, `description` to the rest of the system?**
  _51 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06896551724137931 - nodes in this community are weakly interconnected._
- **Should `codex.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11231884057971014 - nodes in this community are weakly interconnected._
export type ToolId = "claude-code" | "codex" | "cursor";
export type Scope = "global" | "project";

/** Where an installed skill came from, as far as the tool's own layout tells us. */
export type SkillOrigin =
  | "user" // a folder the user (or this tool) manages directly
  | "plugin" // shipped inside a Claude Code plugin; managed by the plugin system
  | "system"; // bundled with the tool itself (e.g. Codex's .system skills)

export type SkillFormat = "skill-md" | "cursor-mdc";

export interface InstalledSkill {
  name: string;
  description: string;
  tool: ToolId;
  scope: Scope;
  origin: SkillOrigin;
  format: SkillFormat;
  /** Folder for skill-md skills, file for cursor-mdc rules. */
  path: string;
  /** Resolved path when `path` is a symlink/junction (e.g. ~/.claude/skills/x -> ~/.agents/skills/x). */
  linkTarget?: string;
  /** Root directory the skill was found under, for grouping. */
  root: string;
  /** Plugin name for origin "plugin". */
  plugin?: string;
  /** True when this tool must not modify it (plugin / system skills). */
  readOnly: boolean;
  /** Frontmatter problems, if any. Empty when well-formed. */
  problems: string[];
}

/** A skill found by scouting. */
export interface SkillCandidate {
  name: string;
  format: SkillFormat;
  /** owner/repo */
  repo: string;
  /** Skill folder (skill-md) or rule file (cursor-mdc), relative to the repo root. "" = repo root. */
  pathInRepo: string;
  /** Branch/ref the content was read from ("HEAD" = default branch). */
  ref: string;
}

export interface RepoMeta {
  repo: string;
  stars: number;
  pushedAt: string;
  openIssues: number;
  fork: boolean;
  archived: boolean;
  description: string;
}

/** A candidate after its SKILL.md (or .mdc) has been fetched and scored. */
export interface ScoredCandidate extends SkillCandidate {
  description: string;
  /** Frontmatter + first ~60 body lines. */
  excerpt: string;
  contentHash: string;
  wellFormed: boolean;
  sources: string[];
  tools: ToolId[];
  url: string;
  meta?: RepoMeta;
  relevance: number;
  maintenance: number;
  quality: number;
  score: number;
  why: string;
  /** Same name or same content already installed. */
  installed?: { as: string; tool: ToolId; sameContent: boolean };
  /** Installed by this tool from the same repo/path, and upstream changed. */
  upgrade?: boolean;
}

export interface CheckResult {
  ok: boolean;
  problems: string[];
}

export interface ToolAdapter {
  id: ToolId;
  label: string;
  detect(): Promise<boolean>;
  listInstalled(): Promise<InstalledSkill[]>;
  installDir(scope: Scope, name: string): string;
  accepts(candidate: SkillCandidate): boolean;
  postInstallCheck(path: string): Promise<CheckResult>;
  /** Human notes for `list` (e.g. "no file-based global location"). */
  notes(): string[];
}

/** Locations adapters resolve against; injectable so tests never touch the real home dir. */
export interface Env {
  home: string;
  projectDir: string;
  codexHome?: string;
  localAppData?: string;
}

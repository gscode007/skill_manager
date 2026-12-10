import type { Env, ToolAdapter, ToolId } from "../types.ts";
import { ClaudeCodeAdapter } from "./claude-code.ts";
import { CodexAdapter } from "./codex.ts";
import { CursorAdapter } from "./cursor.ts";

/** Adding a tool = one new adapter file + one line here. */
export function createAdapters(env: Env): ToolAdapter[] {
  return [new ClaudeCodeAdapter(env), new CodexAdapter(env), new CursorAdapter(env)];
}

export const TOOL_IDS: ToolId[] = ["claude-code", "codex", "cursor"];

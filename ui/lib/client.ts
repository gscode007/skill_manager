// Browser-side helpers. Types come from the core as type-only imports, so no server code reaches the bundle.
export type { FindResult } from "../../src/core/scout.ts";
export type { TrendingResult } from "../../src/core/trending.ts";
export type { PreviewResult } from "../../src/core/install.ts";
export type { CleanupReport, CleanupSkill, DuplicateGroup } from "../../src/core/cleanup.ts";
export type { InstallOutcome, ScanResult, UpdateOutcome, UninstallOutcome, Finding } from "../../src/core/install.ts";
export type { ScoredCandidate, ToolId } from "../../src/core/types.ts";

export interface Status {
  projectDir: string;
  ai: { on: boolean; model: string; host: string; reason: string };
  githubSignedIn: boolean;
}

export interface GitHubState {
  signedIn: boolean;
  user?: string;
  source?: "gh" | "env" | "app";
  login: { state: "idle" | "starting" | "waiting" | "done" | "failed" | "cancelled"; code?: string; url?: string; message?: string };
}

export interface InstalledRow {
  name: string;
  description: string;
  tool: import("../../src/core/types.ts").ToolId;
  scope: "global" | "project";
  origin: "user" | "plugin" | "system";
  plugin?: string;
  readOnly: boolean;
  problems: string[];
  path: string;
  linked: boolean;
  managed: boolean;
  source?: string;
  sha?: string;
}

export interface InstalledData {
  projectDir: string;
  tools: { tool: InstalledRow["tool"]; label: string; detected: boolean; notes: string[]; skills: InstalledRow[] }[];
}

const HEADERS = { "content-type": "application/json", "x-skills-ui": "1" };

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `${res.status}`);
  return data;
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: HEADERS, body: JSON.stringify(body) });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `${res.status}`);
  return data;
}

/** POST, then read the NDJSON stream: progress lines go to onProgress, the result is returned, an error event throws. */
export async function postStream<T>(url: string, body: unknown, onProgress: (m: string) => void): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: HEADERS, body: JSON.stringify(body) });
  if (!res.ok || !res.body) {
    let msg = `${res.status}`;
    try {
      msg = ((await res.json()) as { error?: string }).error ?? msg;
    } catch {
      // not JSON
    }
    throw new Error(msg);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  let result: { ok: true; data: T } | { ok: false; message: string } | undefined;
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += value;
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const e = JSON.parse(line) as { type: string; message?: string; data?: T };
      if (e.type === "progress") onProgress(e.message ?? "");
      else if (e.type === "result") result = { ok: true, data: e.data as T };
      else if (e.type === "error") result = { ok: false, message: e.message ?? "failed" };
    }
    if (done) break;
  }
  if (!result) throw new Error("the server closed the connection before finishing");
  if (!result.ok) throw new Error(result.message);
  return result.data;
}

export const TOOL_LABEL: Record<string, string> = { "claude-code": "Claude Code", codex: "Codex", cursor: "Cursor" };

export function ago(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days < 1) return "today";
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${(days / 365).toFixed(1)}y ago`;
}

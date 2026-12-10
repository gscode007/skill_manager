import os from "node:os";
import path from "node:path";
import type { Env } from "./types.ts";

export function defaultEnv(projectDir: string = process.cwd()): Env {
  return {
    home: os.homedir(),
    projectDir: path.resolve(projectDir),
    codexHome: process.env.CODEX_HOME || undefined,
    localAppData: process.env.LOCALAPPDATA || undefined,
  };
}

/** State dir for this tool: ~/.skill-manager (override with SKILL_MANAGER_HOME). */
export function stateDir(env: Env): string {
  return process.env.SKILL_MANAGER_HOME || path.join(env.home, ".skill-manager");
}

/** Show a path with the home dir collapsed to ~, using forward slashes. */
export function tildify(p: string, home: string): string {
  const norm = (s: string) => s.replace(/\\/g, "/");
  const np = norm(p);
  const nh = norm(home).replace(/\/$/, "");
  return np.toLowerCase().startsWith(nh.toLowerCase() + "/") || np.toLowerCase() === nh.toLowerCase()
    ? "~" + np.slice(nh.length)
    : np;
}

/** Reject skill names that could escape the install dir or break on Windows. */
export function assertSafeName(name: string): void {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(name) || name.includes("..")) {
    throw new Error(`unsafe skill name: ${JSON.stringify(name)}`);
  }
}

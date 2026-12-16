import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, promises as fs } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const UI_DIR = path.join(ROOT, "ui");
const BUILD_ID = path.join(UI_DIR, ".next", "BUILD_ID");
const HOST = "127.0.0.1";

export interface UiOptions {
  port: number;
  projectDir: string;
  open: boolean;
  rebuild: boolean;
  say: (m: string) => void;
}

/** `skills ui`: build the widget if needed, serve it on 127.0.0.1 only, and open it in its own app window. */
export async function runUi(o: UiOptions): Promise<void> {
  const url = `http://${HOST}:${o.port}`;
  let running = await probe(url);
  if (running.kind === "ours") {
    // A server started before the last build hands out pages whose script files are gone, so they fail to load.
    if (!o.rebuild && !(await needsBuild()) && !(await builtAfter(running.startedAt))) {
      o.say(`The widget is already running at ${url}.`);
      if (o.open) openAppWindow(url, o.say);
      return;
    }
    o.say("the running widget server is older than the widget's code; restarting it…");
    await stopServer(url);
    running = await probe(url);
    if (running.kind === "ours") throw new Error(`couldn't stop the old widget server on port ${o.port}; close the terminal running \`skills ui\` and try again`);
  }
  if (running.kind === "other") throw new Error(`port ${o.port} is in use by something else; pick another with --port`);

  await ensureBuilt(o.rebuild, o.say);

  o.say(`starting ${url} (local only)…`);
  const server = startNext(["start", UI_DIR, "-H", HOST, "-p", String(o.port)], o.projectDir);
  const stop = () => {
    if (server.exitCode === null) server.kill();
  };
  process.on("SIGINT", () => {
    stop();
    process.exit(0);
  });
  process.on("exit", stop);

  const ready = await waitUntilUp(url, 60_000, server);
  if (!ready) {
    stop();
    throw new Error("the widget server didn't start within a minute");
  }
  o.say(`Skills widget: ${url}  (project: ${o.projectDir}). Press Ctrl+C to stop.`);
  if (o.open) openAppWindow(url, o.say);
  await new Promise<void>((resolve) => server.on("exit", () => resolve()));
}

/** Build the widget when there's no build yet or the code changed since (or always, with rebuild). */
export async function ensureBuilt(rebuild: boolean, say: (m: string) => void): Promise<void> {
  if (rebuild || (await needsBuild())) {
    say("building the widget (first run or code changed; about a minute)…");
    await buildNext();
  }
}

// ---------------------------------------------------------------------------

type Probe = { kind: "free" } | { kind: "other" } | { kind: "ours"; startedAt: number };

async function probe(url: string): Promise<Probe> {
  let res: Response;
  try {
    res = await fetch(`${url}/api/status`, { signal: AbortSignal.timeout(1500) });
  } catch {
    return { kind: "free" };
  }
  const body = (await res.json().catch(() => ({}))) as { app?: string; startedAt?: number };
  // Servers from before startedAt existed count as started at 0, so they're always treated as stale.
  return body.app === "skill-manager" ? { kind: "ours", startedAt: body.startedAt ?? 0 } : { kind: "other" };
}

/** True if the build on disk is newer than a server that started at startedAt. */
async function builtAfter(startedAt: number): Promise<boolean> {
  if (process.env.SKILLS_PREBUILT === "1") return false;
  if (!existsSync(BUILD_ID)) return true;
  return (await fs.stat(BUILD_ID)).mtimeMs > startedAt;
}

/** Ask a running widget server to exit, and wait (up to 10s) for the port to free up. */
async function stopServer(url: string): Promise<void> {
  try {
    await fetch(`${url}/api/shutdown`, { method: "POST", headers: { "x-skills-ui": "1" }, signal: AbortSignal.timeout(3000) });
  } catch {
    // it may close the connection as it exits
  }
  const until = Date.now() + 10_000;
  while (Date.now() < until && (await probe(url)).kind === "ours") await new Promise((r) => setTimeout(r, 300));
}

async function waitUntilUp(url: string, ms: number, server: ChildProcess): Promise<boolean> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (server.exitCode !== null) return false;
    if ((await probe(url)).kind === "ours") return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

/**
 * Rebuild when there's no build yet, or any UI or core source is newer than it.
 * Never inside the packaged desktop app (SKILLS_PREBUILT=1): it ships its build, and file times there say nothing.
 */
async function needsBuild(): Promise<boolean> {
  if (process.env.SKILLS_PREBUILT === "1") return false;
  if (!existsSync(BUILD_ID)) return true;
  const built = (await fs.stat(BUILD_ID)).mtimeMs;
  const newest = Math.max(
    await newestMtime(UI_DIR, (p) => !/[\\/](\.next|node_modules)([\\/]|$)/.test(p) && !p.endsWith("next-env.d.ts") && !p.endsWith(".tsbuildinfo")),
    await newestMtime(path.join(ROOT, "src", "core"), () => true),
    (await fs.stat(path.join(ROOT, "package.json"))).mtimeMs,
  );
  return newest > built;
}

async function newestMtime(dir: string, keep: (p: string) => boolean): Promise<number> {
  let newest = 0;
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (!keep(p)) continue;
    if (e.isDirectory()) newest = Math.max(newest, await newestMtime(p, keep));
    else if (e.isFile()) newest = Math.max(newest, (await fs.stat(p)).mtimeMs);
  }
  return newest;
}

function nextBin(): string {
  return createRequire(path.join(ROOT, "package.json")).resolve("next/dist/bin/next");
}

function startNext(args: string[], projectDir: string): ChildProcess {
  return spawn(process.execPath, [nextBin(), ...args], {
    cwd: ROOT,
    env: { ...process.env, SKILLS_PROJECT_DIR: projectDir, NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "production" },
    stdio: ["ignore", "ignore", "inherit"],
  });
}

function buildNext(): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [nextBin(), "build", UI_DIR], {
      cwd: ROOT,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "production" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    child.stdout?.on("data", (d) => (out += String(d)));
    child.stderr?.on("data", (d) => (out += String(d)));
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`building the widget failed (next build exited ${code}):\n${out.slice(-4000)}`))));
  });
}

// ---------------------------------------------------------------------------
// app window: Edge, then Chrome, in --app mode; otherwise the default browser

function browserCandidates(): string[] {
  if (process.platform === "win32") {
    const bases = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter((b): b is string => !!b);
    return [
      ...bases.map((b) => path.join(b, "Microsoft", "Edge", "Application", "msedge.exe")),
      ...bases.map((b) => path.join(b, "Google", "Chrome", "Application", "chrome.exe")),
    ];
  }
  if (process.platform === "darwin") {
    // Chrome and Edge can also be installed per user, in ~/Applications.
    const apps = ["/Applications", path.join(homedir(), "Applications")];
    const bundles = ["Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "Google Chrome.app/Contents/MacOS/Google Chrome", "Chromium.app/Contents/MacOS/Chromium", "Brave Browser.app/Contents/MacOS/Brave Browser"];
    return bundles.flatMap((b) => apps.map((a) => path.join(a, b)));
  }
  return ["/usr/bin/microsoft-edge", "/usr/bin/microsoft-edge-stable", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
}

export function openAppWindow(url: string, say: (m: string) => void): void {
  const exe = browserCandidates().find((p) => existsSync(p));
  if (exe) {
    spawn(exe, [`--app=${url}`, "--window-size=460,780"], { detached: true, stdio: "ignore" }).unref();
    say(`opened in ${path.basename(exe).replace(/\.exe$/i, "")} app mode`);
    return;
  }
  if (process.platform === "win32") spawn("cmd", ["/c", "start", '""', url], { detached: true, stdio: "ignore", windowsVerbatimArguments: true }).unref();
  else spawn(process.platform === "darwin" ? "open" : "xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
  say("no Edge or Chrome found; opened in your default browser");
}

import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, promises as fs } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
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
  const running = await probe(url);
  if (running === "ours") {
    o.say(`The widget is already running at ${url}.`);
    if (o.open) openAppWindow(url, o.say);
    return;
  }
  if (running === "other") throw new Error(`port ${o.port} is in use by something else; pick another with --port`);

  if (o.rebuild || (await needsBuild())) {
    o.say("building the widget (first run or code changed; about a minute)…");
    await buildNext();
  }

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

// ---------------------------------------------------------------------------

async function probe(url: string): Promise<"ours" | "other" | "free"> {
  let res: Response;
  try {
    res = await fetch(`${url}/api/status`, { signal: AbortSignal.timeout(1500) });
  } catch {
    return "free";
  }
  const body = (await res.json().catch(() => ({}))) as { app?: string };
  return body.app === "skill-manager" ? "ours" : "other";
}

async function waitUntilUp(url: string, ms: number, server: ChildProcess): Promise<boolean> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (server.exitCode !== null) return false;
    if ((await probe(url)) === "ours") return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

/** Rebuild when there's no build yet, or any UI or core source is newer than it. */
async function needsBuild(): Promise<boolean> {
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
    return ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"];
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

import { execFile, spawn, type ChildProcess } from "node:child_process";
import type { TokenSource } from "../../src/core/github.ts";
import { deleteStoredToken, pollForToken, requestDeviceCode, saveStoredToken, type PollResult } from "../../src/core/githubAuth.ts";

/**
 * GitHub sign-in through the gh CLI's device flow (`gh auth login --web`).
 * gh asks GitHub for a one-time code, we show it in the widget, the user approves it on github.com,
 * and gh stores the token in its own credential store. The token never passes through this server or the browser.
 */

export type LoginState = "idle" | "starting" | "waiting" | "done" | "failed" | "cancelled";

export interface LoginSnapshot {
  state: LoginState;
  code?: string;
  url?: string;
  message?: string;
}

interface Session extends LoginSnapshot {
  proc?: ChildProcess;
  timer?: NodeJS.Timeout;
}

/** Device codes expire after 15 minutes; stop waiting just after that. */
const LOGIN_TIMEOUT_MS = 16 * 60_000;

// Kept on globalThis so Next's dev reloads don't lose a login that is in progress.
const g = globalThis as typeof globalThis & { __ghLogin?: Session };
const session = (): Session => (g.__ghLogin ??= { state: "idle" });

export function loginSnapshot(): LoginSnapshot {
  const { state, code, url, message } = session();
  return { state, code, url, message };
}

/** Start gh's device flow and resolve once the one-time code is known (or gh failed). */
export async function startLogin(): Promise<LoginSnapshot> {
  const s = session();
  if (s.state === "starting" || s.state === "waiting") return loginSnapshot();
  // No gh on this machine (common on a Mac without Homebrew): run GitHub's device flow ourselves.
  if (!(await ghInstalled())) return startDeviceLogin();

  const proc = spawn("gh", ["auth", "login", "--hostname", "github.com", "--git-protocol", "https", "--web", "--skip-ssh-key"], {
    windowsHide: true,
    // Don't let gh pop a browser on its own: the widget shows the code first, then opens the page.
    env: { ...process.env, GH_BROWSER: "none", BROWSER: "none" },
  });
  const cur: Session = { state: "starting", proc };
  g.__ghLogin = cur;

  let out = "";
  const onData = (d: Buffer) => {
    out += String(d);
    if (cur.state !== "starting") return;
    const code = /\b([A-Z0-9]{4}-[A-Z0-9]{4})\b/.exec(out)?.[1];
    if (code) {
      cur.state = "waiting";
      cur.code = code;
      cur.url = /https:\/\/github\.com\/login\/device\S*/.exec(out)?.[0] ?? "https://github.com/login/device";
    }
  };
  proc.stdout?.on("data", onData);
  proc.stderr?.on("data", onData);

  proc.on("error", (e: NodeJS.ErrnoException) => {
    clearTimeout(cur.timer);
    cur.state = "failed";
    cur.message = e.code === "ENOENT" ? "The GitHub CLI (gh) isn't installed. Install it from https://cli.github.com, then try again." : e.message;
  });
  proc.on("exit", (code) => {
    clearTimeout(cur.timer);
    cur.proc = undefined;
    if (cur.state === "cancelled" || cur.state === "failed") return;
    if (code === 0) {
      const who = /Logged in as (\S+)/.exec(out)?.[1];
      cur.state = "done";
      cur.message = who ? `Signed in as ${who}.` : "Signed in.";
    } else {
      cur.state = "failed";
      cur.message = lastLine(out) || `gh exited with code ${code}`;
    }
  });
  cur.timer = setTimeout(() => {
    if (cur.state === "waiting" || cur.state === "starting") {
      cur.state = "failed";
      cur.message = "The code expired before it was approved. Start again to get a new one.";
      cur.proc?.kill();
    }
  }, LOGIN_TIMEOUT_MS);

  // Wait up to 20s for gh to print the code.
  for (let i = 0; i < 80 && cur.state === "starting"; i++) await new Promise((r) => setTimeout(r, 250));
  if (cur.state === "starting") {
    cur.state = "failed";
    cur.message = lastLine(out) || "gh didn't return a sign-in code. Check your connection and try again.";
    cur.proc?.kill();
  }
  return loginSnapshot();
}

export function cancelLogin(): LoginSnapshot {
  const s = session();
  if (s.state === "starting" || s.state === "waiting") {
    s.state = "cancelled";
    s.message = "Sign-in cancelled.";
    clearTimeout(s.timer);
    s.proc?.kill();
  }
  return loginSnapshot();
}

function ghInstalled(): Promise<boolean> {
  return new Promise((resolve) => execFile("gh", ["--version"], { timeout: 5000, windowsHide: true }, (err) => resolve(!err)));
}

/**
 * The same sign-in without gh: ask GitHub for a code, show it, and poll until it's approved (githubAuth.ts).
 * The token is saved to ~/.skill-manager/github-token and never reaches the browser.
 */
async function startDeviceLogin(): Promise<LoginSnapshot> {
  const cur: Session = { state: "starting" };
  g.__ghLogin = cur;
  let code;
  try {
    code = await requestDeviceCode();
  } catch (e) {
    cur.state = "failed";
    cur.message = e instanceof Error ? e.message : String(e);
    return loginSnapshot();
  }
  cur.state = "waiting";
  cur.code = code.userCode;
  cur.url = code.verificationUri;

  const deadline = Date.now() + code.expiresIn * 1000;
  let interval = code.interval;
  const live = () => g.__ghLogin === cur && cur.state === "waiting";
  const tick = async () => {
    if (!live()) return;
    if (Date.now() > deadline) {
      cur.state = "failed";
      cur.message = "The code expired before it was approved. Start again to get a new one.";
      return;
    }
    let r: PollResult;
    try {
      r = await pollForToken(code.deviceCode);
    } catch {
      r = { kind: "pending" }; // a network blip: try again next tick
    }
    if (!live()) return;
    if (r.kind === "token") {
      await saveStoredToken(r.token);
      const who = await githubUser(r.token);
      cur.state = "done";
      cur.message = who ? `Signed in as ${who}.` : "Signed in.";
      return;
    }
    if (r.kind === "failed") {
      cur.state = "failed";
      cur.message = r.message;
      return;
    }
    if (r.kind === "slow_down") interval = r.interval;
    cur.timer = setTimeout(() => void tick(), interval * 1000);
  };
  cur.timer = setTimeout(() => void tick(), interval * 1000);
  return loginSnapshot();
}

/** Sign out: delete the widget's own saved token, or `gh auth logout` (revokes gh's token and removes it locally). */
export async function logout(source: TokenSource | undefined): Promise<void> {
  g.__ghLogin = { state: "idle" };
  if (source === "app") {
    await deleteStoredToken();
    return;
  }
  return new Promise((resolve, reject) => {
    execFile("gh", ["auth", "logout", "--hostname", "github.com"], { timeout: 20_000, windowsHide: true }, (err, stdout, stderr) => {
      if (err) reject(new Error(lastLine(String(stderr) + String(stdout)) || err.message));
      else resolve();
    });
  });
}

/** The signed-in account's login name, asked of GitHub with the token. undefined if it can't be told. */
export async function githubUser(token: string): Promise<string | undefined> {
  try {
    const res = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "skill-manager" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return undefined;
    return ((await res.json()) as { login?: string }).login;
  } catch {
    return undefined;
  }
}

function lastLine(s: string): string {
  return (
    s
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .pop() ?? ""
  );
}

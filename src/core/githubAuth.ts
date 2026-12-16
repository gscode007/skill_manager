import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * GitHub sign-in without the gh CLI: GitHub's OAuth device flow, run by this app.
 * The user approves a one-time code on github.com; we get a token with no scopes (read-only access to public data,
 * which is all search needs) and keep it in ~/.skill-manager/github-token, readable only by this user.
 *
 * The client ID identifies skill-manager's OAuth App to GitHub. It is public by design (device flow has no secret).
 * Set SKILLS_GITHUB_CLIENT_ID to use another OAuth App.
 */
export const GITHUB_CLIENT_ID = process.env.SKILLS_GITHUB_CLIENT_ID || "";

const DEVICE_CODE_URL = "https://github.com/login/device/code";
const TOKEN_URL = "https://github.com/login/oauth/access_token";

function tokenFile(): string {
  const dir = process.env.SKILL_MANAGER_HOME || path.join(os.homedir(), ".skill-manager");
  return path.join(dir, "github-token");
}

/** The token saved by a device-flow sign-in, if any. */
export async function readStoredToken(): Promise<string | undefined> {
  try {
    const t = (await fs.readFile(tokenFile(), "utf8")).trim();
    return t || undefined;
  } catch {
    return undefined;
  }
}

export async function saveStoredToken(token: string): Promise<void> {
  const file = tokenFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, token + "\n", { mode: 0o600 });
  await fs.chmod(file, 0o600).catch(() => {}); // in case it already existed with wider permissions
}

export async function deleteStoredToken(): Promise<boolean> {
  try {
    await fs.unlink(tokenFile());
    return true;
  } catch {
    return false;
  }
}

export interface DeviceCode {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

async function post(url: string, body: Record<string, string>, f: typeof fetch): Promise<Record<string, unknown>> {
  const res = await f(url, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "skill-manager" },
    body: new URLSearchParams(body).toString(),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok && !json.error) throw new Error(`GitHub answered ${res.status}`);
  return json;
}

/** Step 1: ask GitHub for a one-time code for the user to approve. */
export async function requestDeviceCode(clientId = GITHUB_CLIENT_ID, f: typeof fetch = fetch): Promise<DeviceCode> {
  if (!clientId) throw new Error("GitHub sign-in isn't set up in this build (no OAuth client ID). Install the GitHub CLI (gh) or set GH_TOKEN instead.");
  const r = await post(DEVICE_CODE_URL, { client_id: clientId, scope: "" }, f);
  if (r.error) throw new Error(String(r.error_description ?? r.error));
  return {
    deviceCode: String(r.device_code),
    userCode: String(r.user_code),
    verificationUri: String(r.verification_uri ?? "https://github.com/login/device"),
    expiresIn: Number(r.expires_in ?? 900),
    interval: Number(r.interval ?? 5),
  };
}

export type PollResult = { kind: "token"; token: string } | { kind: "pending" } | { kind: "slow_down"; interval: number } | { kind: "failed"; message: string };

/** Step 2, repeated every `interval` seconds: has the user approved the code yet? */
export async function pollForToken(deviceCode: string, clientId = GITHUB_CLIENT_ID, f: typeof fetch = fetch): Promise<PollResult> {
  const r = await post(TOKEN_URL, { client_id: clientId, device_code: deviceCode, grant_type: "urn:ietf:params:oauth:grant-type:device_code" }, f);
  if (typeof r.access_token === "string" && r.access_token) return { kind: "token", token: r.access_token };
  switch (r.error) {
    case "authorization_pending":
      return { kind: "pending" };
    case "slow_down":
      return { kind: "slow_down", interval: Number(r.interval ?? 10) };
    case "expired_token":
      return { kind: "failed", message: "The code expired before it was approved. Start again to get a new one." };
    case "access_denied":
      return { kind: "failed", message: "Sign-in was cancelled on GitHub." };
    default:
      return { kind: "failed", message: String(r.error_description ?? r.error ?? "GitHub didn't return a token.") };
  }
}

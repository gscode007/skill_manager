import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deleteStoredToken, pollForToken, readStoredToken, requestDeviceCode, saveStoredToken } from "../src/core/githubAuth.ts";

/** A fetch that answers each call with the next JSON body, and records what was sent. */
function fakeFetch(...bodies: object[]) {
  const sent: { url: string; body: string }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: String(init.body) });
    return new Response(JSON.stringify(bodies.shift() ?? {}), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { f, sent };
}

describe("GitHub device-flow sign-in", () => {
  let dir: string;
  const old = process.env.SKILL_MANAGER_HOME;
  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "skills-auth-"));
    process.env.SKILL_MANAGER_HOME = dir;
  });
  afterEach(async () => {
    if (old === undefined) delete process.env.SKILL_MANAGER_HOME;
    else process.env.SKILL_MANAGER_HOME = old;
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("asks for a code with no scopes", async () => {
    const { f, sent } = fakeFetch({ device_code: "dc", user_code: "ABCD-1234", verification_uri: "https://github.com/login/device", expires_in: 900, interval: 5 });
    const c = await requestDeviceCode("client-1", f);
    expect(c).toEqual({ deviceCode: "dc", userCode: "ABCD-1234", verificationUri: "https://github.com/login/device", expiresIn: 900, interval: 5 });
    expect(sent[0]?.url).toBe("https://github.com/login/device/code");
    expect(new URLSearchParams(sent[0]?.body).get("scope")).toBe("");
    expect(new URLSearchParams(sent[0]?.body).get("client_id")).toBe("client-1");
  });

  it("refuses to start without a client ID", async () => {
    await expect(requestDeviceCode("", fakeFetch().f)).rejects.toThrow(/isn't set up/);
  });

  it("maps GitHub's poll answers", async () => {
    const { f } = fakeFetch({ error: "authorization_pending" }, { error: "slow_down", interval: 10 }, { error: "access_denied" }, { error: "expired_token" }, { access_token: "gho_x" });
    expect(await pollForToken("dc", "c", f)).toEqual({ kind: "pending" });
    expect(await pollForToken("dc", "c", f)).toEqual({ kind: "slow_down", interval: 10 });
    expect((await pollForToken("dc", "c", f)).kind).toBe("failed");
    expect(await pollForToken("dc", "c", f)).toMatchObject({ kind: "failed", message: expect.stringMatching(/expired/) });
    expect(await pollForToken("dc", "c", f)).toEqual({ kind: "token", token: "gho_x" });
  });

  it("saves, reads and deletes the token", async () => {
    expect(await readStoredToken()).toBeUndefined();
    await saveStoredToken("gho_secret");
    expect(await readStoredToken()).toBe("gho_secret");
    if (process.platform !== "win32") expect((await fs.stat(path.join(dir, "github-token"))).mode & 0o777).toBe(0o600);
    expect(await deleteStoredToken()).toBe(true);
    expect(await readStoredToken()).toBeUndefined();
  });
});

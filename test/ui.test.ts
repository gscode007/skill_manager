import { describe, expect, it } from "vitest";
import { pickTool } from "../src/core/install.ts";
import type { ToolAdapter, ToolId } from "../src/core/types.ts";
import { guard } from "../ui/lib/server.ts";

function req(headers: Record<string, string>): Request {
  return new Request("http://127.0.0.1:4422/api/install", { method: "POST", headers });
}

describe("widget API guard", () => {
  const ok = { host: "127.0.0.1:4422", "x-skills-ui": "1", origin: "http://127.0.0.1:4422" };

  it("lets the widget's own requests through", () => {
    expect(guard(req(ok), true)).toBeUndefined();
    expect(guard(req({ host: "localhost:4422", "x-skills-ui": "1" }), true)).toBeUndefined();
  });

  it("refuses a non-loopback Host (DNS rebinding)", () => {
    expect(guard(req({ ...ok, host: "evil.example:4422", origin: "http://evil.example:4422" }), true)?.status).toBe(403);
    expect(guard(req({ host: "evil.example" }), false)?.status).toBe(403);
  });

  it("refuses changes without the widget header (plain cross-site form posts)", () => {
    expect(guard(req({ host: "127.0.0.1:4422" }), true)?.status).toBe(403);
  });

  it("refuses changes from another origin even with the header", () => {
    expect(guard(req({ ...ok, origin: "https://evil.example" }), true)?.status).toBe(403);
    expect(guard(req({ ...ok, origin: "http://127.0.0.1:9999" }), true)?.status).toBe(403);
    expect(guard(req({ ...ok, origin: "null" }), true)?.status).toBe(403);
  });

  it("allows reads without the header", () => {
    expect(guard(req({ host: "127.0.0.1:4422" }), false)).toBeUndefined();
  });
});

describe("pickTool", () => {
  const fake = (id: ToolId): ToolAdapter => ({
    id,
    label: id,
    detect: async () => true,
    listInstalled: async () => [],
    installDir: () => "",
    accepts: (c) => c.format === "skill-md",
    postInstallCheck: async () => ({ ok: true, problems: [] }),
    notes: () => [],
  });
  const both = [fake("claude-code"), fake("codex")];

  it("prefers Claude Code by default (skill mode)", async () => {
    const r = await pickTool(both, "skill-md");
    expect("id" in r && r.id).toBe("claude-code");
  });

  it("asks when preferTool is null (the widget)", async () => {
    const r = await pickTool(both, "skill-md", undefined, null);
    expect("choices" in r && r.choices).toEqual(["claude-code", "codex"]);
  });

  it("doesn't ask when only one tool fits", async () => {
    const r = await pickTool([fake("codex")], "skill-md", undefined, null);
    expect("id" in r && r.id).toBe("codex");
  });
});

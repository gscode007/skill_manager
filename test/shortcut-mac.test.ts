import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { icnsFromPng, MAC_BUNDLE_ID, removeMacApp, writeMacApp } from "../src/cli/shortcut-mac.ts";

describe("macOS Skills.app", () => {
  let dir: string;
  let png: string;
  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "skills-mac-"));
    png = path.join(dir, "icon.png");
    await fs.writeFile(png, Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]));
  });
  afterEach(() => fs.rm(dir, { recursive: true, force: true }));

  const opts = () => ({ appsDir: path.join(dir, "Applications"), node: "/usr/local/bin/node", skillsJs: "/Users/me/skill_manager/bin/skills.js", projectDir: "/Users/me/it's here", iconPng: png });

  it("writes a bundle whose launcher starts `skills ui` in the background", async () => {
    const app = await writeMacApp(opts());
    expect(app).toBe(path.join(dir, "Applications", "Skills.app"));
    const plist = await fs.readFile(path.join(app, "Contents", "Info.plist"), "utf8");
    expect(plist).toContain(`<string>${MAC_BUNDLE_ID}</string>`);
    expect(plist).toContain("<key>CFBundleExecutable</key><string>Skills</string>");
    const sh = await fs.readFile(path.join(app, "Contents", "MacOS", "Skills"), "utf8");
    expect(sh.startsWith("#!/bin/sh\n")).toBe(true);
    expect(sh).toContain(`PROJECT='/Users/me/it'\\''s here'`);
    expect(sh).toContain(`nohup "$NODE" "$SKILLS" ui --project-dir "$PROJECT"`);
    const icns = await fs.readFile(path.join(app, "Contents", "Resources", "skills.icns"));
    expect(icns.subarray(0, 4).toString("latin1")).toBe("icns");
  });

  it("rewrites its own app and removes it", async () => {
    await writeMacApp(opts());
    await writeMacApp(opts());
    expect(await removeMacApp(opts().appsDir)).toHaveLength(1);
    expect(await removeMacApp(opts().appsDir)).toEqual([]);
  });

  it("refuses to touch a Skills.app it didn't make", async () => {
    const other = path.join(dir, "Applications", "Skills.app", "Contents");
    await fs.mkdir(other, { recursive: true });
    await fs.writeFile(path.join(other, "Info.plist"), "<string>com.someone.else</string>");
    await expect(writeMacApp(opts())).rejects.toThrow(/wasn't made by skill-manager/);
    await expect(removeMacApp(opts().appsDir)).rejects.toThrow(/wasn't made by skill-manager/);
  });

  it("builds a well-formed icns", () => {
    const b = icnsFromPng(Buffer.alloc(10));
    expect(b.readUInt32BE(4)).toBe(b.length);
    expect(b.subarray(8, 12).toString("latin1")).toBe("ic09");
    expect(b.readUInt32BE(12)).toBe(18);
  });
});

import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

export const MAC_BUNDLE_ID = "local.skill-manager.widget";

export interface MacAppOptions {
  /** Folder the app goes in (normally ~/Applications, so Spotlight and Launchpad find it). */
  appsDir: string;
  node: string;
  skillsJs: string;
  projectDir: string;
  /** A square PNG (512px) to use as the app icon. */
  iconPng: string;
}

/**
 * macOS: write Skills.app, a minimal app bundle whose executable is a shell script. It starts `skills ui` in the
 * background (no Terminal window), which reuses a running widget server or starts one, then opens the widget
 * window. Logs go to $TMPDIR/skills-widget.log. Drag it from Applications to the Dock to pin it.
 * Returns the app's path.
 */
export async function writeMacApp(o: MacAppOptions): Promise<string> {
  const app = path.join(o.appsDir, "Skills.app");
  await assertOursOrAbsent(app);
  await fs.rm(app, { recursive: true, force: true });
  const contents = path.join(app, "Contents");
  await fs.mkdir(path.join(contents, "MacOS"), { recursive: true });
  await fs.mkdir(path.join(contents, "Resources"), { recursive: true });

  await fs.writeFile(path.join(contents, "Info.plist"), infoPlist());
  const exe = path.join(contents, "MacOS", "Skills");
  await fs.writeFile(exe, launcher(o));
  await fs.chmod(exe, 0o755);
  await fs.writeFile(path.join(contents, "Resources", "skills.icns"), icnsFromPng(await fs.readFile(o.iconPng)));
  return app;
}

/** Delete Skills.app if this tool made it. Returns the paths removed. */
export async function removeMacApp(appsDir: string): Promise<string[]> {
  const app = path.join(appsDir, "Skills.app");
  if (!(await exists(app))) return [];
  await assertOursOrAbsent(app);
  await fs.rm(app, { recursive: true, force: true });
  return [app];
}

export const defaultMacAppsDir = () => path.join(os.homedir(), "Applications");

// ---------------------------------------------------------------------------

/** Never replace or delete a Skills.app that some other program put there. */
async function assertOursOrAbsent(app: string): Promise<void> {
  if (!(await exists(app))) return;
  const plist = await fs.readFile(path.join(app, "Contents", "Info.plist"), "utf8").catch(() => "");
  if (!plist.includes(`<string>${MAC_BUNDLE_ID}</string>`)) throw new Error(`${app} exists and wasn't made by skill-manager; move it away and try again`);
}

async function exists(p: string): Promise<boolean> {
  return fs.stat(p).then(
    () => true,
    () => false,
  );
}

function infoPlist(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Skills</string>
  <key>CFBundleDisplayName</key><string>Skills</string>
  <key>CFBundleIdentifier</key><string>${MAC_BUNDLE_ID}</string>
  <key>CFBundleExecutable</key><string>Skills</string>
  <key>CFBundleIconFile</key><string>skills</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>10.13</string>
  <!-- The launcher exits as soon as it has started the server, so don't bounce in the Dock. -->
  <key>LSUIElement</key><true/>
</dict>
</plist>
`;
}

/** sh single-quoting: 'it'\''s' */
const sq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

function launcher(o: MacAppOptions): string {
  return `#!/bin/sh
# Opens the Skills widget (made by \`skills shortcut\`). Runs \`skills ui\` in the background: it reuses a widget
# server that is already running, or starts one, then opens the app window. Output: $TMPDIR/skills-widget.log
NODE=${sq(o.node)}
SKILLS=${sq(o.skillsJs)}
PROJECT=${sq(o.projectDir)}
LOG="\${TMPDIR:-/tmp}/skills-widget.log"
if [ ! -x "$NODE" ]; then
  osascript -e 'display alert "Skills" message "Node.js moved or was updated. Run \\"skills shortcut\\" again to fix this app."' >/dev/null 2>&1
  exit 1
fi
cd "$(dirname "$SKILLS")/.." || exit 1
nohup "$NODE" "$SKILLS" ui --project-dir "$PROJECT" >"$LOG" 2>&1 </dev/null &
`;
}

/** An .icns holding one 512px PNG (type ic09); macOS scales it for the smaller sizes. */
export function icnsFromPng(png: Buffer): Buffer {
  const entry = Buffer.alloc(8);
  entry.write("ic09", 0, "latin1");
  entry.writeUInt32BE(8 + png.length, 4);
  const head = Buffer.alloc(8);
  head.write("icns", 0, "latin1");
  head.writeUInt32BE(8 + 8 + png.length, 4);
  return Buffer.concat([head, entry, png]);
}

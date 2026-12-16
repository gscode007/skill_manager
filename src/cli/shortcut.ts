import { execFile } from "node:child_process";
import path from "node:path";
import { defaultMacAppsDir, removeMacApp, writeMacApp } from "./shortcut-mac.ts";
import { ROOT } from "./ui.ts";

export interface ShortcutOptions {
  projectDir: string;
  remove: boolean;
}

/**
 * macOS: write ~/Applications/Skills.app (see shortcut-mac.ts).
 * Windows: put a "Skills" shortcut in the Start menu and on the desktop. It runs bin/skills-widget.wsf through
 * wscript (no console window), which starts or reuses the local widget server and opens the widget window.
 * Windows doesn't let programs pin themselves, so the taskbar pin is one right-click by the user.
 * Returns the shortcut paths written (or removed).
 */
export async function shortcut(o: ShortcutOptions): Promise<string[]> {
  if (process.platform === "darwin") {
    const appsDir = defaultMacAppsDir();
    if (o.remove) return removeMacApp(appsDir);
    const app = await writeMacApp({
      appsDir,
      node: process.execPath,
      skillsJs: path.join(ROOT, "bin", "skills.js"),
      projectDir: o.projectDir,
      iconPng: path.join(ROOT, "ui", "public", "icon-512.png"),
    });
    return [app];
  }
  if (process.platform !== "win32") throw new Error("shortcuts are made on Windows and macOS only; on Linux run `skills ui` (or install the page as an app from the browser)");

  const systemRoot = process.env.SystemRoot ?? "C:\\Windows";
  // A trailing backslash would escape the closing quote when node parses its arguments ("C:\" → C:").
  const projectDir = o.projectDir.endsWith("\\") ? `${o.projectDir}.` : o.projectDir;
  const env = {
    ...process.env,
    SK_REMOVE: o.remove ? "1" : "",
    SK_TARGET: path.join(systemRoot, "System32", "wscript.exe"),
    SK_ARGS: ["//nologo", q(path.join(ROOT, "bin", "skills-widget.wsf")), q(process.execPath), q(path.join(ROOT, "bin", "skills.js")), q(projectDir)].join(" "),
    SK_ICON: path.join(ROOT, "assets", "skills.ico"),
    SK_WD: ROOT,
  };
  const script = `
$ErrorActionPreference = 'Stop'
$done = @()
foreach ($dir in @([Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('Desktop'))) {
  $p = Join-Path $dir 'Skills.lnk'
  if ($env:SK_REMOVE) {
    if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p; $done += $p }
    continue
  }
  $s = (New-Object -ComObject WScript.Shell).CreateShortcut($p)
  $s.TargetPath = $env:SK_TARGET
  $s.Arguments = $env:SK_ARGS
  $s.WorkingDirectory = $env:SK_WD
  $s.IconLocation = "$($env:SK_ICON),0"
  $s.Description = 'Skills widget: find, install and update agent skills'
  $s.Save()
  $done += $p
}
$done -join [Environment]::NewLine
`;
  const out = await new Promise<string>((resolve, reject) => {
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script], { env, windowsHide: true, timeout: 30_000 }, (err, stdout, stderr) => {
      if (err) reject(new Error(`couldn't ${o.remove ? "remove" : "create"} the shortcut: ${String(stderr).trim() || err.message}`));
      else resolve(String(stdout));
    });
  });
  return out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

const q = (s: string) => `"${s}"`;

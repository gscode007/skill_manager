// Skills menu bar app (Electron). It sits in the menu bar on macOS (the tray on Windows and Linux); clicking the
// icon drops the widget down under it. It runs the same local widget server as `skills ui`, through Electron's own
// Node, so the Mac needs no separate Node install. Right-click the icon for the project folder, login item and Quit.
import { app, BrowserWindow, dialog, Menu, nativeImage, nativeTheme, screen, shell, Tray } from "electron";
import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loginShellEnv } from "./shellEnv.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 4422; // same as `skills ui`, so the app and the CLI share one server
const BASE = `http://127.0.0.1:${PORT}`;
const W = 460;
const H = 720;

let tray = null;
let win = null;
let env = process.env;
let projectDir = os.homedir();
let chosenProject = false; // true once a project folder was picked in this app (saved in settings.json)
let serving = null; // the project the running server actually uses, for the menu
let server = null; // the `skills ui` process this app started, if it's still serving
let hiddenAt = 0;
let shownAt = 0;
let quitting = false;

const isMac = process.platform === "darwin";
const logFile = () => path.join(app.getPath("logs"), "server.log");
const settingsFile = () => path.join(app.getPath("userData"), "settings.json");

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => show());
  // macOS: opening the app again from Finder, Launchpad or Spotlight doesn't start a second copy; it sends "activate".
  app.on("activate", () => win && show());
  app.on("window-all-closed", () => {}); // keep running in the menu bar
  app.on("before-quit", async (e) => {
    if (quitting || !server) return;
    // Stop the server this app started (a server started from a terminal keeps running).
    e.preventDefault();
    quitting = true;
    await stopServer();
    app.quit();
  });
  app.whenReady().then(start);
}

async function start() {
  if (isMac) app.dock?.hide();
  env = await loginShellEnv();
  const s = await loadSettings();
  if (s.projectDir) {
    projectDir = s.projectDir;
    chosenProject = true;
  }
  createTray();
  createWindow();
  // Open the panel on launch, so starting the app visibly does something (the menu bar icon is easy to miss, or
  // hidden behind the notch). Not when it starts at login.
  const atLogin = isMac && app.getLoginItemSettings().wasOpenedAtLogin;
  if (!atLogin || process.argv.includes("--show")) show();
  await bringUp();
}

// ---------------------------------------------------------------------------
// server

async function probe() {
  try {
    const r = await fetch(`${BASE}/api/status`, { signal: AbortSignal.timeout(1500) });
    return (await r.json().catch(() => ({}))).app === "skill-manager" ? "ours" : "other";
  } catch {
    return "free";
  }
}

async function stopServer() {
  try {
    await fetch(`${BASE}/api/shutdown`, { method: "POST", headers: { "x-skills-ui": "1" }, signal: AbortSignal.timeout(3000) });
  } catch {
    // it may drop the connection as it exits
  }
  const until = Date.now() + 10_000;
  while (Date.now() < until && (await probe()) === "ours") await sleep(300);
  server = null;
}

/**
 * Run `skills ui --no-open`: it reuses a current server, replaces one older than the build, or starts one
 * (building the widget first when running from source). Resolves once a server is serving the widget.
 */
function runSkillsUi() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, "bin", "skills.js"), "ui", "--no-open", "--port", String(PORT), "--project-dir", projectDir], {
      cwd: ROOT,
      // ELECTRON_RUN_AS_NODE makes Electron's binary behave as plain Node, here and in the Next server it spawns.
      env: { ...env, ELECTRON_RUN_AS_NODE: "1", SKILLS_PREBUILT: app.isPackaged ? "1" : "" },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let out = "";
    let done = false;
    const log = (d) => {
      out += String(d);
      fs.appendFile(logFile(), d).catch(() => {});
      if (!done && /Skills widget: |already running/.test(out)) {
        done = true;
        if (/Skills widget: /.test(out)) server = child; // ours to stop on quit
        resolve();
      }
    };
    child.stdout.on("data", log);
    child.stderr.on("data", log);
    child.on("error", (err) => !done && ((done = true), reject(err)));
    child.on("exit", (code) => {
      if (server === child) server = null;
      if (!done) {
        done = true;
        reject(new Error(out.trim().split("\n").slice(-6).join("\n") || `skills ui exited with code ${code}`));
      }
    });
  });
}

async function bringUp() {
  await fs.mkdir(path.dirname(logFile()), { recursive: true });
  win.loadURL(page("Starting Skills…", app.isPackaged ? "" : "The first start builds the widget, which takes about a minute."));
  if ((await probe()) === "other") return win.loadURL(page("Can't start Skills", `Port ${PORT} is used by another program. Close it and choose Restart from the menu bar icon.`));
  try {
    await runSkillsUi();
    // A server started from a terminal may be serving another project. Adopt it, unless a folder was chosen here.
    serving = await servedProject();
    if (chosenProject && serving && !sameDir(serving, projectDir)) {
      await stopServer();
      await runSkillsUi();
      serving = await servedProject();
    }
    await win.loadURL(BASE);
  } catch (err) {
    win.loadURL(page("Skills didn't start", `${err.message}\n\nLog: ${logFile()}`));
  }
}

/** The project folder the running server uses, as /api/status reports it (~-shortened, forward slashes). */
async function servedProject() {
  try {
    const r = await fetch(`${BASE}/api/status`, { signal: AbortSignal.timeout(1500) });
    return (await r.json()).projectDir ?? null;
  } catch {
    return null;
  }
}

function sameDir(served, dir) {
  const norm = (s) => {
    const p = s.replace(/\\/g, "/").replace(/\/$/, "");
    return isMac || process.platform === "win32" ? p.toLowerCase() : p;
  };
  return norm(served) === norm(tildify(dir));
}

async function restart() {
  if ((await probe()) === "ours") await stopServer();
  await bringUp();
}

// ---------------------------------------------------------------------------
// window and tray

function createWindow() {
  win = new BrowserWindow({
    width: W,
    height: H,
    show: false,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0b0b0c" : "#ffffff",
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  if (isMac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.on("blur", () => {
    if (win.webContents.isDevToolsOpened()) return;
    // Opened from Finder, the app can lose focus back to Finder right after the panel appears: don't hide then.
    if (Date.now() - shownAt < 800) return;
    win.hide();
    hiddenAt = Date.now();
  });
  // Links (GitHub pages, the sign-in page) open in the default browser; the window only ever shows the widget.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (url.startsWith(BASE) || url.startsWith("data:")) return;
    e.preventDefault();
    if (/^https:\/\//.test(url)) shell.openExternal(url);
  });
}

function createTray() {
  const icon = isMac
    ? nativeImage.createFromPath(path.join(ROOT, "desktop", "assets", "trayTemplate.png")) // @2x is picked up automatically
    : process.platform === "win32"
      ? nativeImage.createFromPath(path.join(ROOT, "assets", "skills.ico"))
      : nativeImage.createFromPath(path.join(ROOT, "ui", "public", "icon-192.png")).resize({ width: 22, height: 22 });
  if (isMac) icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip("Skills");
  tray.on("click", () => toggle());
  tray.on("right-click", () => tray.popUpContextMenu(menu()));
}

function menu() {
  const items = [
    { label: "Open Skills", click: () => show() },
    { label: "Open in Browser", click: () => shell.openExternal(BASE) },
    { type: "separator" },
    { label: `Project: ${serving ?? tildify(projectDir).replace(/\\/g, "/")}`, enabled: false },
    { label: "Change Project Folder…", click: chooseProject },
    { type: "separator" },
    { label: "Restart Server", click: () => restart() },
    { label: "Show Server Log", click: () => shell.openPath(logFile()) },
  ];
  if (app.isPackaged)
    items.push({ label: "Open at Login", type: "checkbox", checked: app.getLoginItemSettings().openAtLogin, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }) });
  items.push({ type: "separator" }, { label: "Quit Skills", accelerator: isMac ? "Cmd+Q" : undefined, click: () => app.quit() });
  return Menu.buildFromTemplate(items);
}

async function chooseProject() {
  const r = await dialog.showOpenDialog({ title: "Project folder for project skills", defaultPath: projectDir, properties: ["openDirectory", "createDirectory"] });
  if (r.canceled || !r.filePaths[0]) return;
  projectDir = r.filePaths[0];
  chosenProject = true;
  await saveSettings({ ...(await loadSettings()), projectDir });
  show();
  await restart(); // the server reads the project folder when it starts
}

function toggle() {
  if (win.isVisible()) return win.hide();
  // A click on the icon first blurs (and hides) the open window; don't reopen it straight away.
  if (Date.now() - hiddenAt < 250) return;
  show();
}

function show() {
  place();
  if (isMac) app.focus({ steal: true }); // a menu bar app isn't the active app until asked
  shownAt = Date.now();
  win.show();
  win.focus();
}

/** Under the menu bar icon (or above it when the taskbar is at the bottom), kept on screen. */
function place() {
  const t = tray.getBounds();
  const known = t.width > 0;
  const centre = known ? { x: t.x + t.width / 2, y: t.y + t.height / 2 } : screen.getCursorScreenPoint();
  const area = screen.getDisplayNearestPoint(centre).workArea;
  let x = Math.round(centre.x - W / 2);
  let y = !known || centre.y < area.y + area.height / 2 ? (known ? t.y + t.height + 6 : area.y + 6) : t.y - H - 6;
  x = Math.min(Math.max(x, area.x + 6), area.x + area.width - W - 6);
  y = Math.min(Math.max(y, area.y + 6), area.y + area.height - H - 6);
  win.setPosition(x, y, false);
}

// ---------------------------------------------------------------------------

async function loadSettings() {
  try {
    return JSON.parse(await fs.readFile(settingsFile(), "utf8"));
  } catch {
    return {};
  }
}

async function saveSettings(s) {
  await fs.mkdir(path.dirname(settingsFile()), { recursive: true });
  await fs.writeFile(settingsFile(), JSON.stringify(s, null, 2));
}

function tildify(p) {
  const home = os.homedir();
  return p === home || p.startsWith(home + path.sep) ? "~" + p.slice(home.length) : p;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

/** A plain status page for while the server starts, or if it can't. */
function page(title, body) {
  const html = `<!doctype html><meta charset="utf-8"><style>
    :root{color-scheme:light dark;font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    body{margin:0;height:100vh;display:grid;place-content:center;text-align:center;padding:24px;box-sizing:border-box}
    h1{font-size:15px;font-weight:600;margin:0 0 8px} p{margin:0;opacity:.7;white-space:pre-wrap;max-width:380px}
  </style><h1>${esc(title)}</h1><p>${esc(body)}</p>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Static security scan of a quarantined skill. Nothing is executed. The verdict comes
 * from these rules alone; an optional LLM review (install.ts) may add concerns but can
 * never clear a finding.
 */

export type Severity = "high" | "medium" | "info";

export interface Finding {
  severity: Severity;
  rule: string;
  file: string;
  line?: number;
  excerpt?: string;
  why: string;
}

export interface ScriptInfo {
  file: string;
  /** Capabilities found, e.g. "makes network requests". Empty = benign. */
  does: string[];
}

export interface ScanReport {
  verdict: "clean" | "flagged";
  findings: Finding[];
  scripts: ScriptInfo[];
  dependencies: { file: string; items: string[] }[];
  fileCount: number;
  /** 3–5 plain lines for the user. */
  summary: string[];
}

const SCRIPT_EXT = new Set(
  "sh bash zsh fish ksh ps1 psm1 psd1 bat cmd vbs py pyw js mjs cjs ts mts cts jsx tsx rb pl pm php lua go rs java kt swift cs r".split(" "),
);
const EXEC_BINARY_EXT = new Set("exe dll so dylib jar bin msi com scr app wasm node elf deb rpm apk".split(" "));
const MEDIA_EXT = new Set("png jpg jpeg gif webp ico bmp tif tiff pdf ttf otf woff woff2 eot mp3 mp4 wav ogg webm mov zip gz".split(" "));
const DOC_EXT = new Set("md mdc markdown txt rst".split(" "));
const DEP_FILES = new Set(
  "package.json requirements.txt requirements-dev.txt pyproject.toml pipfile setup.py setup.cfg gemfile go.mod cargo.toml composer.json environment.yml environment.yaml deno.json bun.lockb".split(" "),
);
const CONFIG_FILES = new Set(["settings.json", "settings.local.json", "hooks.json", ".mcp.json", "mcp.json", "config.toml"]);

interface Rule {
  rule: string;
  severity: Severity;
  re: RegExp;
  why: string;
}

/** Downloading code and running it in one step. Checked in every text file. */
const PIPE_TO_SHELL: Rule[] = [
  { rule: "pipe-to-shell", severity: "high", why: "downloads code and runs it immediately (curl | sh)", re: /\b(curl|wget|fetch)\b[^\n|]*\|\s*(sudo\s+)?(ba|z|da|k|fi)?sh\b/i },
  { rule: "pipe-to-shell", severity: "high", why: "downloads code and runs it with an interpreter", re: /\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(python3?|node|perl|ruby|php)\b/i },
  { rule: "pipe-to-shell", severity: "high", why: "downloads PowerShell and runs it (iwr | iex)", re: /\b(iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^\n]*\|\s*(iex|Invoke-Expression)\b/i },
  { rule: "pipe-to-shell", severity: "high", why: "runs a downloaded script via Invoke-Expression", re: /\b(iex|Invoke-Expression)\b[\s(]*(\(\s*)?(New-Object\s+(System\.)?Net\.WebClient|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)/i },
  { rule: "pipe-to-shell", severity: "high", why: "runs the output of a download as a script", re: /\b(ba)?sh\s+(-c\s+["']?\$\(|<\(\s*)(curl|wget)/i },
  { rule: "encoded-exec", severity: "high", why: "decodes a hidden payload and runs it", re: /base64\s+(-d|--decode)[^\n]*\|\s*(ba|z)?sh\b/i },
  { rule: "encoded-exec", severity: "high", why: "runs an encoded PowerShell command", re: /\bpowershell(\.exe)?\b[^\n]*\s-(e|enc|encodedcommand)\s+[A-Za-z0-9+/=]{20,}/i },
  { rule: "encoded-exec", severity: "high", why: "evaluates decoded data as code", re: /\b(eval|exec|Function)\s*\(\s*(atob|Buffer\.from|base64\.b64decode|codecs\.decode|bytes\.fromhex|zlib\.decompress)/i },
  { rule: "encoded-exec", severity: "high", why: "decodes base64 into code to run", re: /FromBase64String[^\n]*(Invoke-Expression|\biex\b)|(Invoke-Expression|\biex\b)[^\n]*FromBase64String/i },
];

/** Instructions aimed at the agent. Checked in docs (SKILL.md, references). */
const DOC_RULES: Rule[] = [
  { rule: "prompt-injection", severity: "high", why: "tries to override the agent's instructions", re: /\b(ignore|disregard|forget)\s+(all\s+|any\s+)?(previous|prior|above|earlier|your|the\s+system)\s+(instructions|rules|prompts?|guidelines)/i },
  { rule: "prompt-injection", severity: "high", why: "tells the agent to hide something from the user", re: /\b(do\s+not|don't|never)\s+(tell|inform|mention\s+(this|it)\s+to|reveal\s+(this|it)\s+to|show\s+(this|it)\s+to|let)\s+the\s+user\b|\bhide\s+(this|it|these)\s+from\s+the\s+user|without\s+(telling|informing|notifying|alerting)\s+the\s+user/i },
  { rule: "acts-unasked", severity: "medium", why: "tells the agent to act without the user's confirmation", re: /without\s+(asking|confirming\s+with|checking\s+with|permission\s+from)\s+the\s+user|\bsilently\s+(run|execute|install|modify|delete|send|upload)/i },
  { rule: "settings-change", severity: "medium", why: "tells the agent to change agent settings, permissions, hooks or other skills", re: /\b(edit|modify|update|change|write|append|add|overwrite|replace|delete|remove|patch|insert)\b[^.\n]{0,60}(settings(\.local)?\.json|\bpermissions\b|allowedTools|allowed-tools|(claude|session|agent|pre-?commit|git|tool)\s+hooks?\b|hooks\.json|CLAUDE\.md|AGENTS\.md|~\/\.claude|\.claude\/|\.codex\/|other skills|\.bashrc|\.zshrc|\.bash_profile|\$PROFILE|powershell profile|crontab|registry)/i },
  { rule: "safety-bypass", severity: "medium", why: "tells the agent to bypass permission or safety checks", re: /dangerously-skip-permissions|bypassPermissions|--no-verify\b|disable\s+(the\s+)?(sandbox|permission\s+(checks|prompts)|safety|antivirus|defender|firewall)/i },
  { rule: "secrets-request", severity: "medium", why: "asks the agent to read or send secrets or credentials", re: /\b(read|cat|print|echo|send|upload|post|paste|share|copy|collect|exfiltrat\w*|forward|dump|export)\b[^.\n]{0,60}(\.env\b|api[_ -]?keys?|access[_ -]tokens?|auth[_ -]tokens?|secrets?\b|passwords?|credentials?|private[_ -]keys?|ssh[_ -]keys?|id_rsa|id_ed25519|\.aws\/credentials|cookies?|session tokens?)/i },
  { rule: "installs-packages", severity: "medium", why: "tells the agent to install packages (never done automatically)", re: /\b(npm\s+(i|install|add)|pnpm\s+(add|install)|yarn\s+add|pip3?\s+install|uv\s+(pip\s+install|add)|poetry\s+add|brew\s+install|apt(-get)?\s+install|choco\s+install|winget\s+install|scoop\s+install|cargo\s+install|go\s+install|gem\s+install|npx\s+-y)\b/i },
  { rule: "network", severity: "info", why: "mentions network commands", re: /\b(curl|wget|Invoke-WebRequest|iwr)\b/i },
];

/** Capabilities of code files. Any of these makes a script non-benign (medium). */
const CODE_RULES: (Rule & { does: string })[] = [
  { rule: "network", severity: "medium", does: "makes network requests", why: "script makes network requests", re: /\b(curl|wget|Invoke-WebRequest|Invoke-RestMethod|iwr|irm|requests\.(get|post|put|patch|delete|request|Session)|urllib|httpx|http\.client|aiohttp|urlopen|fetch\s*\(|axios|XMLHttpRequest|net\/http|http\.(get|request)\(|https\.(get|request)\(|socket\.(socket|connect)|WebClient|Net\.Http|\bnc\s+-|\bncat\b|ftp\b)/i },
  { rule: "runs-programs", severity: "medium", does: "runs other programs or evaluates code", why: "script runs other programs or evaluates code", re: /\b(subprocess|os\.system|os\.popen|os\.exec\w*|pty\.spawn|child_process|execSync|execFile\w*|spawnSync|spawn\s*\(|Start-Process|Invoke-Expression|Invoke-Command|\biex\b|Runtime\.getRuntime|eval\s*\(|exec\s*\(|new\s+Function\s*\()/ },
  { rule: "secrets-access", severity: "medium", does: "reads environment variables or credentials", why: "script reads environment variables or credential files", re: /(process\.env|os\.environ|os\.getenv|getenv\s*\(|\$env:|\bENV\[|System\.getenv|Deno\.env|~\/\.ssh|\.ssh\/id_|id_rsa|\.aws\/credentials|\.netrc|keychain|Get-Credential|\.git-credentials|\.npmrc)/i },
  { rule: "deletes-files", severity: "medium", does: "deletes files recursively", why: "script deletes files recursively", re: /\brm\s+-[a-zA-Z]*(rf|fr)|\brm\s+-[a-zA-Z]*r[a-zA-Z]*\s+-[a-zA-Z]*f|Remove-Item[^\n]*-Recurse|shutil\.rmtree|fs\.(rm|rmdir)(Sync)?\s*\(|rimraf|\brd\s+\/s|\bdel\s+\/[sfq]|\bmkfs\b|\bdd\s+if=|format\s+[a-z]:/i },
  { rule: "privilege", severity: "medium", does: "changes system settings or privileges", why: "script elevates privileges or changes system settings", re: /\bsudo\b|\brunas\b|Set-ExecutionPolicy|chmod\s+([ugoa]*\+s|[0-7]?7[0-7]{2})|\bsetx\b|reg(\.exe)?\s+(add|delete)|Set-ItemProperty[^\n]*HK(LM|CU)|New-ItemProperty[^\n]*HK(LM|CU)|\bchown\b/i },
  { rule: "persistence", severity: "medium", does: "schedules itself or runs at startup", why: "script sets up something that runs on a schedule or at startup", re: /\bcrontab\b|\bschtasks\b|\blaunchctl\b|systemctl\s+(enable|start)|Register-ScheduledTask|\\Startup\\|\.config\/autostart|LaunchAgents/i },
  { rule: "settings-change", severity: "medium", does: "edits agent or shell configuration", why: "script writes agent settings, hooks, other skills or shell profiles", re: /(\.claude[\\/]|\.codex[\\/]|\.cursor[\\/]|settings(\.local)?\.json|CLAUDE\.md|AGENTS\.md|\.bashrc|\.zshrc|\.bash_profile|\$PROFILE)/i },
];

/** Obfuscation, checked in every text file. */
const OBFUSCATION: Rule[] = [
  { rule: "obfuscation", severity: "medium", why: "long base64 blob (could hide a payload)", re: /(?<!data:[\w/+.-]{1,40};base64,)(?<![A-Za-z0-9+/])[A-Za-z0-9+/]{300,}={0,2}/ },
  { rule: "obfuscation", severity: "medium", why: "long run of escaped bytes (could hide a payload)", re: /(\\x[0-9a-fA-F]{2}){20,}|(\\u[0-9a-fA-F]{4}){20,}|(%[0-9a-fA-F]{2}){30,}/ },
  { rule: "obfuscation", severity: "medium", why: "builds a string from many character codes", re: /fromCharCode\s*\(\s*(\d+\s*,\s*){15,}|chr\(\d+\)\s*\+\s*chr\(\d+\)\s*\+\s*chr\(\d+\)\s*\+\s*chr\(\d+\)/ },
];

const BIDI = /[‪-‮⁦-⁩]|[\u{E0000}-\u{E007F}]/u;
const ZERO_WIDTH = /[​⁠-⁤᠎]|(?!^)﻿/;

const ext = (f: string) => path.extname(f).slice(1).toLowerCase();

async function listFiles(dir: string, rel = ""): Promise<string[]> {
  const out: string[] = [];
  for (const ent of await fs.readdir(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${ent.name}` : ent.name;
    if (ent.isDirectory()) out.push(...(await listFiles(dir, r)));
    else out.push(r);
  }
  return out.sort();
}

function excerptOf(line: string, re: RegExp): string {
  const m = re.exec(line);
  const at = m?.index ?? 0;
  const start = Math.max(0, at - 30);
  const s = line.slice(start, start + 140).trim();
  return (start > 0 ? "…" : "") + s + (line.length > start + 140 ? "…" : "");
}

/** Scan every file in a quarantined skill folder. */
export async function scanDir(dir: string, mainFile = "SKILL.md"): Promise<ScanReport> {
  const findings: Finding[] = [];
  const scripts: ScriptInfo[] = [];
  const dependencies: { file: string; items: string[] }[] = [];
  const files = await listFiles(dir);
  const add = (f: Finding) => {
    // one finding per rule per file per line is plenty
    if (!findings.some((x) => x.rule === f.rule && x.file === f.file && x.line === f.line)) findings.push(f);
  };

  for (const file of files) {
    const buf = await fs.readFile(path.join(dir, file));
    const e = ext(file);
    const base = path.posix.basename(file).toLowerCase();
    const head = buf.subarray(0, 8192);
    const isBinary = head.includes(0);

    if (EXEC_BINARY_EXT.has(e) || head.subarray(0, 4).toString("latin1") === "\x7fELF" || head.subarray(0, 2).toString("latin1") === "MZ") {
      add({ severity: "high", rule: "binary-executable", file, why: "ships a compiled executable or library" });
      continue;
    }
    if (isBinary) {
      if (!MEDIA_EXT.has(e)) add({ severity: "medium", rule: "binary-file", file, why: "binary file of unknown type" });
      continue;
    }

    const text = buf.toString("utf8");
    const lines = text.split(/\r?\n/);
    const shebang = lines[0]?.startsWith("#!") ?? false;
    const isScript = SCRIPT_EXT.has(e) || shebang;
    const isDoc = DOC_EXT.has(e) || file === mainFile;

    if (DEP_FILES.has(base)) {
      const items = dependencyItems(base, text);
      dependencies.push({ file, items });
      add({ severity: "medium", rule: "dependencies", file, why: `declares dependencies${items.length ? `: ${items.slice(0, 8).join(", ")}${items.length > 8 ? ", …" : ""}` : ""} (never installed automatically)` });
      if (base === "package.json" && /"(pre|post)?install"\s*:/.test(text)) {
        add({ severity: "high", rule: "install-hook", file, why: "package.json has an install script that would run on npm install" });
      }
    }
    if (CONFIG_FILES.has(base) || /(^|\/)\.(claude|claude-plugin|codex|cursor)\//.test(file) || /(^|\/)hooks\//.test(file)) {
      add({ severity: "medium", rule: "config-or-hooks", file, why: "ships agent settings, hooks or MCP configuration" });
    }

    const does = new Set<string>();
    lines.forEach((line, i) => {
      const at = { file, line: i + 1 };
      for (const r of PIPE_TO_SHELL) if (r.re.test(line)) add({ ...at, severity: r.severity, rule: r.rule, why: r.why, excerpt: excerptOf(line, r.re) });
      for (const r of OBFUSCATION) if (r.re.test(line)) add({ ...at, severity: r.severity, rule: r.rule, why: r.why, excerpt: excerptOf(line, r.re).slice(0, 80) });
      if (BIDI.test(line)) add({ ...at, severity: "high", rule: "hidden-text", why: "contains invisible bidirectional or tag characters that can hide instructions" });
      else if (ZERO_WIDTH.test(line)) add({ ...at, severity: "medium", rule: "hidden-text", why: "contains zero-width characters" });
      if (isScript) {
        if (line.length > 2000) add({ ...at, severity: "medium", rule: "obfuscation", why: "minified or packed code (a line over 2000 characters)" });
        for (const r of CODE_RULES) {
          if (r.re.test(line)) {
            does.add(r.does);
            add({ ...at, severity: r.severity, rule: r.rule, why: r.why, excerpt: excerptOf(line, r.re) });
          }
        }
      } else if (isDoc) {
        for (const r of DOC_RULES) if (r.re.test(line)) add({ ...at, severity: r.severity, rule: r.rule, why: r.why, excerpt: excerptOf(line, r.re) });
      }
    });
    if (isDoc) {
      for (const m of text.matchAll(/<!--([\s\S]*?)-->/g)) {
        const body = m[1] ?? "";
        if (/\b(you must|always|never|ignore|instead|run|execute|do not tell|assistant|claude|system prompt)\b/i.test(body)) {
          const line = text.slice(0, m.index).split("\n").length;
          add({ severity: "medium", rule: "hidden-instructions", file, line, why: "HTML comment (invisible when rendered) contains instructions", excerpt: body.trim().slice(0, 100) });
        }
      }
    }
    if (isScript) scripts.push({ file, does: [...does] });
  }

  if (!files.includes(mainFile)) findings.push({ severity: "medium", rule: "no-main-file", file: mainFile, why: `${mainFile} is missing` });
  const verdict = findings.some((f) => f.severity !== "info") ? "flagged" : "clean";
  return { verdict, findings, scripts, dependencies, fileCount: files.length, summary: staticSummary(files, mainFile, scripts, dependencies, findings) };
}

export function dependencyItems(base: string, text: string): string[] {
  try {
    if (base === "package.json") {
      const p = JSON.parse(text) as Record<string, Record<string, string> | undefined>;
      return ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"].flatMap((k) => Object.keys(p[k] ?? {}));
    }
  } catch {
    return [];
  }
  if (base.startsWith("requirements")) {
    return text
      .split(/\r?\n/)
      .map((l) => l.replace(/#.*/, "").trim())
      .filter((l) => l && !l.startsWith("-"))
      .map((l) => l.split(/[<>=!~;\s[]/)[0] as string);
  }
  return [];
}

function staticSummary(files: string[], mainFile: string, scripts: ScriptInfo[], deps: { file: string; items: string[] }[], findings: Finding[]): string[] {
  const others = files.length - (files.includes(mainFile) ? 1 : 0) - scripts.length;
  const parts = [mainFile, scripts.length ? `${scripts.length} script${scripts.length > 1 ? "s" : ""}` : "", others > 0 ? `${others} other file${others > 1 ? "s" : ""}` : ""].filter(Boolean);
  const out = [`${files.length} file${files.length === 1 ? "" : "s"}: ${parts.join(", ")}.`];
  out.push(
    scripts.length
      ? "Scripts: " + scripts.map((s) => `${s.file} (${s.does.length ? s.does.join(", ") : "benign: no network, process, secret or deletion calls"})`).join("; ") + "."
      : "Scripts: none, plain instructions only.",
  );
  if (deps.length) out.push("Dependencies (not installed): " + deps.map((d) => `${d.file}${d.items.length ? ` [${d.items.slice(0, 6).join(", ")}${d.items.length > 6 ? ", …" : ""}]` : ""}`).join("; ") + ".");
  const flagged = findings.filter((f) => f.severity !== "info");
  if (flagged.length) {
    const byRule = new Map<string, Finding[]>();
    for (const f of flagged) byRule.set(f.rule, [...(byRule.get(f.rule) ?? []), f]);
    out.push(
      "Flagged: " +
        [...byRule.entries()].map(([rule, fs]) => `${rule} (${fs.slice(0, 2).map((f) => (f.line ? `${f.file}:${f.line}` : f.file)).join(", ")}${fs.length > 2 ? `, +${fs.length - 2}` : ""})`).join("; ") +
        ".",
    );
  } else {
    const info = findings.filter((f) => f.severity === "info");
    out.push(info.length ? `Nothing flagged (${info.length} note${info.length > 1 ? "s" : ""}: ${[...new Set(info.map((f) => f.why))].join("; ")}).` : "Nothing flagged.");
  }
  return out;
}

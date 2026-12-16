import { execFile } from "node:child_process";

/**
 * Apps opened from Finder or the Dock on macOS don't get the terminal's environment: PATH lacks Homebrew, so `gh`
 * (GitHub sign-in) isn't found, and keys exported in ~/.zshrc are missing. Ask the login shell once for just the
 * variables the widget reads, the same values `skills ui` would see in a terminal. Nothing is logged or sent.
 */
const KEYS = ["PATH", "GH_TOKEN", "GITHUB_TOKEN", "DEEPSEEK_API_KEY", "CODEX_HOME", "SKILL_MANAGER_HOME"];
const MARK = "__skills_env__";

export async function loginShellEnv() {
  const env = { ...process.env };
  if (process.platform === "win32") return env;

  const shell = process.env.SHELL || (process.platform === "darwin" ? "/bin/zsh" : "/bin/sh");
  // NUL-separated after a marker, so anything an rc file prints first is skipped.
  const script = `printf '${MARK}'; printf '%s\\0' ${KEYS.map((k) => `"\${${k}-}"`).join(" ")}`;
  const out = await new Promise((resolve) => {
    execFile(shell, ["-ilc", script], { timeout: 5000, encoding: "utf8", env: { ...process.env, TERM: "dumb" } }, (err, stdout) => resolve(err ? "" : stdout));
  });
  const at = out.lastIndexOf(MARK);
  if (at >= 0) {
    const values = out.slice(at + MARK.length).split("\0");
    KEYS.forEach((k, i) => {
      if (values[i]) env[k] = values[i];
    });
  }

  // Fallback if the shell couldn't be asked: the usual places for gh and node.
  const dirs = (env.PATH || "").split(":");
  for (const d of ["/opt/homebrew/bin", "/usr/local/bin"]) if (!dirs.includes(d)) dirs.push(d);
  env.PATH = dirs.filter(Boolean).join(":");
  return env;
}

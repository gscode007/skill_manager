import { aiAvailable, aiHost } from "../../../../src/core/ai.ts";
import { ghToken } from "../../../../src/core/github.ts";
import { tildify } from "../../../../src/core/paths.ts";
import { loadConfig } from "../../../../src/core/state.ts";
import { guard, uiEnv } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = guard(req, false);
  if (denied) return denied;
  const env = uiEnv();
  const cfg = await loadConfig(env);
  const ai = aiAvailable(cfg);
  return Response.json({
    app: "skill-manager",
    // When this server process started (ms since epoch), so `skills ui` can tell it's older than the build on disk.
    startedAt: Math.round(Date.now() - process.uptime() * 1000),
    projectDir: tildify(env.projectDir, env.home),
    ai: { on: ai, model: cfg.ai.model, host: aiHost(cfg), reason: ai ? "" : cfg.ai.enabled ? "no DEEPSEEK_API_KEY where skills ui was started" : "turned off in config.json" },
    githubSignedIn: !!(await ghToken()),
  });
}

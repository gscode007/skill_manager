import path from "node:path";
import { getInventory } from "../../../../src/core/inventory.ts";
import { tildify } from "../../../../src/core/paths.ts";
import { githubUrl } from "../../../../src/core/sources.ts";
import { loadManifest } from "../../../../src/core/state.ts";
import { guard, uiEnv } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

const norm = (p: string) => (process.platform === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p));

export async function GET(req: Request) {
  const denied = guard(req, false);
  if (denied) return denied;
  const env = uiEnv();
  const [inv, manifest] = await Promise.all([getInventory(env), loadManifest(env)]);
  const managed = new Map(manifest.map((m) => [`${m.tool}|${norm(m.path)}`, m]));
  return Response.json({
    projectDir: tildify(inv.projectDir, env.home),
    tools: inv.tools.map((t) => ({
      tool: t.tool,
      label: t.label,
      detected: t.detected,
      notes: t.notes,
      skills: t.skills.map((s) => {
        const m = managed.get(`${s.tool}|${norm(s.path)}`);
        return {
          name: s.name,
          description: s.description,
          tool: s.tool,
          scope: s.scope,
          origin: s.origin,
          plugin: s.plugin,
          readOnly: s.readOnly,
          problems: s.problems,
          path: tildify(s.path, env.home),
          linked: !!s.linkTarget,
          managed: !!m,
          source: m ? (m.source === "github" ? githubUrl(m) : tildify(m.repo, env.home)) : undefined,
          sha: m?.sha,
        };
      }),
    })),
  });
}

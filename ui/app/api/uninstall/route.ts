import path from "node:path";
import { TOOL_IDS } from "../../../../src/core/adapters/index.ts";
import { uninstall } from "../../../../src/core/install.ts";
import type { ToolId } from "../../../../src/core/types.ts";
import { errorText, guard, readBody, uiEnv } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const denied = guard(req, true);
  if (denied) return denied;
  const b = await readBody<{ name?: string; tool?: string; force?: boolean; path?: string }>(req);
  if (!b.name?.trim()) return Response.json({ error: "which skill?" }, { status: 400 });
  if (b.tool && !TOOL_IDS.includes(b.tool as ToolId)) return Response.json({ error: `unknown tool ${b.tool}` }, { status: 400 });
  // Cleanup sends the path as shown (~/...). uninstall() only acts on it if it is an installed, writable skill.
  if (b.path && !/^~[\\/]/.test(b.path.trim())) return Response.json({ error: "path must be inside your home folder (~/...)" }, { status: 400 });
  const env = uiEnv();
  const exact = b.path?.trim() ? path.join(env.home, b.path.trim().replace(/^~[\\/]/, "")) : undefined;
  try {
    const r = await uninstall(env, {
      name: b.name.trim(),
      ...(b.tool ? { tool: b.tool as ToolId } : {}),
      ...(b.force ? { force: true } : {}),
      ...(exact ? { path: exact } : {}),
    });
    return Response.json(r);
  } catch (e) {
    return Response.json({ error: errorText(e) }, { status: 400 });
  }
}

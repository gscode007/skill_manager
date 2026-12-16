import { TOOL_IDS } from "../../../../src/core/adapters/index.ts";
import { uninstall } from "../../../../src/core/install.ts";
import type { ToolId } from "../../../../src/core/types.ts";
import { errorText, guard, readBody, uiEnv } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const denied = guard(req, true);
  if (denied) return denied;
  const b = await readBody<{ name?: string; tool?: string; force?: boolean }>(req);
  if (!b.name?.trim()) return Response.json({ error: "which skill?" }, { status: 400 });
  if (b.tool && !TOOL_IDS.includes(b.tool as ToolId)) return Response.json({ error: `unknown tool ${b.tool}` }, { status: 400 });
  try {
    const r = await uninstall(uiEnv(), { name: b.name.trim(), ...(b.tool ? { tool: b.tool as ToolId } : {}), ...(b.force ? { force: true } : {}) });
    return Response.json(r);
  } catch (e) {
    return Response.json({ error: errorText(e) }, { status: 400 });
  }
}

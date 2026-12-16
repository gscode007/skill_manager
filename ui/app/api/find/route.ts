import { getInventory } from "../../../../src/core/inventory.ts";
import { find, recordLastSearch } from "../../../../src/core/scout.ts";
import { guard, ndjson, readBody, uiEnv } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const denied = guard(req, true);
  if (denied) return denied;
  const { query } = await readBody<{ query?: string }>(req);
  const q = (query ?? "").trim();
  if (!q) return Response.json({ error: "type what you want the skill to do" }, { status: 400 });
  const env = uiEnv();
  return ndjson(async (progress) => {
    const inv = await getInventory(env);
    const r = await find(env, { query: q, installed: inv.tools.flatMap((t) => t.skills), onProgress: progress });
    // Same numbering the CLI and the Claude Code skill use, so "install 2" there matches this list.
    await recordLastSearch(env, r);
    return r;
  });
}

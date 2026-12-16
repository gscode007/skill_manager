import { getInventory } from "../../../../src/core/inventory.ts";
import { trending } from "../../../../src/core/trending.ts";
import { guard, ndjson, uiEnv } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

/** Trending-but-underused skills for the empty Find page. Streams progress like /api/find. */
export async function POST(req: Request) {
  const denied = guard(req, true);
  if (denied) return denied;
  const env = uiEnv();
  return ndjson(async (progress) => {
    const inv = await getInventory(env);
    return trending(env, { installed: inv.tools.flatMap((t) => t.skills), onProgress: progress });
  });
}

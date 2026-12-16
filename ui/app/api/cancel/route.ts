import { cancelPending } from "../../../../src/core/install.ts";
import { errorText, guard, readBody, uiEnv } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

/** Drop a halted install or update and delete its quarantined copy. target = GitHub URL (install) or installed name (update). */
export async function POST(req: Request) {
  const denied = guard(req, true);
  if (denied) return denied;
  const { target } = await readBody<{ target?: string }>(req);
  if (!target?.trim()) return Response.json({ error: "nothing to cancel" }, { status: 400 });
  try {
    const had = await cancelPending(uiEnv(), target.trim());
    return Response.json({ cancelled: had, message: had ? "Cancelled; the quarantined copy was deleted." : "Nothing was waiting for approval." });
  } catch (e) {
    return Response.json({ error: errorText(e) }, { status: 400 });
  }
}

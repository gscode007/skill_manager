import { cleanupReport } from "../../../../src/core/cleanup.ts";
import { errorText, guard, uiEnv } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

/** Duplicate copies per tool and the rough context cost of the installed skill list. Read-only. */
export async function GET(req: Request) {
  const denied = guard(req, false);
  if (denied) return denied;
  try {
    return Response.json(await cleanupReport(uiEnv()));
  } catch (e) {
    return Response.json({ error: errorText(e) }, { status: 500 });
  }
}

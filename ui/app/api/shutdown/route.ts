import { guard } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

/**
 * Stop this widget server. `skills ui` calls it when the server is older than the build on disk
 * (its pages would point at script files that no longer exist), then starts a fresh one.
 * Local-only and needs the widget header, like every other change.
 */
export async function POST(req: Request) {
  const denied = guard(req, true);
  if (denied) return denied;
  setTimeout(() => process.exit(0), 150);
  return Response.json({ stopping: true });
}

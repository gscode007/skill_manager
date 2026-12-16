import { update } from "../../../../src/core/install.ts";
import { loadManifest } from "../../../../src/core/state.ts";
import { guard, ndjson, readBody, uiEnv } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

/** { check: true } lists available updates; { name } or { all: true } applies them (re-scanned; flagged ones halt). */
export async function POST(req: Request) {
  const denied = guard(req, true);
  if (denied) return denied;
  const b = await readBody<{ name?: string; all?: boolean; check?: boolean; yes?: boolean }>(req);
  const env = uiEnv();
  return ndjson(async (progress) => {
    if (!(await loadManifest(env)).length) return [];
    if (b.check) return update(env, { all: true, check: true, onProgress: progress });
    if (!b.all && !b.name?.trim()) throw new Error("which skill?");
    return update(env, { ...(b.all ? { all: true } : { name: b.name!.trim() }), ...(b.yes ? { yes: true } : {}), onProgress: progress });
  });
}

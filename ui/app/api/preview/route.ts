import { preview } from "../../../../src/core/install.ts";
import { guard, ndjson, readBody, uiEnv } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

/** Download, scan and read a GitHub skill without installing it. Streams progress like /api/install. */
export async function POST(req: Request) {
  const denied = guard(req, true);
  if (denied) return denied;
  const { url } = await readBody<{ url?: string }>(req);
  // GitHub skills only, as with /api/install: a browser request never reads local files.
  if (!url?.trim() || !/^https:\/\/github\.com\//i.test(url.trim())) return Response.json({ error: "preview takes a GitHub skill URL" }, { status: 400 });
  const env = uiEnv();
  return ndjson((progress) => preview(env, { url: url.trim(), onProgress: progress }));
}

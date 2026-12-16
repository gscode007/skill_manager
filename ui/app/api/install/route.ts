import { TOOL_IDS } from "../../../../src/core/adapters/index.ts";
import { install, type CollisionChoice } from "../../../../src/core/install.ts";
import type { ToolId } from "../../../../src/core/types.ts";
import { guard, ndjson, readBody, uiEnv } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

interface Body {
  target?: string;
  project?: boolean;
  tool?: string;
  yes?: boolean;
  onCollision?: string;
}

const COLLISION: CollisionChoice[] = ["keep", "replace", "rename"];

export async function POST(req: Request) {
  const denied = guard(req, true);
  if (denied) return denied;
  const b = await readBody<Body>(req);
  if (!b.target?.trim()) return Response.json({ error: "nothing to install" }, { status: 400 });
  // The widget installs GitHub results by URL. Local paths stay a CLI feature: a browser request should never pick files off disk.
  if (!/^https:\/\/github\.com\//i.test(b.target.trim())) return Response.json({ error: "the widget installs GitHub skills only; use the CLI for local paths" }, { status: 400 });
  if (b.tool && !TOOL_IDS.includes(b.tool as ToolId)) return Response.json({ error: `unknown tool ${b.tool}` }, { status: 400 });
  if (b.onCollision && !COLLISION.includes(b.onCollision as CollisionChoice)) return Response.json({ error: `unknown choice ${b.onCollision}` }, { status: 400 });
  const env = uiEnv();
  return ndjson((progress) =>
    install(env, {
      target: b.target!.trim(),
      scope: b.project ? "project" : "global",
      // UI mode: when more than one tool fits, ask instead of assuming Claude Code.
      ...(b.tool ? { tool: b.tool as ToolId } : { preferTool: null }),
      ...(b.yes ? { yes: true } : {}),
      ...(b.onCollision ? { onCollision: b.onCollision as CollisionChoice } : {}),
      onProgress: progress,
    }),
  );
}

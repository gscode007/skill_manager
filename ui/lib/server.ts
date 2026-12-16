import { defaultEnv } from "../../src/core/paths.ts";
import type { Env } from "../../src/core/types.ts";

/** Header the widget sends on every change. A plain cross-site form or fetch can't set it without a CORS preflight, which we never answer. */
export const CSRF_HEADER = "x-skills-ui";

/** The project `skills ui` was started from; project-scoped skills are read and installed there. */
export function uiEnv(): Env {
  return defaultEnv(process.env.SKILLS_PROJECT_DIR || process.cwd());
}

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

function hostOk(host: string | null): boolean {
  if (!host) return false;
  const name = host.replace(/:\d+$/, "").toLowerCase();
  return LOCAL_HOSTS.has(name);
}

/**
 * Local-only guard. The server binds to 127.0.0.1, but a web page in any browser tab can still send
 * requests there (and DNS rebinding can make them look same-origin). So:
 * - the Host header must be a loopback name (defeats rebinding),
 * - changes need our custom header, and an Origin, if sent, must be this server.
 */
export function guard(req: Request, mutating: boolean): Response | undefined {
  const host = req.headers.get("host");
  if (!hostOk(host)) return Response.json({ error: "local requests only" }, { status: 403 });
  if (!mutating) return undefined;
  if (req.headers.get(CSRF_HEADER) !== "1") return Response.json({ error: "missing widget header" }, { status: 403 });
  const origin = req.headers.get("origin");
  if (origin) {
    let ok = false;
    try {
      const u = new URL(origin);
      ok = u.host === host && hostOk(u.host);
    } catch {
      ok = false;
    }
    if (!ok) return Response.json({ error: "cross-site request refused" }, { status: 403 });
  }
  return undefined;
}

export type StreamEvent = { type: "progress"; message: string } | { type: "result"; data: unknown } | { type: "error"; message: string };

/** Run a long task and stream its progress lines, then its result, as NDJSON. */
export function ndjson(task: (progress: (message: string) => void) => Promise<unknown>): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: StreamEvent) => {
        try {
          controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
        } catch {
          // client went away; the task still finishes so state stays consistent
        }
      };
      try {
        const data = await task((message) => send({ type: "progress", message }));
        send({ type: "result", data });
      } catch (e) {
        send({ type: "error", message: errorText(e) });
      }
      try {
        controller.close();
      } catch {
        // already closed
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export async function readBody<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

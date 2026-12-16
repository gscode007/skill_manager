import { ghToken } from "../../../../src/core/github.ts";
import { cancelLogin, githubUser, loginSnapshot, logout, startLogin } from "../../../lib/ghLogin.ts";
import { errorText, guard, readBody } from "../../../lib/server.ts";

export const dynamic = "force-dynamic";

/** Where the token comes from: an env var wins over the gh login (see ghToken). */
function tokenSource(): "env" | "gh" {
  return process.env.GH_TOKEN || process.env.GITHUB_TOKEN ? "env" : "gh";
}

async function state() {
  const token = await ghToken();
  return {
    signedIn: !!token,
    user: token ? await githubUser(token) : undefined,
    source: token ? tokenSource() : undefined,
    login: loginSnapshot(),
  };
}

/** Sign-in state, and the progress of a sign-in in flight. Polled by the GitHub sheet. */
export async function GET(req: Request) {
  const denied = guard(req, false);
  if (denied) return denied;
  return Response.json(await state());
}

/** action: "login" starts gh's device flow, "cancel" stops it, "logout" signs gh out. */
export async function POST(req: Request) {
  const denied = guard(req, true);
  if (denied) return denied;
  const { action } = await readBody<{ action?: string }>(req);
  try {
    if (action === "login") await startLogin();
    else if (action === "cancel") cancelLogin();
    else if (action === "logout") {
      if (tokenSource() === "env") return Response.json({ error: "Signed in with GH_TOKEN/GITHUB_TOKEN. Unset it where skills ui was started to sign out." }, { status: 400 });
      await logout();
    } else return Response.json({ error: "unknown action" }, { status: 400 });
    return Response.json(await state());
  } catch (e) {
    return Response.json({ error: errorText(e) }, { status: 400 });
  }
}

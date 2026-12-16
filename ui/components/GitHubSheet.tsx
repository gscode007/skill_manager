"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getJson, postJson, type GitHubState } from "../lib/client.ts";
import { Sheet } from "./Sheet.tsx";
import { Badge, Button, ErrorBox, Spinner } from "./ui.tsx";

/**
 * Sign in to GitHub with the gh CLI's device flow: show the one-time code, open github.com/login/device,
 * and poll until the user approves it there. The token stays in gh's credential store.
 */
export function GitHubSheet({ onClose, onChanged }: { onClose: () => void; onChanged: (message?: string) => void }) {
  const [gh, setGh] = useState<GitHubState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      setGh(await getJson<GitHubState>("/api/github"));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const waiting = gh?.login.state === "waiting";

  // While a code is out, poll for the approval.
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => void load(), 2000);
    return () => clearInterval(t);
  }, [waiting, load]);

  // Tell the widget once sign-in finishes, so the header dot and code search update.
  // Only for a sign-in this window watched, not one finished on an earlier visit.
  const sawWaiting = useRef(false);
  const loginState = gh?.login.state;
  const user = gh?.user;
  useEffect(() => {
    if (loginState === "waiting") sawWaiting.current = true;
    if (loginState === "done" && sawWaiting.current) {
      sawWaiting.current = false;
      onChanged(user ? `Signed in to GitHub as ${user}.` : "Signed in to GitHub.");
    }
  }, [loginState, user, onChanged]);

  const act = async (action: "login" | "cancel" | "logout") => {
    setBusy(true);
    setError("");
    setCopied(false);
    try {
      const next = await postJson<GitHubState>("/api/github", { action });
      setGh(next);
      if (action === "logout") onChanged("Signed out of GitHub.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!gh?.login.code) return;
    try {
      await navigator.clipboard.writeText(gh.login.code);
      setCopied(true);
    } catch {
      // gh already put it on the clipboard; nothing else to do
    }
  };

  const failed = gh?.login.state === "failed" || gh?.login.state === "cancelled";

  return (
    <Sheet title="GitHub account" onClose={onClose} canClose={!busy}>
      <div className="space-y-3 text-xs">
        {!gh && !error && (
          <div className="flex items-center gap-2 text-zinc-500">
            <Spinner /> checking sign-in…
          </div>
        )}

        {gh?.signedIn && !waiting && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-[var(--color-accent)]" />
              <span>
                Signed in{gh.user ? <> as <span className="font-semibold">{gh.user}</span></> : null}
              </span>
              <Badge tone="accent">{gh.source === "env" ? "GH_TOKEN" : "gh CLI"}</Badge>
            </div>
            <p className="text-zinc-500">Code search is on and GitHub's limits are higher.</p>
            {gh.source === "env" ? (
              <p className="text-zinc-500">The token comes from GH_TOKEN or GITHUB_TOKEN where skills ui was started. Unset it there to sign out.</p>
            ) : (
              <Button variant="danger" onClick={() => void act("logout")} disabled={busy}>
                {busy ? <Spinner /> : null} Sign out
              </Button>
            )}
          </div>
        )}

        {gh && !gh.signedIn && !waiting && (
          <div className="space-y-3">
            <p>
              Not signed in. Without GitHub, <span className="font-medium">code search is off</span> and searches hit lower limits.
            </p>
            <p className="text-zinc-500">
              Sign-in runs <code className="rounded bg-zinc-200/70 px-1 dark:bg-zinc-800">gh auth login</code> on this computer. You approve a one-time code on github.com, and gh
              keeps the token in its own credential store. This app never sees your password, and the token never reaches the browser.
            </p>
            {failed && gh.login.message && <ErrorBox>{gh.login.message}</ErrorBox>}
            <Button variant="primary" onClick={() => void act("login")} disabled={busy}>
              {busy ? <Spinner /> : null} {failed ? "Try again" : "Sign in with GitHub"}
            </Button>
          </div>
        )}

        {waiting && gh.login.code && (
          <div className="space-y-3">
            <ol className="list-decimal space-y-1 pl-4 text-zinc-600 dark:text-zinc-400">
              <li>Copy this one-time code (it's already on your clipboard).</li>
              <li>Open GitHub, paste the code and approve.</li>
            </ol>
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 font-mono text-lg font-semibold tracking-widest select-all dark:border-zinc-700 dark:bg-zinc-800">
                {gh.login.code}
              </span>
              <Button onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</Button>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="primary" onClick={() => window.open(gh.login.url ?? "https://github.com/login/device", "_blank", "noopener,noreferrer")}>
                Open GitHub ↗
              </Button>
              <Button variant="ghost" onClick={() => void act("cancel")} disabled={busy}>
                Cancel
              </Button>
            </div>
            <div className="flex items-center gap-2 text-zinc-500">
              <Spinner /> waiting for you to approve on GitHub… this window updates by itself.
            </div>
          </div>
        )}

        {error && <ErrorBox>{error}</ErrorBox>}
      </div>
    </Sheet>
  );
}

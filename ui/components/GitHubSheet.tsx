"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getJson, postJson, type GitHubState } from "../lib/client.ts";
import { Sheet } from "./Sheet.tsx";
import { Badge, Button, ErrorBox, Spinner, StatusDot } from "./ui.tsx";

/**
 * Sign in to GitHub with a device flow (gh's when gh is installed, else the app's own): show the one-time code,
 * open github.com/login/device, and poll until the user approves it there. The token never reaches the browser.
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
      <div className="space-y-4 text-desc">
        {!gh && !error && (
          <div className="flex items-center gap-2 text-fg-3">
            <Spinner /> checking sign-in…
          </div>
        )}

        {gh?.signedIn && !waiting && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <StatusDot className="bg-success" />
              <span>
                Signed in{gh.user ? <> as <span className="font-semibold">{gh.user}</span></> : null}
              </span>
              <Badge>{gh.source === "env" ? "GH_TOKEN" : gh.source === "app" ? "this app" : "gh CLI"}</Badge>
            </div>
            <p className="text-fg-2">Code search is on and GitHub's limits are higher.</p>
            {gh.source === "env" ? (
              <p className="text-fg-2">The token comes from GH_TOKEN or GITHUB_TOKEN where skills ui was started. Unset it there to sign out.</p>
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
            <p className="text-fg-2">
              You approve a one-time code on github.com. If the GitHub CLI (gh) is installed, it signs in and keeps the token; otherwise this app keeps a read-only token (public data
              only) in ~/.skill-manager. This app never sees your password, and the token never reaches the browser.
            </p>
            {failed && gh.login.message && <ErrorBox>{gh.login.message}</ErrorBox>}
            <Button variant="primary" onClick={() => void act("login")} disabled={busy}>
              {busy ? <Spinner /> : null} {failed ? "Try again" : "Sign in with GitHub"}
            </Button>
          </div>
        )}

        {waiting && gh.login.code && (
          <div className="space-y-3">
            <ol className="list-decimal space-y-1 pl-4 text-fg-2">
              <li>Copy this one-time code.</li>
              <li>Open GitHub, paste the code and approve.</li>
            </ol>
            <div className="flex items-center gap-2">
              <span className="rounded-control border border-line-strong bg-bg px-4 py-2 font-mono text-lg font-semibold tracking-widest select-all">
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
            <div className="flex items-center gap-2 text-fg-3">
              <Spinner /> waiting for you to approve on GitHub… this window updates by itself.
            </div>
          </div>
        )}

        {error && <ErrorBox>{error}</ErrorBox>}
      </div>
    </Sheet>
  );
}

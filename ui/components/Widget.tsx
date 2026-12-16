"use client";

import { useCallback, useEffect, useState } from "react";
import { getJson, postStream, type InstalledData, type Status, type UpdateOutcome } from "../lib/client.ts";
import { FindTab } from "./FindTab.tsx";
import { GitHubSheet } from "./GitHubSheet.tsx";
import { InstalledTab } from "./InstalledTab.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";
import { UpdatesTab } from "./UpdatesTab.tsx";
import { MOTION, StatusDot } from "./ui.tsx";

type Tab = "find" | "installed" | "updates";

export interface UpdatesState {
  checking: boolean;
  progress: string;
  results: UpdateOutcome[] | null;
  error: string;
  checkedAt: number;
}

export function Widget() {
  const [tab, setTab] = useState<Tab>("find");
  const [status, setStatus] = useState<Status | null>(null);
  const [installed, setInstalled] = useState<InstalledData | null>(null);
  const [installedError, setInstalledError] = useState("");
  const [updates, setUpdates] = useState<UpdatesState>({ checking: false, progress: "", results: null, error: "", checkedAt: 0 });
  const [toast, setToast] = useState("");
  const [showGitHub, setShowGitHub] = useState(false);

  const loadInstalled = useCallback(async () => {
    try {
      setInstalled(await getJson<InstalledData>("/api/installed"));
      setInstalledError("");
    } catch (e) {
      setInstalledError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const checkUpdates = useCallback(async () => {
    setUpdates((u) => ({ ...u, checking: true, progress: "checking upstream…", error: "" }));
    try {
      const results = await postStream<UpdateOutcome[]>("/api/update", { check: true }, (m) => setUpdates((u) => ({ ...u, progress: m })));
      setUpdates({ checking: false, progress: "", results, error: "", checkedAt: Date.now() });
    } catch (e) {
      setUpdates((u) => ({ ...u, checking: false, progress: "", error: e instanceof Error ? e.message : String(e) }));
    }
  }, []);

  /** After anything changes skills on disk: reload the inventory and re-check updates. */
  const changed = useCallback(
    (message?: string) => {
      if (message) setToast(message);
      void loadInstalled();
      void checkUpdates();
    },
    [loadInstalled, checkUpdates],
  );

  const loadStatus = useCallback(() => {
    getJson<Status>("/api/status").then(setStatus, () => setStatus(null));
  }, []);

  useEffect(() => {
    loadStatus();
    void loadInstalled();
    void checkUpdates();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, [loadStatus, loadInstalled, checkUpdates]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const available = updates.results?.filter((r) => r.status === "available").length ?? 0;
  const installedCount = installed?.tools.reduce((n, t) => n + t.skills.length, 0);

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col">
      <header className="shrink-0 border-b border-line bg-card px-4 pt-3">
        <div className="flex items-center gap-2">
          <Logo />
          <h1 className="text-sm font-semibold tracking-tight">Skills</h1>
          <div className="ml-auto flex items-center gap-2 text-xs text-fg-3">
            {status && (
              <>
                <Dot on={status.ai.on} label={status.ai.on ? status.ai.model : "keyword ranking"} title={status.ai.on ? `AI ranking with ${status.ai.model} via ${status.ai.host}` : `No AI step: ${status.ai.reason}`} />
                <button onClick={() => setShowGitHub(true)} className={`flex h-7 items-center rounded-control px-2 hover:bg-hover hover:text-fg ${MOTION}`}>
                  <Dot
                    on={status.githubSignedIn}
                    label={status.githubSignedIn ? "GitHub" : "Sign in to GitHub"}
                    title={status.githubSignedIn ? "Signed in: code search on. Click to manage." : "Not signed in: code search off, lower limits. Click to sign in."}
                  />
                </button>
              </>
            )}
            <ThemeToggle />
          </div>
        </div>
        <nav className="mt-3 flex gap-1" role="tablist">
          <TabButton active={tab === "find"} onClick={() => setTab("find")}>
            Find
          </TabButton>
          <TabButton active={tab === "installed"} onClick={() => setTab("installed")} count={installedCount}>
            Installed
          </TabButton>
          <TabButton active={tab === "updates"} onClick={() => setTab("updates")} count={available || undefined} highlight={available > 0}>
            Updates
          </TabButton>
        </nav>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto">
        <div hidden={tab !== "find"}>
          <FindTab status={status} onChanged={changed} />
        </div>
        <div hidden={tab !== "installed"}>
          <InstalledTab data={installed} error={installedError} onReload={loadInstalled} onChanged={changed} />
        </div>
        <div hidden={tab !== "updates"}>
          <UpdatesTab state={updates} onCheck={checkUpdates} onChanged={changed} />
        </div>
      </main>

      {showGitHub && (
        <GitHubSheet
          onClose={() => setShowGitHub(false)}
          onChanged={(message) => {
            if (message) setToast(message);
            loadStatus();
          }}
        />
      )}

      {toast && (
        <div role="status" className="flex shrink-0 animate-fade-in items-center gap-2 border-t border-line bg-card px-4 py-3 text-desc text-fg">
          <StatusDot className="bg-info" />
          {toast}
        </div>
      )}
    </div>
  );
}

/** public/icon.svg drawn with the theme tokens, so it sits right in light and dark. */
function Logo() {
  return (
    <svg viewBox="0 0 64 64" className="size-5" aria-hidden>
      <rect x="14" y="14" width="16" height="16" rx="4" fill="var(--accent)" />
      <rect x="34" y="14" width="16" height="16" rx="4" fill="var(--muted)" />
      <rect x="14" y="34" width="16" height="16" rx="4" fill="var(--muted)" />
      <path d="M42 36v12M36 42h12" stroke="var(--info)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function Dot({ on, label, title }: { on: boolean; label: string; title: string }) {
  return (
    <span className="flex items-center gap-2" title={title}>
      <StatusDot className={on ? "bg-success" : "bg-muted"} />
      {label}
    </span>
  );
}

function TabButton({ active, onClick, children, count, highlight }: { active: boolean; onClick: () => void; children: string; count?: number | undefined; highlight?: boolean }) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`-mb-px flex items-center gap-2 border-b-2 px-3 pb-2 text-sm ${MOTION} ${
        active ? "border-accent font-medium text-fg" : "border-transparent text-fg-3 hover:text-fg"
      }`}
    >
      {children}
      {count !== undefined && (
        <span
          className={`rounded-full px-2 text-xs leading-5 font-medium tabular-nums ${highlight ? "bg-[color-mix(in_srgb,var(--info)_10%,transparent)] text-info" : "bg-raised text-fg-3"}`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

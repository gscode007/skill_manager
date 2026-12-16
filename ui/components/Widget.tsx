"use client";

import { useCallback, useEffect, useState } from "react";
import { getJson, postStream, type InstalledData, type Status, type UpdateOutcome } from "../lib/client.ts";
import { FindTab } from "./FindTab.tsx";
import { GitHubSheet } from "./GitHubSheet.tsx";
import { InstalledTab } from "./InstalledTab.tsx";
import { UpdatesTab } from "./UpdatesTab.tsx";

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
      <header className="shrink-0 border-b border-zinc-200 px-3 pt-2.5 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <img src="/icon.svg" alt="" className="size-5" />
          <h1 className="text-sm font-semibold tracking-tight">Skills</h1>
          <div className="ml-auto flex items-center gap-3 text-[11px] text-zinc-500">
            {status && (
              <>
                <Dot on={status.ai.on} label={status.ai.on ? status.ai.model : "keyword ranking"} title={status.ai.on ? `AI ranking with ${status.ai.model} via ${status.ai.host}` : `No AI step: ${status.ai.reason}`} />
                <button onClick={() => setShowGitHub(true)} className="rounded px-1 py-0.5 hover:bg-zinc-200/60 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200">
                  <Dot
                    on={status.githubSignedIn}
                    label={status.githubSignedIn ? "GitHub" : "Sign in to GitHub"}
                    title={status.githubSignedIn ? "Signed in: code search on. Click to manage." : "Not signed in: code search off, lower limits. Click to sign in."}
                  />
                </button>
              </>
            )}
          </div>
        </div>
        <nav className="mt-2 flex gap-1" role="tablist">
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
        <div role="status" className="shrink-0 border-t border-zinc-200 bg-[var(--color-accent-soft)] px-3 py-2 text-xs dark:border-zinc-800">
          {toast}
        </div>
      )}
    </div>
  );
}

function Dot({ on, label, title }: { on: boolean; label: string; title: string }) {
  return (
    <span className="flex items-center gap-1" title={title}>
      <span className={`size-1.5 rounded-full ${on ? "bg-[var(--color-accent)]" : "bg-zinc-400"}`} />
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
      className={`-mb-px flex items-center gap-1.5 border-b-2 px-2.5 pb-1.5 text-[13px] ${
        active ? "border-[var(--color-accent)] font-medium text-zinc-900 dark:text-zinc-50" : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
      }`}
    >
      {children}
      {count !== undefined && (
        <span className={`rounded-full px-1.5 text-[10px] tabular-nums ${highlight ? "bg-[var(--color-accent)] text-white dark:text-zinc-900" : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"}`}>{count}</span>
      )}
    </button>
  );
}

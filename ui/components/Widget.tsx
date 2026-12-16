"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { getJson, postStream, type InstalledData, type Status, type UpdateOutcome } from "../lib/client.ts";
import { FindTab } from "./FindTab.tsx";
import { GitHubSheet } from "./GitHubSheet.tsx";
import { InstalledTab } from "./InstalledTab.tsx";
import { CleanupPanel } from "./CleanupPanel.tsx";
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
  const allSkills = installed?.tools.flatMap((t) => t.skills) ?? [];

  const statusBits = status && (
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
  );

  return (
    <div className="flex h-full">
      {/* Dashboard sidebar from 768px; the narrow tray window keeps the top tabs below. */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-sidebar md:flex">
        <div className="flex h-14 items-center gap-2 px-4">
          <Logo />
          <h1 className="text-sm font-semibold tracking-tight">Skills</h1>
        </div>
        <nav className="space-y-1 px-2" aria-label="Sections">
          <SideItem active={tab === "find"} onClick={() => setTab("find")} icon={<SearchIcon />}>
            Find
          </SideItem>
          <SideItem active={tab === "installed"} onClick={() => setTab("installed")} icon={<StackIcon />} count={installedCount}>
            Installed
          </SideItem>
          <SideItem active={tab === "updates"} onClick={() => setTab("updates")} icon={<RefreshIcon />} count={available || undefined} highlight={available > 0}>
            Updates
          </SideItem>
        </nav>
        {installed && (
          <div className="mt-6 px-2">
            <p className="mb-2 px-3 text-xs text-fg-3">Tools</p>
            <ul className="space-y-1">
              {installed.tools.map((t) => (
                <li key={t.tool}>
                  <button
                    onClick={() => setTab("installed")}
                    title={t.detected ? `${t.skills.length} skills for ${t.label}` : `${t.label} not found on this machine`}
                    className={`flex h-8 w-full items-center gap-2 rounded-control px-3 text-sm text-fg-2 hover:bg-hover hover:text-fg ${MOTION}`}
                  >
                    <StatusDot className={t.detected ? "bg-success" : "bg-muted"} />
                    <span className="truncate">{t.label}</span>
                    <span className="ml-auto font-mono text-xs text-fg-3 tabular-nums">{t.skills.length}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 text-xs text-fg-3">
          {statusBits}
          <span className="ml-auto">
            <ThemeToggle />
          </span>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="shrink-0 border-b border-line bg-card px-4 pt-3 sm:px-6 md:hidden">
          <div className="flex items-center gap-2">
            <Logo />
            <h1 className="text-sm font-semibold tracking-tight">Skills</h1>
            <div className="ml-auto flex items-center gap-2 text-xs text-fg-3">
              {statusBits}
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

        {/* Tabs pad themselves by 16px; this adds 8 (sm) or 16 (lg). */}
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1440px] sm:px-2 lg:px-4">
            <div hidden={tab !== "find"}>
              <div className="hidden px-4 pt-4 md:block">
                <h2 className="mb-3 text-lg font-medium">Find skills</h2>
                <div className="flex divide-x divide-line overflow-hidden rounded-card border border-line bg-card">
                  <Stat label="Installed" value={installedCount} note={installed ? `across ${installed.tools.filter((t) => t.skills.length).length} tools` : ""} onClick={() => setTab("installed")} />
                  <Stat
                    label="Updates waiting"
                    value={updates.results ? available : undefined}
                    note={updates.checking ? "checking…" : available ? "from upstream repos" : "all up to date"}
                    onClick={() => setTab("updates")}
                  />
                  <Stat label="Added with Skills" value={installed ? allSkills.filter((s) => s.managed).length : undefined} note="installed through this app" onClick={() => setTab("installed")} />
                  <Stat
                    label="Need attention"
                    value={installed ? allSkills.filter((s) => s.problems.length).length : undefined}
                    note="skills with frontmatter problems"
                    onClick={() => setTab("installed")}
                  />
                </div>
              </div>
              <FindTab status={status} onChanged={changed} />
            </div>
            <div hidden={tab !== "installed"}>
              {installed && <CleanupPanel reloadKey={installed} onChanged={changed} />}
              <InstalledTab data={installed} error={installedError} onReload={loadInstalled} onChanged={changed} />
            </div>
            <div hidden={tab !== "updates"}>
              <UpdatesTab state={updates} onCheck={checkUpdates} onChanged={changed} />
            </div>
          </div>
        </main>

        {toast && (
          <div role="status" className="flex shrink-0 animate-fade-in items-center gap-2 border-t border-line bg-card px-4 py-3 text-desc text-fg">
            <StatusDot className="bg-info" />
            {toast}
          </div>
        )}
      </div>

      {showGitHub && (
        <GitHubSheet
          onClose={() => setShowGitHub(false)}
          onChanged={(message) => {
            if (message) setToast(message);
            loadStatus();
          }}
        />
      )}
    </div>
  );
}

/** A dashboard figure: label, number, what it means. Clicking opens the tab behind it. */
function Stat({ label, value, note, onClick }: { label: string; value: number | undefined; note: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`min-w-0 flex-1 px-4 py-3 text-left hover:bg-hover ${MOTION}`}>
      <p className="truncate text-xs text-fg-3">{label}</p>
      <p className="mt-1 flex items-baseline gap-2">
        {/* A zero is good news or nothing to do, so it steps back. */}
        <span className={`text-xl leading-7 font-medium tabular-nums ${value ? "text-fg" : "text-fg-3"}`}>{value ?? "–"}</span>
        <span className="hidden truncate text-xs text-fg-3 lg:inline">{note}</span>
      </p>
    </button>
  );
}

function SideItem({ active, onClick, icon, children, count, highlight }: { active: boolean; onClick: () => void; icon: ReactNode; children: string; count?: number | undefined; highlight?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex h-9 w-full items-center gap-2 rounded-control px-3 text-sm ${MOTION} ${active ? "bg-raised font-medium text-fg" : "text-fg-2 hover:bg-hover hover:text-fg"}`}
    >
      <span className="flex w-4 justify-center text-fg-3">{icon}</span>
      {children}
      {count !== undefined && <span className={`ml-auto font-mono text-xs tabular-nums ${highlight ? "text-info" : "text-fg-3"}`}>{count}</span>}
    </button>
  );
}

const ICON = { viewBox: "0 0 24 24", className: "size-4", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const SearchIcon = () => (
  <svg {...ICON}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);
const StackIcon = () => (
  <svg {...ICON}>
    <path d="m12 3 9 5-9 5-9-5 9-5z" />
    <path d="m3 13 9 5 9-5" />
  </svg>
);
const RefreshIcon = () => (
  <svg {...ICON}>
    <path d="M20 11a8 8 0 0 0-14.6-4.5L4 8" />
    <path d="M4 4v4h4" />
    <path d="M4 13a8 8 0 0 0 14.6 4.5L20 16" />
    <path d="M20 20v-4h-4" />
  </svg>
);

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

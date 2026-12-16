"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ago, postStream, TOOL_LABEL, type FindResult, type ScoredCandidate, type Status, type TrendingResult } from "../lib/client.ts";
import { InstallPanel } from "./InstallPanel.tsx";
import { PreviewSheet } from "./PreviewSheet.tsx";
import { ProgressLog } from "./Sheet.tsx";
import { Badge, Button, Empty, ErrorBox, INPUT, MOTION, Spinner } from "./ui.tsx";

export function FindTab({ status, onChanged }: { status: Status | null; onChanged: (message?: string) => void }) {
  const [query, setQuery] = useState("");
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [result, setResult] = useState<FindResult | null>(null);
  const [error, setError] = useState("");
  const [project, setProject] = useState(false);
  const [installing, setInstalling] = useState<ScoredCandidate | null>(null);
  const [previewing, setPreviewing] = useState<ScoredCandidate | null>(null);
  const [justInstalled, setJustInstalled] = useState<Set<string>>(new Set());
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => setRecent(loadRecent()), []);

  const search = (e: FormEvent) => {
    e.preventDefault();
    void run(query);
  };

  const run = async (raw: string) => {
    const q = raw.trim();
    if (!q || running) return;
    setQuery(q);
    setRecent(saveRecent(q));
    setRunning(true);
    setLines([]);
    setError("");
    setResult(null);
    try {
      setResult(await postStream<FindResult>("/api/find", { query: q }, (m) => setLines((l) => [...l, m])));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  };

  const installed = useCallback(
    (message: string) => {
      if (installing) setJustInstalled((s) => new Set(s).add(installing.url));
      onChanged(message);
    },
    [installing, onChanged],
  );

  const modeNote = result ? (result.mode === "ai" ? `ranked by ${status?.ai.model ?? "DeepSeek"}` : "keyword ranking") : "";
  const byName = result?.results.filter((c) => c.nameMatch) ?? [];
  const suggestions = result?.results.filter((c) => !c.nameMatch) ?? [];
  // The server orders strong matches before good ones; older servers send no tier, so treat those as strong.
  const strong = suggestions.filter((c) => c.tier !== "good");
  const good = suggestions.filter((c) => c.tier === "good");
  // Older servers don't send `more`.
  const more = result?.more ?? [];

  // Show tool support and the match score only where they tell results apart.
  const all = result ? [...result.results, ...more, ...result.alreadyInstalled] : [];
  const show: Show = {
    tools: new Set(all.map((c) => [...c.tools].sort().join(","))).size > 1,
    rel: new Set([...byName, ...suggestions, ...more].map((c) => c.relevance)).size > 1,
  };
  // The one filled Install button goes to the best result you don't have yet.
  const topUrl = [...byName, ...suggestions].find((c) => !justInstalled.has(c.url))?.url;
  const card = (c: ScoredCandidate, n?: number, installed?: boolean) => (
    <Card key={c.url} c={c} n={n} show={show} top={c.url === topUrl} installed={installed ?? justInstalled.has(c.url)} onInstall={() => setInstalling(c)} onPreview={() => setPreviewing(c)} />
  );

  return (
    <div className="space-y-4 p-4">
      <form onSubmit={search} className="flex gap-2">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="What should the skill do?"
          aria-label="What should the skill do?"
          className={`flex-1 ${INPUT}`}
        />
        <Button variant="primary" type="submit" disabled={running || !query.trim()} className="h-auto min-w-16">
          {running ? <Spinner /> : "Find"}
        </Button>
      </form>

      {recent.length > 0 && !running && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-fg-3">Recent</span>
          {recent.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void run(q)}
              className={`h-7 max-w-64 truncate rounded-control border border-line px-3 text-desc text-fg-2 hover:border-line-strong hover:text-fg ${MOTION}`}
            >
              {q}
            </button>
          ))}
          <button type="button" onClick={() => setRecent(saveRecent(null))} className={`h-7 px-2 text-xs text-fg-3 hover:text-fg ${MOTION}`}>
            Clear
          </button>
        </div>
      )}

      <div className="flex items-center gap-4 text-desc text-fg-2">
        <span className="font-medium">Install to</span>
        <label className="flex items-center gap-2">
          <input type="radio" name="scope" checked={!project} onChange={() => setProject(false)} className="accent-accent" /> global
        </label>
        <label className="flex min-w-0 items-center gap-2" title={status?.projectDir}>
          <input type="radio" name="scope" checked={project} onChange={() => setProject(true)} className="accent-accent" />
          <span className="truncate">project {status ? <span className="font-mono text-xs text-fg-3">{status.projectDir}</span> : ""}</span>
        </label>
      </div>

      {running && <ProgressLog lines={lines} />}
      {error && <ErrorBox>{error}</ErrorBox>}

      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <p className="text-xs text-fg-3">
              {result.results.length} result{result.results.length === 1 ? "" : "s"}
              {more.length > 0 && ` (+${more.length} more)`} · {modeNote} · {result.considered} read in {(result.elapsedMs / 1000).toFixed(1)}s
            </p>
            <button type="button" onClick={() => setResult(null)} className={`ml-auto text-xs text-fg-3 hover:text-fg ${MOTION}`}>
              Back to trending
            </button>
          </div>
          {!result.results.length && <Empty>{result.suggestion ?? "Nothing cleared the relevance bar. Try a sharper description."}</Empty>}
          {byName.length > 0 && <Group title="Matches by name">{byName.map((c, i) => card(c, i + 1))}</Group>}
          {strong.length > 0 && <Group title="Strong matches">{strong.map((c, i) => card(c, byName.length + i + 1))}</Group>}
          {good.length > 0 && <Group title="Good matches">{good.map((c, i) => card(c, byName.length + strong.length + i + 1))}</Group>}
          {more.length > 0 && (
            <details className="group">
              <summary className={`flex cursor-pointer list-none items-center gap-2 py-1 text-xs font-medium text-fg-2 hover:text-fg ${MOTION}`}>
                <span aria-hidden className="inline-block transition-transform group-open:rotate-90">
                  ›
                </span>
                Show {more.length} more (weaker matches)
              </summary>
              <div className="mt-3">
                <List>{more.map((c) => card(c))}</List>
              </div>
            </details>
          )}
          {result.alreadyInstalled.length > 0 && (
            <div className="pt-2">
              <p className="mb-2 text-xs text-fg-3">Already installed (left out of the ranking)</p>
              <List>{result.alreadyInstalled.map((c) => card(c, undefined, true))}</List>
            </div>
          )}
          {result.warnings.map((w, i) => (
            <p key={i} className="text-xs text-warn-ink">
              note: {w}
            </p>
          ))}
          {(result.aiSent || result.webSent) && (
            <p className="text-xs text-fg-3">
              Privacy: {[result.aiSent && `${result.aiFailed ? "tried to send" : "sent"} ${result.aiSent}`, result.webSent && `sent ${result.webSent}`].filter(Boolean).join("; ")} (nothing about
              your machine or installed skills).
            </p>
          )}
        </div>
      )}

      {!result && !running && !error && <Trending justInstalled={justInstalled} onInstall={setInstalling} onPreview={setPreviewing} />}

      {previewing && (
        <PreviewSheet
          key={previewing.url}
          url={previewing.url}
          name={previewing.name}
          installed={justInstalled.has(previewing.url) || (!!previewing.installed && !previewing.upgrade)}
          onClose={() => setPreviewing(null)}
          onInstall={() => {
            setInstalling(previewing);
            setPreviewing(null);
          }}
        />
      )}

      {installing && (
        <InstallPanel key={installing.url} target={installing.url} name={installing.name} project={project} onClose={() => setInstalling(null)} onInstalled={installed} />
      )}
    </div>
  );
}

const RECENT_KEY = "skills.recentSearches";
const RECENT_MAX = 8;

/** Recent searches live in this app's local storage only. */
function loadRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

/** Put `q` first (case-insensitive dedupe); `null` clears the list. Returns the new list. */
function saveRecent(q: string | null): string[] {
  const next = q === null ? [] : [q, ...loadRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // storage full or blocked: keep it for this session only
  }
  return next;
}

/** Empty-state feed: new skill repos gaining stars fast or posted on Hacker News, useful-but-underused first. */
function Trending({ justInstalled, onInstall, onPreview }: { justInstalled: Set<string>; onInstall: (c: ScoredCandidate) => void; onPreview: (c: ScoredCandidate) => void }) {
  const [data, setData] = useState<TrendingResult | null>(null);
  const [line, setLine] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    postStream<TrendingResult>("/api/trending", {}, (m) => live && setLine(m)).then(
      (r) => live && setData(r),
      (e: unknown) => live && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
    };
  }, []);

  const items = data?.items ?? [];
  const show: Show = { tools: new Set(items.map((c) => [...c.tools].sort().join(","))).size > 1, rel: false };
  return (
    <section className="space-y-2">
      <div className="flex items-baseline gap-3">
        <h3 className="text-sm font-medium text-fg">Trending and underused</h3>
        <p className="text-xs text-fg-3">New skill repos gaining stars fast or posted on Hacker News. Skills you have are left out.</p>
      </div>
      {error && <ErrorBox>Couldn&apos;t load trending skills: {error}</ErrorBox>}
      {!data && !error && (
        <p className="flex items-center gap-2 py-4 text-desc text-fg-3">
          <Spinner /> {line || "looking for trending skills"}
        </p>
      )}
      {data && !items.length && <Empty>Nothing new is trending right now. Describe what you want a skill to do above.</Empty>}
      {items.length > 0 && (
        <List>
          {items.map((c) => (
            <Card key={c.url} c={c} show={show} top={false} feed installed={justInstalled.has(c.url)} onInstall={() => onInstall(c)} onPreview={() => onPreview(c)} />
          ))}
        </List>
      )}
      {data?.webSent && <p className="text-xs text-fg-3">Privacy: sent {data.webSent} (nothing about your machine or installed skills).</p>}
    </section>
  );
}

interface Show {
  tools: boolean;
  rel: boolean;
}

/**
 * Rows share one grid. At lg they read as a registry table (rank, skill, repository, stars, updated, action);
 * below that, the repository and dates fold into a meta line under the description.
 */
const COLS = "grid-cols-[1rem_minmax(0,1fr)_auto] gap-x-3 lg:grid-cols-[1rem_minmax(0,1fr)_minmax(0,14rem)_4.5rem_4rem_5.5rem_5.5rem] lg:gap-x-6";

const fmtCompact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
/** skills.sh installs as 173K; a dash when the skill wasn't looked up. */
const installsText = (c: ScoredCandidate) => (c.signals?.installs === undefined ? "–" : fmtCompact.format(c.signals.installs));

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-medium text-fg-3">{title}</h3>
      <List>{children}</List>
    </section>
  );
}

function List({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-card shadow-card">
      <div aria-hidden className={`hidden border-b border-line px-4 py-2 text-xs text-fg-3 lg:grid ${COLS}`}>
        <span />
        <span>Skill</span>
        <span>Repository</span>
        <span className="text-right" title="Installs through skills.sh">
          Installs
        </span>
        <span className="text-right">Stars</span>
        <span>Updated</span>
        <span />
      </div>
      <ol className="divide-y divide-line">{children}</ol>
    </div>
  );
}

function Star() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3z" />
    </svg>
  );
}

/** `feed`: the trending list, where every row is trending, so that label would say nothing. */
function Card({ c, n, show, top, feed, installed, onInstall, onPreview }: { c: ScoredCandidate; n?: number | undefined; show: Show; top: boolean; feed?: boolean; installed: boolean; onInstall: () => void; onPreview: () => void }) {
  const tools = show.tools ? c.tools.map((t) => TOOL_LABEL[t] ?? t).join(", ") : "";
  return (
    <li className={`grid items-start px-4 py-4 hover:bg-hover ${MOTION} ${COLS}`}>
      <span className="text-right font-mono text-xs leading-5 text-fg-3 tabular-nums">{n ?? ""}</span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onPreview} title="Preview: files, SKILL.md and security scan" className="min-w-0 truncate text-left text-title font-medium underline-offset-4 hover:underline">
            {c.name}
          </button>
          {installed && <Badge tone="success">Installed{c.installed && c.installed.as !== c.name ? ` as ${c.installed.as}` : ""}</Badge>}
          {c.upgrade && <Badge tone="info">update available</Badge>}
          {c.trending && !feed && (
            <Badge tone="info" title={`${c.signals?.hnRecentPoints ?? 0} Hacker News points in the last 30 days`}>
              Trending
            </Badge>
          )}
          {c.underused && (
            <Badge tone="warn" title="Strong, well-made match with real attention (stars or posts) but few installs so far">
              Underused
            </Badge>
          )}
        </div>
        <p className={`mt-1 text-desc text-fg-2 ${top ? "line-clamp-3" : "line-clamp-2"}`} title={c.why}>
          {c.why}
        </p>
        <p className={`mt-2 flex flex-wrap gap-x-3 font-mono text-xs text-fg-3 ${tools || show.rel || c.starsPerDay ? "" : "lg:hidden"}`}>
          <span className="truncate lg:hidden">{c.repo}</span>
          {c.signals?.installs !== undefined && <span className="tabular-nums lg:hidden">{installsText(c)} installs</span>}
          {c.meta && (
            <span className="flex items-center gap-1 tabular-nums lg:hidden">
              <Star />
              {c.meta.stars}
            </span>
          )}
          {c.meta && <span className="lg:hidden">updated {ago(c.meta.pushedAt)}</span>}
          {c.starsPerDay ? <span title="GitHub stars per day since the repo was created">+{c.starsPerDay} stars/day</span> : null}
          {tools && <span>{tools}</span>}
          {show.rel && <span title="relevance (0–10)">{c.relevance} match</span>}
        </p>
      </div>
      <span className="hidden truncate font-mono text-xs leading-5 text-fg-2 lg:block" title={c.repo}>
        {c.repo}
      </span>
      <span className="hidden text-right font-mono text-xs leading-5 text-fg-2 tabular-nums lg:block">{installsText(c)}</span>
      <span className="hidden items-center justify-end gap-1 font-mono text-xs leading-5 text-fg-2 tabular-nums lg:flex">
        {c.meta && (
          <>
            <Star />
            {c.meta.stars}
          </>
        )}
      </span>
      <span className="hidden text-xs leading-5 text-fg-2 lg:block">{c.meta ? ago(c.meta.pushedAt) : ""}</span>
      <div className="-my-1 justify-self-end">
        {(!installed || c.upgrade) && (
          <Button variant={top ? "primary" : "secondary"} size="sm" onClick={onInstall}>
            {c.upgrade ? "Update" : "Install"}
          </Button>
        )}
      </div>
    </li>
  );
}

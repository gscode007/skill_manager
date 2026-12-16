"use client";

import { useCallback, useState, type FormEvent } from "react";
import { ago, postStream, TOOL_LABEL, type FindResult, type ScoredCandidate, type Status } from "../lib/client.ts";
import { InstallPanel } from "./InstallPanel.tsx";
import { ProgressLog } from "./Sheet.tsx";
import { Badge, Button, Empty, ErrorBox, Spinner } from "./ui.tsx";

export function FindTab({ status, onChanged }: { status: Status | null; onChanged: (message?: string) => void }) {
  const [query, setQuery] = useState("");
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [result, setResult] = useState<FindResult | null>(null);
  const [error, setError] = useState("");
  const [project, setProject] = useState(false);
  const [installing, setInstalling] = useState<ScoredCandidate | null>(null);
  const [justInstalled, setJustInstalled] = useState<Set<string>>(new Set());

  const search = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q || running) return;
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

  return (
    <div className="space-y-3 px-3 py-3">
      <form onSubmit={search} className="flex gap-2">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Describe the skill, e.g. turn a website into a design system"
          aria-label="What should the skill do?"
          className="h-8 min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2.5 text-[13px] outline-none placeholder:text-zinc-400 focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent-soft)] dark:border-zinc-700 dark:bg-zinc-800"
        />
        <Button variant="primary" type="submit" disabled={running || !query.trim()} className="h-8 px-3">
          {running ? <Spinner /> : "Find"}
        </Button>
      </form>

      <div className="flex items-center gap-3 text-[11px] text-zinc-500">
        <span>Install to</span>
        <label className="flex items-center gap-1">
          <input type="radio" name="scope" checked={!project} onChange={() => setProject(false)} className="accent-[var(--color-accent)]" /> global
        </label>
        <label className="flex min-w-0 items-center gap-1" title={status?.projectDir}>
          <input type="radio" name="scope" checked={project} onChange={() => setProject(true)} className="accent-[var(--color-accent)]" />
          <span className="truncate">project {status ? <span className="font-mono">{status.projectDir}</span> : ""}</span>
        </label>
      </div>

      {running && <ProgressLog lines={lines} />}
      {error && <ErrorBox>{error}</ErrorBox>}

      {result && (
        <div className="space-y-2">
          <p className="text-[11px] text-zinc-500">
            {result.results.length} result{result.results.length === 1 ? "" : "s"} · {modeNote} · {result.considered} read in {(result.elapsedMs / 1000).toFixed(1)}s
          </p>
          {!result.results.length && <Empty>{result.suggestion ?? "Nothing cleared the relevance bar. Try a sharper description."}</Empty>}
          <ol className="space-y-2">
            {result.results.map((c, i) => (
              <Card key={c.url} c={c} n={i + 1} installed={justInstalled.has(c.url)} onInstall={() => setInstalling(c)} />
            ))}
          </ol>
          {result.alreadyInstalled.length > 0 && (
            <div className="pt-1">
              <p className="mb-1 text-[11px] text-zinc-500">Already installed (left out of the ranking)</p>
              <ol className="space-y-2">
                {result.alreadyInstalled.map((c) => (
                  <Card key={c.url} c={c} installed onInstall={() => setInstalling(c)} />
                ))}
              </ol>
            </div>
          )}
          {result.warnings.map((w, i) => (
            <p key={i} className="text-[11px] text-amber-700 dark:text-amber-400">
              note: {w}
            </p>
          ))}
          {result.aiSent && (
            <p className="text-[11px] text-zinc-500">
              Privacy: {result.aiFailed ? "tried to send" : "sent"} {result.aiSent} (nothing about your machine or installed skills).
            </p>
          )}
        </div>
      )}

      {!result && !running && !error && <Empty>Describe what you want a skill to do. Results are ranked for relevance, and skills you already have are left out.</Empty>}

      {installing && (
        <InstallPanel key={installing.url} target={installing.url} name={installing.name} project={project} onClose={() => setInstalling(null)} onInstalled={installed} />
      )}
    </div>
  );
}

function Card({ c, n, installed, onInstall }: { c: ScoredCandidate; n?: number; installed?: boolean; onInstall: () => void }) {
  return (
    <li className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-800/40">
      <div className="flex items-start gap-2">
        {n !== undefined && <span className="mt-px w-4 shrink-0 text-right text-[11px] text-zinc-400 tabular-nums">{n}</span>}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <a href={c.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">
              {c.name}
            </a>
            {installed && <Badge tone="accent">Installed{c.installed && c.installed.as !== c.name ? ` as ${c.installed.as}` : ""}</Badge>}
            {c.upgrade && <Badge tone="warn">update available</Badge>}
            {c.tools.map((t) => (
              <Badge key={t}>{TOOL_LABEL[t] ?? t}</Badge>
            ))}
          </div>
          <p className="mt-0.5 text-xs text-zinc-700 dark:text-zinc-300">{c.why}</p>
          <p className="mt-1 flex flex-wrap gap-x-2 text-[11px] text-zinc-500">
            <span className="truncate">{c.repo}</span>
            {c.meta && <span className="tabular-nums">★ {c.meta.stars}</span>}
            {c.meta && <span>updated {ago(c.meta.pushedAt)}</span>}
            <span title="relevance (0–10)">rel {c.relevance}</span>
          </p>
        </div>
        {(!installed || c.upgrade) && (
          <Button variant="primary" onClick={onInstall}>
            {c.upgrade ? "Update" : "Install"}
          </Button>
        )}
      </div>
    </li>
  );
}

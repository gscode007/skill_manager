"use client";

import { useEffect, useMemo, useState } from "react";
import { getJson, postJson, TOOL_LABEL, type CleanupReport, type CleanupSkill } from "../lib/client.ts";
import { Badge, Button, ErrorBox, MOTION, Spinner } from "./ui.tsx";

const fmt = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

/**
 * Installed-skill housekeeping: copies of one skill inside a tool, the longest descriptions, and
 * what the skill list costs every session. Removing moves skills to the app's trash, never deletes.
 */
export function CleanupPanel({ reloadKey, onChanged }: { reloadKey: unknown; onChanged: (message?: string) => void }) {
  const [report, setReport] = useState<CleanupReport | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState("");
  const [failures, setFailures] = useState<string[]>([]);

  useEffect(() => {
    let live = true;
    getJson<CleanupReport>("/api/cleanup").then(
      (r) => {
        if (!live) return;
        setReport(r);
        // Only identical copies start ticked. Same-name skills differ, so which to keep is your call.
        setPicked(new Set(r.duplicates.filter((g) => g.reason === "same-content").flatMap((g) => g.extra.filter((s) => !s.readOnly).map((s) => s.path))));
      },
      (e: unknown) => live && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
    };
  }, [reloadKey]);

  const byPath = useMemo(() => {
    const m = new Map<string, CleanupSkill>();
    for (const g of report?.duplicates ?? []) for (const s of [g.keep, ...g.extra]) m.set(s.path, s);
    for (const s of report?.heaviest ?? []) m.set(s.path, s);
    return m;
  }, [report]);
  const chosen = [...picked].map((p) => byPath.get(p)).filter((s): s is CleanupSkill => !!s && !s.readOnly);
  const saves = chosen.reduce((n, s) => n + s.tokens, 0);

  const toggle = (p: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(p)) n.delete(p);
      else n.add(p);
      return n;
    });

  const remove = async () => {
    setConfirming(false);
    const failed: string[] = [];
    for (const s of chosen) {
      setBusy(`moving ${s.name} to trash`);
      try {
        await postJson("/api/uninstall", { name: s.name, tool: s.tool, path: s.path, force: true });
      } catch (e) {
        failed.push(`${s.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    setBusy("");
    setFailures(failed);
    onChanged(`Moved ${chosen.length - failed.length} skill${chosen.length - failed.length === 1 ? "" : "s"} to trash (~/.skill-manager/trash).`);
  };

  if (error) return <div className="px-4 pt-4"><ErrorBox>Couldn&apos;t check for cleanup: {error}</ErrorBox></div>;
  if (!report) return null;
  const listed = report.tools.filter((t) => t.skills);

  return (
    <section className="mx-4 mt-4 rounded-card border border-line bg-card">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-hover ${MOTION}`}>
        <span className="text-sm font-medium">Cleanup</span>
        <span className="min-w-0 flex-1 truncate text-xs text-fg-3">
          {listed.map((t) => `${t.label} lists ${t.skills} skills, about ${fmt.format(t.tokens)} tokens every session`).join(" · ")}
        </span>
        {report.duplicates.length > 0 && <Badge tone="warn">{report.duplicates.length} duplicated</Badge>}
        <span aria-hidden className={`text-fg-3 transition-transform ${open ? "rotate-90" : ""}`}>
          ›
        </span>
      </button>

      {open && (
        <div className="space-y-5 border-t border-line px-4 py-4">
          <p className="text-xs text-fg-3">
            Each tool reads every installed skill&apos;s name and description at the start of a session, so each one costs a little context. Token counts are rough (about 4
            characters a token).
          </p>

          <div className="space-y-2">
            <h4 className="text-desc font-medium">
              Duplicates <span className="font-normal text-fg-3">{report.duplicates.length}</span>
            </h4>
            {!report.duplicates.length && <p className="text-desc text-fg-3">No skill is installed twice for the same tool.</p>}
            <ul className="divide-y divide-line rounded-control border border-line">
              {report.duplicates.map((g) => (
                <li key={`${g.tool}|${g.keep.path}`} className="space-y-1 px-3 py-2">
                  <p className="text-xs text-fg-3">
                    {TOOL_LABEL[g.tool] ?? g.tool} · {g.reason === "same-content" ? "identical copies" : "same name, different contents: check which one you want"}
                  </p>
                  <Row s={g.keep} note="keep" />
                  {g.extra.map((s) => (
                    <Row key={s.path} s={s} checked={picked.has(s.path)} onToggle={() => toggle(s.path)} />
                  ))}
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="text-desc font-medium">Longest descriptions</h4>
            <ul className="divide-y divide-line rounded-control border border-line">
              {report.heaviest.map((s) => (
                <li key={s.path} className="px-3 py-1">
                  <Row s={s} tool checked={picked.has(s.path)} onToggle={() => toggle(s.path)} />
                </li>
              ))}
            </ul>
          </div>

          {failures.length > 0 && <ErrorBox>{failures.join("\n")}</ErrorBox>}

          <div className="flex flex-wrap items-center gap-3">
            {busy ? (
              <span className="flex items-center gap-2 text-desc text-fg-2">
                <Spinner /> {busy}
              </span>
            ) : confirming ? (
              <>
                <span className="text-desc text-fg">
                  Move {chosen.length} skill{chosen.length === 1 ? "" : "s"} to trash? You can restore them from ~/.skill-manager/trash.
                </span>
                <Button variant="danger" onClick={() => void remove()}>
                  Move to trash
                </Button>
                <Button onClick={() => setConfirming(false)}>Cancel</Button>
              </>
            ) : (
              <>
                <Button variant="primary" disabled={!chosen.length} onClick={() => setConfirming(true)}>
                  Move {chosen.length} to trash
                </Button>
                {chosen.length > 0 && <span className="text-xs text-fg-3">saves about {fmt.format(saves)} tokens every session</span>}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function Row({ s, note, tool, checked, onToggle }: { s: CleanupSkill; note?: string; tool?: boolean; checked?: boolean; onToggle?: () => void }) {
  const lockedWhy = s.readOnly ? `comes from ${s.plugin ? `plugin ${s.plugin}` : "the tool itself"}; remove it there` : "";
  return (
    <label className={`flex items-center gap-3 py-1 text-desc ${onToggle && !s.readOnly ? "cursor-pointer" : ""}`} title={lockedWhy || s.path}>
      <span className="flex w-4 justify-center">
        {onToggle ? <input type="checkbox" checked={!!checked && !s.readOnly} disabled={s.readOnly} onChange={onToggle} className="accent-accent" /> : null}
      </span>
      <span className="font-medium">{s.name}</span>
      {note && <span className="text-xs text-fg-3">{note}</span>}
      {tool && <span className="text-xs text-fg-3">{TOOL_LABEL[s.tool] ?? s.tool}</span>}
      {s.readOnly && <span className="text-xs text-fg-3">{s.plugin ? `plugin ${s.plugin}` : "built in"}</span>}
      <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg-3">{s.path}</span>
      <span className="font-mono text-xs text-fg-3 tabular-nums">~{s.tokens}</span>
    </label>
  );
}

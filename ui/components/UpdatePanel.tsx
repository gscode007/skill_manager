"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { postJson, postStream, type UpdateOutcome } from "../lib/client.ts";
import { ScanView } from "./ScanView.tsx";
import { ProgressLog, Sheet } from "./Sheet.tsx";
import { Badge, Button, ErrorBox, Spinner } from "./ui.tsx";

/** Apply an update (one skill, or all). Each new version is re-scanned; a flagged one halts with Proceed / Cancel. */
export function UpdatePanel({ name, onClose, onChanged }: { name: string | "all"; onClose: () => void; onChanged: (message?: string) => void }) {
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [results, setResults] = useState<UpdateOutcome[] | null>(null);
  const [error, setError] = useState("");
  const started = useRef(false);

  const run = useCallback(
    async (body: { name?: string; all?: boolean; yes?: boolean }) => {
      setRunning(true);
      setError("");
      try {
        const rs = await postStream<UpdateOutcome[]>("/api/update", body, (m) => setLines((l) => [...l, m]));
        // A per-skill re-run (Proceed on one halted skill) replaces just that skill's row.
        setResults((prev) => (prev && body.name ? prev.map((p) => rs.find((r) => r.name === p.name) ?? p) : rs));
        const done = rs.filter((r) => r.status === "updated").map((r) => r.name);
        onChanged(done.length ? `Updated ${done.join(", ")}.` : undefined);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setRunning(false);
      }
    },
    [onChanged],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run(name === "all" ? { all: true } : { name });
  }, [run, name]);

  const cancel = async (skill: string) => {
    try {
      const r = await postJson<{ message: string }>("/api/cancel", { target: skill });
      setResults((prev) => prev?.map((p) => (p.name === skill ? { status: "up-to-date", name: p.name, tool: p.tool, message: `${skill}: ${r.message} Kept the installed version.` } : p)) ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Sheet title={name === "all" ? "Update all" : `Update ${name}`} onClose={onClose} canClose={!running}>
      <div className="space-y-4">
        {running && (
          <div className="flex items-center gap-2 text-desc text-fg-3">
            <Spinner /> fetching and scanning…
          </div>
        )}
        <ProgressLog lines={lines} />
        {error && <ErrorBox>{error}</ErrorBox>}
        {results?.map((r) => (
          <div key={`${r.tool}|${r.name}`} className="space-y-3 rounded-card border border-line bg-card p-5 shadow-card">
            <div className="flex items-center gap-2">
              <span className="truncate text-title font-medium">{r.name}</span>
              <Badge tone={r.status === "updated" ? "success" : r.status === "halted" || r.status === "error" ? "bad" : "plain"}>{r.status}</Badge>
            </div>
            {(r.status === "updated" || r.status === "halted") && (
              <>
                <p className="text-xs text-fg-3">
                  {r.changes.length} file change{r.changes.length === 1 ? "" : "s"}: <span className="font-mono">{r.changes.slice(0, 8).join(", ")}{r.changes.length > 8 ? ", …" : ""}</span>
                </p>
                <ScanView scan={r.scan} />
              </>
            )}
            <p className="text-desc">{r.status === "halted" ? "Halted: nothing was changed. Proceed approves exactly this downloaded version." : r.message}</p>
            {r.status === "halted" && (
              <div className="flex gap-2">
                <Button variant="danger" disabled={running} onClick={() => void run({ name: r.name, yes: true })}>
                  Proceed anyway
                </Button>
                <Button disabled={running} onClick={() => void cancel(r.name)}>
                  Cancel
                </Button>
              </div>
            )}
          </div>
        ))}
        {!running && results && (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        )}
      </div>
    </Sheet>
  );
}

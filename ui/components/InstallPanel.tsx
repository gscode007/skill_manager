"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { postJson, postStream, TOOL_LABEL, type InstallOutcome } from "../lib/client.ts";
import { ScanView } from "./ScanView.tsx";
import { ProgressLog, Sheet, Steps, type StepState } from "./Sheet.tsx";
import { Button, ErrorBox, Spinner, StatusDot } from "./ui.tsx";

interface Opts {
  yes?: boolean;
  tool?: string;
  onCollision?: "keep" | "replace" | "rename";
}

/** fetching → scanning → summary → installed, or halted with Proceed / Cancel. */
export function InstallPanel({ target, name, project, onClose, onInstalled }: { target: string; name: string; project: boolean; onClose: () => void; onInstalled: (message: string) => void }) {
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [stage, setStage] = useState(0); // 0 fetching, 1 scanning, 2 summary, 3 installed
  const [outcome, setOutcome] = useState<InstallOutcome | null>(null);
  const [error, setError] = useState("");
  const opts = useRef<Opts>({});
  const started = useRef(false);

  const run = useCallback(
    async (more: Opts) => {
      opts.current = { ...opts.current, ...more };
      setRunning(true);
      setError("");
      setOutcome(null);
      setStage(0);
      try {
        const r = await postStream<InstallOutcome>("/api/install", { target, project, ...opts.current }, (m) => {
          setLines((l) => [...l, m]);
          if (/^(scanning|AI review|using the copy)/i.test(m)) setStage(1);
        });
        setOutcome(r);
        setStage(r.status === "installed" ? 3 : 2);
        if (r.status === "installed") onInstalled(r.message);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setRunning(false);
      }
    },
    [target, project, onInstalled],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run({});
  }, [run]);

  const cancel = async () => {
    try {
      const r = await postJson<{ message: string }>("/api/cancel", { target });
      onInstalled(r.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return;
    }
    onClose();
  };

  const halted = outcome?.status === "halted";
  // A tool choice is asked before anything is downloaded, so it leaves every step untouched.
  const scanned = !!outcome && outcome.status !== "needs-choice";
  const steps: { label: string; state: StepState }[] = [
    { label: "Fetching", state: stage > 0 || scanned ? "done" : running ? "active" : error ? "stopped" : "todo" },
    { label: "Scanning", state: stage > 1 || scanned ? "done" : stage === 1 ? (error ? "stopped" : "active") : "todo" },
    { label: "Summary", state: scanned ? (halted ? "stopped" : "done") : "todo" },
    { label: halted ? "Halted" : "Installed", state: outcome?.status === "installed" ? "done" : halted ? "stopped" : "todo" },
  ];

  return (
    <Sheet title={<>Install {name}</>} onClose={onClose} canClose={!running}>
      <div className="space-y-4">
        <Steps steps={steps} />
        {running && (
          <div className="flex items-center gap-2 text-desc text-fg-3">
            <Spinner /> working…
          </div>
        )}
        <ProgressLog lines={lines} />
        {error && <ErrorBox>{error}</ErrorBox>}

        {outcome && "scan" in outcome && <ScanView scan={outcome.scan} />}

        {outcome?.status === "installed" && (
          <div className="flex gap-3 rounded-card border border-line bg-card px-4 py-3 shadow-card">
            <StatusDot className="mt-2 bg-success" />
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium">{outcome.message}</p>
              <p className="text-desc text-fg-2">Use it: {outcome.invoke}</p>
            </div>
          </div>
        )}

        {halted && (
          <div className="space-y-3">
            <p className="text-desc">Nothing was installed. Proceed approves exactly this downloaded copy.</p>
            <div className="flex gap-2">
              <Button variant="danger" disabled={running} onClick={() => void run({ yes: true })}>
                Proceed anyway
              </Button>
              <Button disabled={running} onClick={() => void cancel()}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {outcome?.status === "collision" && (
          <div className="space-y-3 text-desc">
            <p className="font-medium">A skill named {outcome.name} already exists for {TOOL_LABEL[outcome.tool]}.</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2">
              <dt className="text-fg-3">Existing</dt>
              <dd>
                <span className="font-mono text-xs">{outcome.existing.path}</span>
                {outcome.existing.managedByUs ? " (installed by skill-manager)" : ""}
                <br />
                {outcome.existing.description || "(no description)"}
              </dd>
              <dt className="text-fg-3">Incoming</dt>
              <dd>
                <span className="font-mono text-xs">{outcome.incoming.source}</span>
                <br />
                {outcome.incoming.description || "(no description)"}
              </dd>
            </dl>
            <div className="flex flex-wrap gap-2">
              <Button disabled={running} onClick={() => void run({ onCollision: "keep" })}>
                Keep existing
              </Button>
              <Button variant="danger" disabled={running || outcome.existing.readOnly} onClick={() => void run({ onCollision: "replace" })}>
                Replace
              </Button>
              <Button variant="primary" disabled={running} onClick={() => void run({ onCollision: "rename" })}>
                Install as {outcome.name}-2
              </Button>
            </div>
          </div>
        )}

        {outcome?.status === "needs-choice" && (
          <div className="space-y-3 text-desc">
            <p>More than one tool can use this skill. Install it for:</p>
            <div className="flex flex-wrap gap-2">
              {outcome.choices.map((c) => (
                <Button key={c} variant="primary" disabled={running} onClick={() => void run({ tool: c })}>
                  {TOOL_LABEL[c] ?? c}
                </Button>
              ))}
            </div>
          </div>
        )}

        {outcome?.status === "kept" && <p className="text-desc">{outcome.message}</p>}

        {!running && (outcome?.status === "installed" || outcome?.status === "kept" || error) && (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        )}
      </div>
    </Sheet>
  );
}

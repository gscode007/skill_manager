"use client";

import { useState } from "react";
import { TOOL_LABEL } from "../lib/client.ts";
import { UpdatePanel } from "./UpdatePanel.tsx";
import type { UpdatesState } from "./Widget.tsx";
import { Badge, Button, Empty, ErrorBox, MOTION, Spinner } from "./ui.tsx";

export function UpdatesTab({ state, onCheck, onChanged }: { state: UpdatesState; onCheck: () => Promise<void>; onChanged: (message?: string) => void }) {
  const [updating, setUpdating] = useState<string | null>(null);
  const results = state.results ?? [];
  const available = results.filter((r) => r.status === "available");
  const current = results.filter((r) => r.status === "up-to-date");
  const errors = results.filter((r) => r.status === "error");

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center gap-2">
        <p className="flex-1 text-xs text-fg-3">
          {state.checking ? (
            <span className="flex items-center gap-2">
              <Spinner /> {state.progress || "checking…"}
            </span>
          ) : state.checkedAt ? (
            `Checked at ${new Date(state.checkedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · only skills skill-manager installed are tracked`
          ) : (
            ""
          )}
        </p>
        <Button variant="ghost" size="sm" onClick={() => void onCheck()} disabled={state.checking}>
          Check again
        </Button>
        {available.length > 1 && (
          <Button variant="primary" size="sm" onClick={() => setUpdating("all")} disabled={state.checking}>
            Update all ({available.length})
          </Button>
        )}
      </div>
      {state.error && <ErrorBox>{state.error}</ErrorBox>}

      {state.results && !results.length && <Empty>Nothing to track yet: skill-manager hasn&apos;t installed any skills. Skills you install from the Find tab show up here when their upstream changes.</Empty>}

      {available.length > 0 && (
        <ul className="space-y-3">
          {available.map(
            (r) =>
              r.status === "available" && (
                <li key={`${r.tool}|${r.name}`} className={`flex items-center gap-3 rounded-card border border-line bg-card p-5 shadow-card hover:border-line-strong ${MOTION}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-title font-medium">{r.name}</span>
                      <Badge>{TOOL_LABEL[r.tool] ?? r.tool}</Badge>
                    </div>
                    <p className="mt-1 font-mono text-xs text-fg-3">
                      {r.from} → {r.to}
                    </p>
                  </div>
                  <Button variant="primary" size="sm" onClick={() => setUpdating(r.name)}>
                    Update
                  </Button>
                </li>
              ),
          )}
        </ul>
      )}
      {state.results && results.length > 0 && !available.length && !errors.length && <Empty>All {current.length} tracked skills are up to date.</Empty>}
      {available.length > 0 && current.length > 0 && <p className="text-xs text-fg-3">{current.length} other tracked skill{current.length === 1 ? " is" : "s are"} up to date.</p>}
      {errors.map((r) => (
        <ErrorBox key={`${r.tool}|${r.name}`}>{r.message}</ErrorBox>
      ))}

      {updating && <UpdatePanel key={updating} name={updating} onClose={() => setUpdating(null)} onChanged={onChanged} />}
    </div>
  );
}

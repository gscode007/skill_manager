"use client";

import { useState } from "react";
import { TOOL_LABEL } from "../lib/client.ts";
import { UpdatePanel } from "./UpdatePanel.tsx";
import type { UpdatesState } from "./Widget.tsx";
import { Badge, Button, Empty, ErrorBox, Spinner } from "./ui.tsx";

export function UpdatesTab({ state, onCheck, onChanged }: { state: UpdatesState; onCheck: () => Promise<void>; onChanged: (message?: string) => void }) {
  const [updating, setUpdating] = useState<string | null>(null);
  const results = state.results ?? [];
  const available = results.filter((r) => r.status === "available");
  const current = results.filter((r) => r.status === "up-to-date");
  const errors = results.filter((r) => r.status === "error");

  return (
    <div className="space-y-3 px-3 py-3">
      <div className="flex items-center gap-2">
        <p className="flex-1 text-[11px] text-zinc-500">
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
        <Button variant="ghost" onClick={() => void onCheck()} disabled={state.checking}>
          Check again
        </Button>
        {available.length > 1 && (
          <Button variant="primary" onClick={() => setUpdating("all")} disabled={state.checking}>
            Update all ({available.length})
          </Button>
        )}
      </div>
      {state.error && <ErrorBox>{state.error}</ErrorBox>}

      {state.results && !results.length && <Empty>Nothing to track yet: skill-manager hasn&apos;t installed any skills. Skills you install from the Find tab show up here when their upstream changes.</Empty>}

      {available.length > 0 && (
        <ul className="space-y-2">
          {available.map(
            (r) =>
              r.status === "available" && (
                <li key={`${r.tool}|${r.name}`} className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-800/40">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium">{r.name}</span>
                      <Badge>{TOOL_LABEL[r.tool] ?? r.tool}</Badge>
                    </div>
                    <p className="font-mono text-[11px] text-zinc-500">
                      {r.from} → {r.to}
                    </p>
                  </div>
                  <Button variant="primary" onClick={() => setUpdating(r.name)}>
                    Update
                  </Button>
                </li>
              ),
          )}
        </ul>
      )}
      {state.results && results.length > 0 && !available.length && !errors.length && <Empty>All {current.length} tracked skills are up to date.</Empty>}
      {available.length > 0 && current.length > 0 && <p className="text-[11px] text-zinc-500">{current.length} other tracked skill{current.length === 1 ? " is" : "s are"} up to date.</p>}
      {errors.map((r) => (
        <ErrorBox key={`${r.tool}|${r.name}`}>{r.message}</ErrorBox>
      ))}

      {updating && <UpdatePanel key={updating} name={updating} onClose={() => setUpdating(null)} onChanged={onChanged} />}
    </div>
  );
}

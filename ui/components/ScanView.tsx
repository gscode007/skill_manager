"use client";

import type { ScanResult } from "../lib/client.ts";
import { Badge } from "./ui.tsx";

/** Security scan: verdict, the 3–5 line summary, the AI second opinion (labelled as such), and every flagged item. */
export function ScanView({ scan }: { scan: ScanResult }) {
  const flagged = scan.findings.filter((f) => f.severity !== "info");
  return (
    <section className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium">Security scan</span>
        {scan.verdict === "clean" ? <Badge tone="accent">clean</Badge> : <Badge tone="bad">flagged</Badge>}
        <span className="text-[11px] text-zinc-500">{scan.fileCount} file{scan.fileCount === 1 ? "" : "s"}</span>
      </div>
      <ul className="space-y-0.5 text-xs text-zinc-700 dark:text-zinc-300">
        {scan.summary.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      {scan.ai && scan.ai.summary.length > 0 && (
        <div className="rounded-md border border-dashed border-zinc-300 px-2.5 py-1.5 dark:border-zinc-700">
          <p className="text-[11px] text-zinc-500">
            {scan.ai.model} (untrusted second opinion; sent {scan.ai.sent})
          </p>
          <ul className="mt-0.5 space-y-0.5 text-xs">
            {scan.ai.summary.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
          {scan.ai.notes && scan.ai.notes.length > 0 && (
            <>
              <p className="mt-1.5 text-[11px] text-zinc-500">Notes (not security issues; these don&apos;t halt)</p>
              <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-xs text-zinc-600 dark:text-zinc-400">
                {scan.ai.notes.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {scan.aiNote && <p className="text-[11px] text-zinc-500">{scan.aiNote}</p>}
      {flagged.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-medium">Flagged items</p>
          <ul className="space-y-1.5">
            {flagged.map((f, i) => (
              <li key={i} className="rounded-md bg-zinc-100 px-2 py-1.5 dark:bg-zinc-800/70">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={f.severity === "high" ? "bad" : "warn"}>{f.severity}</Badge>
                  <span className="font-mono text-[11px]">{f.rule}</span>
                  <span className="truncate font-mono text-[11px] text-zinc-500">
                    {f.file}
                    {f.line ? `:${f.line}` : ""}
                  </span>
                </div>
                <p className="mt-0.5 text-xs">{f.why}</p>
                {f.excerpt && <pre className="mt-1 overflow-x-auto rounded bg-white px-1.5 py-1 font-mono text-[11px] dark:bg-zinc-900">{f.excerpt}</pre>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

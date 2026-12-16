"use client";

import type { ScanResult } from "../lib/client.ts";
import { Badge } from "./ui.tsx";

/** Security scan: verdict, the 3–5 line summary, the AI second opinion (labelled as such), and every flagged item. */
export function ScanView({ scan }: { scan: ScanResult }) {
  const flagged = scan.findings.filter((f) => f.severity !== "info");
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-desc font-medium">Security scan</span>
        {scan.verdict === "clean" ? <Badge tone="success">clean</Badge> : <Badge tone="bad">flagged</Badge>}
        <span className="text-xs text-fg-3">{scan.fileCount} file{scan.fileCount === 1 ? "" : "s"}</span>
      </div>
      <ul className="space-y-1 text-desc text-fg-2">
        {scan.summary.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      {scan.ai && scan.ai.summary.length > 0 && (
        <div className="rounded-control border border-dashed border-line-strong px-3 py-2">
          <p className="text-xs text-fg-3">
            {scan.ai.model} (untrusted second opinion; sent {scan.ai.sent})
          </p>
          <ul className="mt-1 space-y-1 text-desc">
            {scan.ai.summary.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
          {scan.ai.notes && scan.ai.notes.length > 0 && (
            <>
              <p className="mt-2 text-xs text-fg-3">Notes (not security issues; these don&apos;t halt)</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-desc text-fg-2">
                {scan.ai.notes.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {scan.aiNote && <p className="text-xs text-fg-3">{scan.aiNote}</p>}
      {flagged.length > 0 && (
        <div>
          <p className="mb-2 text-desc font-medium">Flagged items</p>
          <ul className="space-y-2">
            {flagged.map((f, i) => (
              <li key={i} className="rounded-control border border-line bg-raised px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={f.severity === "high" ? "bad" : "warn"}>{f.severity}</Badge>
                  <span className="font-mono text-xs">{f.rule}</span>
                  <span className="truncate font-mono text-xs text-fg-3">
                    {f.file}
                    {f.line ? `:${f.line}` : ""}
                  </span>
                </div>
                <p className="mt-1 text-desc">{f.why}</p>
                {f.excerpt && <pre className="mt-2 overflow-x-auto rounded-control border border-line bg-card px-2 py-1 font-mono text-xs">{f.excerpt}</pre>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

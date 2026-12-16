"use client";

import { useEffect, useState } from "react";
import { postStream, type PreviewResult } from "../lib/client.ts";
import { ScanView } from "./ScanView.tsx";
import { ProgressLog, Sheet } from "./Sheet.tsx";
import { Button, ErrorBox } from "./ui.tsx";

const size = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** Look inside a skill before installing: its SKILL.md, every file, and the static security scan. Nothing is installed. */
export function PreviewSheet({ url, name, installed, onClose, onInstall }: { url: string; name: string; installed: boolean; onClose: () => void; onInstall: () => void }) {
  const [lines, setLines] = useState<string[]>([]);
  const [data, setData] = useState<PreviewResult | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    postStream<PreviewResult>("/api/preview", { url }, (m) => live && setLines((l) => [...l, m])).then(
      (r) => live && setData(r),
      (e: unknown) => live && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
    };
  }, [url]);

  const footer = (
    <>
      <a href={url} target="_blank" rel="noreferrer" className="text-desc text-fg-2 underline-offset-4 hover:text-fg hover:underline">
        Open on GitHub
      </a>
      <div className="ml-auto flex gap-2">
        <Button onClick={onClose}>Close</Button>
        {!installed && (
          <Button variant="primary" onClick={onInstall} disabled={!data}>
            Install
          </Button>
        )}
      </div>
    </>
  );

  return (
    <Sheet title={`Preview: ${data?.name ?? name}`} onClose={onClose} canClose footer={footer}>
      <div className="space-y-4">
        {!data && !error && <ProgressLog lines={lines.length ? lines : ["fetching"]} />}
        {error && <ErrorBox>{error}</ErrorBox>}
        {data && (
          <>
            <div className="space-y-1">
              {data.description && <p className="text-desc text-fg-2">{data.description}</p>}
              <p className="font-mono text-xs text-fg-3">{data.source}</p>
            </div>

            <ScanView scan={data.scan} />

            <section className="space-y-2">
              <h4 className="text-desc font-medium">
                Files <span className="font-normal text-fg-3">{data.files.length}</span>
              </h4>
              <ul className="max-h-40 overflow-y-auto rounded-control border border-line font-mono text-xs">
                {data.files.map((f) => (
                  <li key={f.path} className="flex gap-3 border-b border-line px-3 py-1 last:border-b-0">
                    <span className="min-w-0 flex-1 truncate text-fg-2">{f.path}</span>
                    <span className="text-fg-3 tabular-nums">{size(f.bytes)}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-2">
              <h4 className="text-desc font-medium">{data.mainFile}</h4>
              {/* Shown as text, never rendered as HTML: it's untrusted content from GitHub. */}
              <pre className="max-h-96 overflow-auto rounded-control border border-line bg-bg p-3 font-mono text-xs leading-5 whitespace-pre-wrap text-fg-2">
                {data.text}
                {data.truncated && "\n\n… (cut here; open on GitHub for the rest)"}
              </pre>
            </section>
          </>
        )}

      </div>
    </Sheet>
  );
}

"use client";

import { useEffect, type ReactNode } from "react";

/** Bottom sheet over the widget, for install/update progress. Escape closes it unless the work is still running. */
export function Sheet({ title, onClose, canClose, children }: { title: ReactNode; onClose: () => void; canClose: boolean; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && canClose) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canClose, onClose]);

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/30" onClick={() => canClose && onClose()}>
      <div
        role="dialog"
        aria-modal
        className="flex max-h-[88%] w-full max-w-3xl flex-col rounded-t-xl border border-zinc-200 bg-zinc-50 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
          <div className="min-w-0 flex-1 truncate text-sm font-medium">{title}</div>
          <button onClick={onClose} disabled={!canClose} aria-label="Close" className="rounded px-1.5 text-zinc-500 hover:text-zinc-900 disabled:opacity-30 dark:hover:text-zinc-100">
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">{children}</div>
      </div>
    </div>
  );
}

export type StepState = "todo" | "active" | "done" | "stopped";

export function Steps({ steps }: { steps: { label: string; state: StepState }[] }) {
  return (
    <ol className="flex items-center gap-1 text-[11px]">
      {steps.map((s, i) => (
        <li key={s.label} className="flex items-center gap-1">
          {i > 0 && <span className={`h-px w-4 ${s.state === "todo" ? "bg-zinc-300 dark:bg-zinc-700" : "bg-[var(--color-accent)]"}`} />}
          <span
            className={`rounded-full px-2 py-0.5 ${
              s.state === "done"
                ? "bg-[var(--color-accent-soft)] text-[var(--color-accent)]"
                : s.state === "active"
                  ? "bg-[var(--color-accent)] text-white dark:text-zinc-950"
                  : s.state === "stopped"
                    ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                    : "bg-zinc-200/70 text-zinc-500 dark:bg-zinc-800"
            }`}
          >
            {s.label}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function ProgressLog({ lines }: { lines: string[] }) {
  if (!lines.length) return null;
  return (
    <ul className="space-y-0.5 font-mono text-[11px] text-zinc-500">
      {lines.map((l, i) => (
        <li key={i} className={i === lines.length - 1 ? "text-zinc-800 dark:text-zinc-200" : ""}>
          … {l}
        </li>
      ))}
    </ul>
  );
}

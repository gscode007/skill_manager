"use client";

import { useEffect, type ReactNode } from "react";
import { MOTION, StatusDot } from "./ui.tsx";

/** Bottom sheet over the widget, for install/update progress. Escape closes it unless the work is still running. */
export function Sheet({ title, onClose, canClose, children, footer }: { title: ReactNode; onClose: () => void; canClose: boolean; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && canClose) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canClose, onClose]);

  return (
    <div className="fixed inset-0 z-20 flex animate-fade-in items-end justify-center bg-scrim" onClick={() => canClose && onClose()}>
      <div
        role="dialog"
        aria-modal
        className="flex max-h-[88%] w-full max-w-3xl animate-sheet-in flex-col rounded-t-panel border border-b-0 border-line bg-card shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-line py-3 pr-3 pl-4">
          <div className="min-w-0 flex-1 truncate text-title font-medium">{title}</div>
          <button
            onClick={onClose}
            disabled={!canClose}
            aria-label="Close"
            className={`flex size-7 items-center justify-center rounded-control text-fg-3 hover:bg-hover hover:text-fg disabled:pointer-events-none disabled:opacity-45 ${MOTION}`}
          >
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex shrink-0 items-center gap-2 border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export type StepState = "todo" | "active" | "done" | "stopped";

export function Steps({ steps }: { steps: { label: string; state: StepState }[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-1 text-xs font-medium">
      {steps.map((s, i) => (
        <li key={s.label} className="flex items-center gap-1">
          {i > 0 && <span className={`h-px w-4 ${s.state === "todo" ? "bg-line" : "bg-line-strong"}`} />}
          <span
            className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 ${MOTION} ${
              s.state === "done"
                ? "border-line text-fg-2"
                : s.state === "active"
                  ? "border-transparent bg-accent-tint text-accent-ink"
                  : s.state === "stopped"
                    ? "border-line text-error"
                    : "border-line text-fg-3"
            }`}
          >
            {s.state === "done" && <StatusDot className="bg-success" />}
            {s.state === "active" && <StatusDot className="bg-accent" />}
            {s.state === "stopped" && <StatusDot className="bg-error" />}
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
    <ul className="space-y-1 font-mono text-xs text-fg-3">
      {lines.map((l, i) => (
        <li key={i} className={i === lines.length - 1 ? "text-fg" : ""}>
          … {l}
        </li>
      ))}
    </ul>
  );
}

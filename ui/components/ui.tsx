"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-[var(--color-accent)] text-white hover:brightness-110 dark:text-zinc-950",
  secondary: "border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700",
  danger: "border border-red-300 bg-white text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-zinc-800 dark:text-red-400 dark:hover:bg-red-950",
  ghost: "text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200",
};

export function Button({ variant = "secondary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={`inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    />
  );
}

export function Badge({ children, tone = "plain", title }: { children: ReactNode; tone?: "plain" | "accent" | "warn" | "bad"; title?: string }) {
  const tones = {
    plain: "bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
    accent: "bg-[var(--color-accent-soft)] text-[var(--color-accent)]",
    warn: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    bad: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  };
  return (
    <span title={title} className={`inline-flex items-center rounded px-1.5 py-px text-[10px] font-medium whitespace-nowrap ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Spinner() {
  return <span aria-hidden className="inline-block size-3 animate-spin rounded-full border-2 border-zinc-300 border-t-[var(--color-accent)]" />;
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">{children}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-3 py-8 text-center text-xs text-zinc-500">{children}</p>;
}

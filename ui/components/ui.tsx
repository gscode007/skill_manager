"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "md" | "sm";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary-bg text-primary-fg shadow-[inset_0_1px_0_rgba(255,255,255,.12)] hover:bg-(--primary-hover)",
  secondary: "border border-line bg-card text-fg hover:bg-raised",
  danger: "bg-error text-(--on-error) shadow-[inset_0_1px_0_rgba(255,255,255,.12)] hover:bg-[color-mix(in_srgb,var(--error),var(--text)_12%)]",
  ghost: "text-fg-2 hover:bg-hover hover:text-fg",
};

const SIZES: Record<Size, string> = {
  md: "h-8 px-4 text-sm",
  sm: "h-7 px-3 text-desc",
};

/** Hover/press motion shared by every interactive control. */
export const MOTION = "transition-[background-color,border-color,color,opacity,transform] duration-(--dur-fast) ease-out";

export function Button({ variant = "secondary", size = "md", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button
      {...props}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap select-none active:scale-[.98] disabled:pointer-events-none disabled:opacity-45 ${MOTION} ${SIZES[size]} ${VARIANTS[variant]} ${className}`}
    />
  );
}

/** Text input: 14px, padding 8/12, strong hairline, accent border on focus, error border when aria-invalid. */
export const INPUT =
  "min-w-0 rounded-control border border-line-strong bg-bg px-3 py-2 text-sm text-fg outline-none placeholder:text-fg-3 transition-[border-color] duration-(--dur-fast) ease-out focus:border-accent focus-visible:outline-none aria-[invalid=true]:border-error";

type Tone = "plain" | "success" | "warn" | "bad" | "info";

/** A small neutral pill. Status tones add a colored dot; color is never a fill. */
export function Badge({ children, tone = "plain", title }: { children: ReactNode; tone?: Tone; title?: string }) {
  const text = { plain: "text-fg-2", success: "text-fg-2", warn: "text-warn-ink", bad: "text-error", info: "text-info" }[tone];
  const dot = { plain: "", success: "bg-success", warn: "bg-warning", bad: "bg-error", info: "bg-info" }[tone];
  return (
    <span title={title} className={`inline-flex h-5 items-center gap-1 rounded-full border border-line bg-card px-2 text-xs font-medium whitespace-nowrap ${text}`}>
      {dot && <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${dot}`} />}
      {children}
    </span>
  );
}

/** Takes the current text color, so it reads on any button or surface. */
export function Spinner() {
  return <span aria-hidden className="inline-block size-3 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent opacity-70" />;
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return <div className="rounded-r-control border-l-2 border-error bg-card py-2 pr-3 pl-3 text-desc text-fg">{children}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-desc text-fg-3">{children}</p>;
}

export function StatusDot({ className }: { className: string }) {
  return <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${className}`} />;
}

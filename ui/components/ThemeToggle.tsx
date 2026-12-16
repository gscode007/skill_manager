"use client";

import { useEffect, useState } from "react";
import { applyTheme, readPref, savePref, type ThemePref } from "../lib/theme.ts";
import { MOTION } from "./ui.tsx";

const NEXT: Record<ThemePref, ThemePref> = { light: "dark", dark: "system", system: "light" };
const LABEL: Record<ThemePref, string> = { light: "Light", dark: "Dark", system: "System" };

/** Header button that cycles Light → Dark → System. */
export function ThemeToggle() {
  // null until mounted: the saved choice lives in localStorage, which the server render can't see.
  const [pref, setPref] = useState<ThemePref | null>(null);

  useEffect(() => {
    const saved = readPref();
    setPref(saved);
    applyTheme(saved); // also syncs the title bar color, which the boot script can't reach before <meta> exists
  }, []);

  // On System, follow the OS switching between light and dark while the window is open.
  useEffect(() => {
    if (pref !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const follow = () => applyTheme("system");
    mq.addEventListener("change", follow);
    return () => mq.removeEventListener("change", follow);
  }, [pref]);

  const cycle = () => {
    const next = NEXT[pref ?? "light"];
    savePref(next);
    applyTheme(next);
    setPref(next);
  };

  const label = pref ? `Theme: ${LABEL[pref]}. Click for ${LABEL[NEXT[pref]]}.` : "Theme";
  return (
    <button onClick={cycle} aria-label={label} title={label} className={`flex size-7 items-center justify-center rounded-control text-fg-3 hover:bg-hover hover:text-fg ${MOTION}`}>
      {pref && <Icon pref={pref} />}
    </button>
  );
}

function Icon({ pref }: { pref: ThemePref }) {
  const common = { viewBox: "0 0 16 16", className: "size-4", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (pref === "light")
    return (
      <svg {...common}>
        <circle cx="8" cy="8" r="2.75" />
        <path d="M8 1.5v1.25M8 13.25v1.25M1.5 8h1.25M13.25 8h1.25M3.4 3.4l.9.9M11.7 11.7l.9.9M3.4 12.6l.9-.9M11.7 4.3l.9-.9" />
      </svg>
    );
  if (pref === "dark")
    return (
      <svg {...common}>
        <path d="M13.5 9.6A5.75 5.75 0 0 1 6.4 2.5a5.75 5.75 0 1 0 7.1 7.1Z" />
      </svg>
    );
  return (
    <svg {...common}>
      <rect x="2" y="2.75" width="12" height="8.5" rx="1.5" />
      <path d="M5.5 14h5M8 11.25V14" />
    </svg>
  );
}

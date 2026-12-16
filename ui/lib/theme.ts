/**
 * Light / dark / system theme. The choice is kept in localStorage under "skills-theme" and applied as
 * <html data-theme="light|dark"> (globals.css switches its tokens on that). Light is the default.
 */
export type ThemePref = "light" | "dark" | "system";

const KEY = "skills-theme";

/** The window's title bar color for each theme (matches the header surface). */
const BAR = { light: "#ffffff", dark: "#1b2030" } as const;

export function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "dark" || v === "system" ? v : "light";
  } catch {
    return "light";
  }
}

export function savePref(pref: ThemePref): void {
  try {
    localStorage.setItem(KEY, pref);
  } catch {
    // storage blocked: the choice lasts for this window only
  }
}

export function applyTheme(pref: ThemePref): void {
  const dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const theme = dark ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[theme]);
}

/**
 * Inline in <head>, so the saved theme is on <html> before the first paint (no white flash in dark mode).
 * Same logic as readPref + applyTheme; it runs before any bundle loads, so it can't import them.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var p=localStorage.getItem(${JSON.stringify(KEY)});var d=p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);var t=d?"dark":"light";document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",${JSON.stringify(BAR)}[t]);}catch(e){}})();`;

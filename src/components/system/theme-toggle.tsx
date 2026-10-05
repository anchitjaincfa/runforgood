"use client";
import { useEffect, useSyncExternalStore } from "react";
import { THEME_KEY, nextTheme, parseTheme, themeLabel, type Theme } from "./logic";

const listeners = new Set<() => void>();
function subscribe(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb); }; }
function getSnapshot(): Theme {
  try { return parseTheme(window.localStorage.getItem(THEME_KEY)); } catch { return "system"; }
}
function getServerSnapshot(): Theme { return "system"; }
function apply(t: Theme) {
  const el = document.documentElement;
  if (t === "system") el.removeAttribute("data-theme"); else el.setAttribute("data-theme", t);
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useEffect(() => { apply(theme); }, [theme]);
  function onClick() {
    const n = nextTheme(theme);
    try { if (n === "system") window.localStorage.removeItem(THEME_KEY); else window.localStorage.setItem(THEME_KEY, n); } catch { /* storage unavailable */ }
    apply(n);
    listeners.forEach((l) => l());
  }
  return (
    <button type="button" onClick={onClick} aria-label={themeLabel(theme)} className="inline-flex min-h-10 min-w-10 items-center justify-center gap-1 rounded-lg border border-border px-3 text-sm hover:bg-surface2">
      <span aria-hidden="true">{theme === "dark" ? "☾" : theme === "light" ? "☀" : "◐"}</span>
      <span className="text-xs">{theme === "system" ? "Auto" : theme === "light" ? "Light" : "Dark"}</span>
    </button>
  );
}

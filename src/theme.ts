// The theme a renderer shows: fixed light, fixed dark, or the system's own choice.
//
// DESIGN.md → Colors models both scopes and says the mode is applied at the platform layer
// (`prefers-color-scheme` or a toggle). webui.md §Interface settings: the theme a renderer
// shows is the interface server's own state, never deployment configuration — so it is a
// value this page keeps for the reader, not a field of `config/describe`.
//
// The choice is the reader's: `system` at first (the browser's `prefers-color-scheme`), and
// whatever they picked in settings afterwards (kept in `localStorage`). It is written to the
// document's `data-theme` attribute; tokens.css carries the `[data-theme="dark"]` scope and
// the `prefers-color-scheme` fallback for the system choice.

import { useEffect, useState } from "react";

export type Theme = "system" | "light" | "dark";

export const THEMES: { id: Theme; key: string }[] = [
  { id: "system", key: "settings.themeSystem" },
  { id: "light", key: "settings.themeLight" },
  { id: "dark", key: "settings.themeDark" },
];

const STORAGE_KEY = "eutopia.theme";

// What the reader picked, or the system's own choice when they picked none.
function readStored(): Theme {
  try {
    if (typeof window === "undefined") return "system";
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "system" || stored === "light" || stored === "dark") return stored;
  } catch {
    // no storage: the choice lives for this page only
  }
  return "system";
}

let current: Theme = readStored();
const listeners = new Set<() => void>();

// `data-theme` is set only for a fixed choice: `system` leaves the attribute off so the
// `prefers-color-scheme` rule in tokens.css decides, which is what "follow the system" means.
function apply(next: Theme): void {
  // No document (a unit test, a server render): the choice is still the choice; there is
  // just nothing to write it to.
  if (typeof document === "undefined") return;
  if (next === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", next);
}

export function theme(): Theme {
  return current;
}

export function setTheme(next: Theme): void {
  if (next === current) return;
  current = next;
  apply(next);
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // the choice lives for this page; it is still the choice the reader made
  }
  for (const listener of listeners) listener();
}

// The attribute is on the document before the first render, so a reader whose system is
// dark never sees a light flash.
apply(current);

export function onThemeChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useTheme(): [Theme, (next: Theme) => void] {
  const [, bump] = useState(0);
  useEffect(() => onThemeChange(() => bump((n) => n + 1)), []);
  return [current, setTheme];
}

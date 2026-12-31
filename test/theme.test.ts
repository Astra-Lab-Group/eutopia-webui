// The theme a renderer shows: the reader's choice, kept for this page.
//
// webui.md §Interface settings: the theme a renderer shows is the interface's own state,
// never deployment configuration. DESIGN.md → Colors says the mode is applied at the
// platform layer: `prefers-color-scheme` for the system choice, `[data-theme]` for a fixed
// one. A fixed choice writes the attribute; `system` removes it so the media query decides.

import { test } from "node:test";
import assert from "node:assert/strict";
import { THEMES, theme, setTheme, useTheme } from "../src/theme.ts";

// A minimal document + storage so the module's side effects have somewhere to land.
function withDom(fn: (attrs: Map<string, string>, store: Map<string, string>) => void): void {
  const attrs = new Map<string, string>();
  const store = new Map<string, string>();
  const g = globalThis as unknown as Record<string, unknown>;
  const previous = { document: g.document, window: g.window };
  g.document = {
    documentElement: {
      setAttribute: (name: string, value: string) => attrs.set(name, value),
      removeAttribute: (name: string) => attrs.delete(name),
    },
  };
  g.window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };
  try {
    fn(attrs, store);
  } finally {
    g.document = previous.document;
    g.window = previous.window;
  }
}

test("the three themes are offered: follow the system, fixed light, fixed dark", () => {
  assert.deepEqual(THEMES.map((t) => t.id), ["system", "light", "dark"]);
});

test("a fixed theme writes data-theme; following the system leaves it off", () => {
  withDom((attrs) => {
    setTheme("dark");
    assert.equal(theme(), "dark");
    assert.equal(attrs.get("data-theme"), "dark");
    setTheme("system");
    assert.equal(theme(), "system");
    assert.equal(attrs.get("data-theme"), undefined, "no attribute: the media query decides");
  });
});

test("setTheme records the choice so a reload keeps it", () => {
  withDom((_attrs, store) => {
    setTheme("light");
    assert.equal(theme(), "light");
    assert.equal(store.get("eutopia.theme"), "light");
  });
});

test("useTheme is the hook a component reads the same value through", () => {
  assert.equal(typeof useTheme, "function");
});

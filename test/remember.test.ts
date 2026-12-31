// What the surface remembers across a reload: the open session, the page, each session's view.
// It is the tab's own memory (`sessionStorage`): a reload keeps it, a new tab starts fresh.
//
// webui.md §Interface settings: where the reader last stopped is the interface's own state.
// The remembered session is validated against the harness's list before it is reopened; a
// session that is gone leaves the empty state rather than a guess.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  rememberedPage,
  rememberedSession,
  rememberedViews,
  rememberPage,
  rememberSession,
  rememberViewFor,
} from "../src/remember.ts";

function withStorage(fn: (store: Map<string, string>) => void): void {
  const store = new Map<string, string>();
  const g = globalThis as unknown as Record<string, unknown>;
  const previous = g.window;
  g.window = {
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };
  try {
    fn(store);
  } finally {
    g.window = previous;
  }
}

test("the open session is remembered and cleared", () => {
  withStorage(() => {
    assert.equal(rememberedSession(), null);
    rememberSession("s-1");
    assert.equal(rememberedSession(), "s-1");
    rememberSession(null);
    assert.equal(rememberedSession(), null);
  });
});

test("the conversation is the default page and is not written down", () => {
  withStorage((store) => {
    rememberPage("settings");
    assert.equal(rememberedPage(), "settings");
    rememberPage("conversation");
    assert.equal(rememberedPage(), null);
    assert.equal(store.has("eutopia.page"), false);
  });
});

test("a view is remembered per session, and a corrupt record reads as none", () => {
  withStorage((store) => {
    rememberViewFor("s-1", "trajectory");
    rememberViewFor("s-2", "audit");
    assert.deepEqual(rememberedViews(), { "s-1": "trajectory", "s-2": "audit" });
    store.set("eutopia.view", "not json");
    assert.deepEqual(rememberedViews(), {});
  });
});

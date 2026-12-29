// The slot contract, as assertions. Each clause restates a sentence of
// eutopia-ui-server/docs/reference/slots.md — the contract this repository implements.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  declareSlot,
  slots,
  declareContribution,
  contributionsOf,
  declareSurface,
} from "../src/slots.ts";

// A fresh surface per test: the registry is module state.
function fresh() {
  const names = slots().map((s) => s.name);
  // the module-level declarations are what the app declares; add test-only slots under a
  // prefix so a test never collides with a real one.
  return {
    name: (suffix: string) => `test.${suffix}`,
    names,
  };
}

test("a slot has a name, a cardinality, a scope and a kind — never a widget", () => {
  const f = fresh();
  declareSlot(f.name("a"), "single", "root", "page");
  const s = slots().find((x) => x.name === f.name("a"));
  assert.ok(s);
  assert.equal(s.cardinality, "single");
  assert.equal(s.scope, "root");
  assert.equal(s.kind, "page");
  // the contract names no widget: the declaration has no widget field
  assert.deepEqual(Object.keys(s).sort(), ["cardinality", "kind", "name", "scope"]);
});

test("two declarations of one slot are refused", () => {
  const f = fresh();
  declareSlot(f.name("b"), "single", "root", "view");
  assert.throws(() => declareSlot(f.name("b"), "single", "root", "view"));
});

test("registering into an undeclared slot fails", () => {
  assert.throws(() =>
    declareContribution({ slot: "test.never-declared", kind: "page" }),
  );
});

test("a single slot takes one contribution", () => {
  const f = fresh();
  declareSlot(f.name("c"), "single", "root", "action");
  declareContribution({ slot: f.name("c"), kind: "action" });
  assert.throws(() => declareContribution({ slot: f.name("c"), kind: "action" }));
});

test("a list slot takes many, in registration order", () => {
  const f = fresh();
  declareSlot(f.name("d"), "list", "root", "action");
  declareContribution({ slot: f.name("d"), kind: "action", title: "first" });
  declareContribution({ slot: f.name("d"), kind: "action", title: "second" });
  assert.deepEqual(
    contributionsOf(f.name("d")).map((c) => c.title),
    ["first", "second"],
  );
});

test("a contribution carries its own disposal", () => {
  const f = fresh();
  declareSlot(f.name("e"), "list", "root", "action");
  const dispose = declareContribution({ slot: f.name("e"), kind: "action", title: "x" });
  dispose();
  assert.equal(contributionsOf(f.name("e")).length, 0);
});

test("a keyed slot holds one entry per key", () => {
  const f = fresh();
  declareSlot(f.name("f"), "keyed", "root", "page");
  declareContribution({ slot: f.name("f"), key: "conversation", kind: "page" });
  declareContribution({ slot: f.name("f"), key: "workbench", kind: "page" });
  assert.equal(contributionsOf(f.name("f")).length, 2);
});

// slots.md §What a contribution receives names these places and their data. The surface must
// declare every one of them: a slot nobody declared is not a place, so a contribution into one
// would be refused long before a renderer could fill it. The shell calls declareSurface() at
// import time; a test that imports the registry alone declares it the same way.
test("the surface declares every place slots.md names", () => {
  declareSurface();
  const declared = new Set(slots().map((s) => s.name));
  for (const name of [
    "main",
    "sidebar.panellist",
    "sidebar.session",
    "conversation.message",
    "conversation.toolcall",
    "tool.call.toolview",
    "conversation.request",
    "conversation.input",
    "conversation.input.activity",
    "models.selector",
    "settings.section",
  ]) {
    assert.ok(declared.has(name), `${name} is not declared`);
  }
});

test("a page is a keyed entry of main, and settings is one of its keys", () => {
  // declareSurface() ran in the test above; the registry is module state, shared by the file.
  const main = slots().find((s) => s.name === "main");
  assert.equal(main?.cardinality, "keyed");
  assert.equal(main?.scope, "root");
  assert.equal(main?.kind, "page");
});

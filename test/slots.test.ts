// The slot contract, as assertions. Each clause restates a sentence of
// eutopia-ui-server/docs/reference/slots.md — the contract this repository implements.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  declareSlot,
  slots,
  declareContribution,
  contributionsOf,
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

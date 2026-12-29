// components.ts — the components page's data: what the deployment configures.
//
// protocol.md §Configuration: `config/describe` answers one entry per component — an id and
// the configuration that component is running with. The components page lists them; it does
// not edit (that is the settings page's).

import { test } from "node:test";
import assert from "node:assert/strict";
import { componentsOf, hasComponents } from "../src/components.ts";

test("componentsOf reads the describe answer as a roster of id and fields", () => {
  const rows = componentsOf([
    { id: "llm", config: [{ model: "m1" }, { window: 200000 }] },
    { id: "tools", config: { enabled: true } },
  ]);
  assert.deepEqual(rows, [
    { id: "llm", fields: [{ key: "model", value: "m1" }, { key: "window", value: 200000 }] },
    { id: "tools", fields: [{ key: "enabled", value: true }] },
  ]);
});

test("componentsOf accepts the wrapped { components: [...] } answer", () => {
  const rows = componentsOf({ components: [{ id: "llm", config: { model: "m1" } }] });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, "llm");
});

test("a credential field is shown as set or unset, never its value", () => {
  const rows = componentsOf([
    { id: "llm", config: [{ credential: "sk-secret" }, { password: "" }] },
  ]);
  assert.deepEqual(rows[0].fields, [
    { key: "credential", value: "set" },
    { key: "password", value: "unset" },
  ]);
});

test("componentsOf drops an entry with no id, and answers an empty roster for a non-answer", () => {
  assert.deepEqual(componentsOf([{ config: { a: 1 } }, { id: "", config: {} }]), []);
  assert.deepEqual(componentsOf(null), []);
  assert.deepEqual(componentsOf({}), []);
});

test("hasComponents says whether there is anything to show", () => {
  assert.equal(hasComponents([]), false);
  assert.equal(hasComponents(componentsOf([{ id: "llm", config: {} }])), true);
});

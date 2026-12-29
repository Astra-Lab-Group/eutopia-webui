// The approval preset in force, as assertions (protocol.md §Approval, approval.md §Presets).
// It is the deployment's property rather than a session's, and a deployment that named none
// answers an absence — which the surface draws as nothing, never as a name nobody chose.
import { test } from "node:test";
import assert from "node:assert/strict";
import { presetOf } from "../src/approval.ts";

test("the preset in force is read off the wire's own field", () => {
  assert.equal(presetOf({ preset: "smart-llm" }), "smart-llm");
  assert.equal(presetOf({ preset: "manual" }), "manual");
  assert.equal(presetOf({ preset: "yolo" }), "yolo");
});

test("a deployment that named no preset answers an absence", () => {
  assert.equal(presetOf({}), null);
  assert.equal(presetOf(null), null);
  assert.equal(presetOf(undefined), null);
});

test("a name the wire did not give as a name is not one to show", () => {
  // A surface that showed these would be showing something the deployment never said: an
  // empty string is not a preset, and a number is not a preset's name.
  assert.equal(presetOf({ preset: "" }), null);
  assert.equal(presetOf({ preset: 7 }), null);
  assert.equal(presetOf({ preset: { name: "manual" } }), null);
});

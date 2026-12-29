// The settings section's address, as assertions.
//
// webui.md §Settings: a section is addressable — the hash names it, so a link to a section
// opens it. The address is the reader's, not the surface's: it must survive a reload and a
// bookmark, and it must not be invented for a section the deployment does not have.

import { test } from "node:test";
import assert from "node:assert/strict";
import { hashForSection, sectionFromHash } from "../src/config.ts";
import { boolOf, draftState, planDrafts } from "../src/drafts.ts";

test("the hash names the section it was given", () => {
  assert.equal(sectionFromHash("#llm"), "llm");
  assert.equal(sectionFromHash("#tool-terminal"), "tool-terminal");
  assert.equal(sectionFromHash("#a.b_c-1"), "a.b_c-1");
});

test("the hash without a leading # names the same section", () => {
  assert.equal(sectionFromHash("llm"), "llm");
});

test("an empty hash names no section", () => {
  assert.equal(sectionFromHash(""), "");
  assert.equal(sectionFromHash("#"), "");
});

test("a hash that is not a bare name names no section", () => {
  // a fragment that is a path, an expression or a URL is not a section id: the surface
  // picks its own first section rather than pretending to know which one was meant
  assert.equal(sectionFromHash("#llm?x=1"), "");
  assert.equal(sectionFromHash("#a b"), "");
  assert.equal(sectionFromHash("#<script>"), "");
});

test("round trip: the hash for a section names that section back", () => {
  for (const id of ["llm", "tool-terminal", "session-persistence"]) {
    assert.equal(sectionFromHash(hashForSection(id)), id);
  }
});

test("a draft the field's declared kind refuses blocks the save", () => {
  // webui.md §Settings: a draft that is not a value the field accepts blocks the save
  // instead of being dropped. "200000 words" is not a window.
  const fields = [
    { key: "window", value: "200000", schema: { type: "number" as const } },
    { key: "endpoint", value: "memory://", schema: { type: "text" as const } },
  ];
  const drafts = new Map([
    ["window", "two hundred thousand"],
    ["endpoint", "memory://"],
  ]);
  const plan = planDrafts(fields, drafts);
  assert.equal(plan.invalid, true);
  assert.equal(draftState(fields[0], "two hundred thousand").invalid, true);
  assert.equal(draftState(fields[0], "300000").invalid, false);
});

test("a choice admits only the values it states", () => {
  const field = {
    key: "format",
    value: "chat-completion",
    schema: { type: "select" as const, choices: ["chat-completion", "responses"] },
  };
  assert.equal(draftState(field, "chat-completion").invalid, false);
  assert.equal(draftState(field, "responses").invalid, false);
  assert.equal(draftState(field, "chatcompletion").invalid, true);
  // a draft equal to the answered value is not judged: the deployment is already running it
  assert.equal(draftState({ ...field, value: "legacy-format" }, "legacy-format").invalid, false);
});

test("a boolean is true or false, not a word that resembles them", () => {
  const field = { key: "allowParallelInProgress", value: "false", schema: { type: "boolean" as const } };
  assert.equal(draftState(field, "true").invalid, false);
  assert.equal(draftState(field, "false").invalid, false);
  assert.equal(draftState(field, "yes").invalid, true);
  assert.equal(boolOf("true"), true);
  assert.equal(boolOf("false"), false);
  assert.equal(boolOf("yes"), undefined);
});

test("a draft is judged by the kind its field declared, and an undeclared field takes text", () => {
  assert.equal(draftState({ key: "mystery", value: "v" }, "anything at all").invalid, false);
  assert.equal(draftState({ key: "mystery", value: "v" }, "anything at all").kind, "text");
});

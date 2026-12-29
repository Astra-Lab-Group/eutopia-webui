// The subagents and goal line in the status bar, as assertions.
//
// subagent.md §The parent is a session, goal.md §Entries a component owns: a child's
// liveness and a goal's status are recorded under the component's namespace
// (`plugin:subagents/live`, `plugin:subagents/reclaimed`, `plugin:goals/status`), and the
// projection passes them over so the conversation grows no bubble for them. The ledger
// `session/trajectory` answers carries them, and this module reads them off it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { agentStateOf, SubagentsPanel } from "../src/agents.ts";

const live = (id: string, extra: Record<string, unknown> = {}) => ({
  kind: "plugin:subagents/live",
  content: { subagent: id, ...extra },
});
const reclaimed = (id: string) => ({
  kind: "plugin:subagents/reclaimed",
  content: { subagent: id },
});
const goal = (content: Record<string, unknown>) => ({ kind: "plugin:goals/status", content });

test("a live child is listed, and a reclaimed one is subtracted", () => {
  const state = agentStateOf([
    live("a", { provider: "executor", task: "read the tree" }),
    live("b", { provider: "executor" }),
    reclaimed("a"),
  ]);
  assert.deepEqual(state.live.map((c) => c.id), ["b"]);
  assert.equal(state.reclaimed, 1);
  assert.equal(state.live[0].provider, "executor");
});

test("a child reclaimed twice is still one reclaim", () => {
  // The record keeps every entry it wrote; a second reclaim of the same id says nothing new
  // about how many children were reclaimed.
  const state = agentStateOf([live("a"), reclaimed("a"), reclaimed("a")]);
  assert.equal(state.live.length, 0);
  assert.equal(state.reclaimed, 1);
});

test("the newest goal status is the one in force", () => {
  // goal.md: a status is state the component owns, replaced whole — each entry is the state
  // at the moment it was written, so the last one written is what the goal is now.
  const state = agentStateOf([
    goal({ goal: "g1", status: "running", rounds: 1, "round-limit": 5 }),
    goal({ goal: "g1", status: "achieved", rounds: 3, "round-limit": 5 }),
  ]);
  assert.equal(state.goal?.status, "achieved");
  assert.equal(state.goal?.rounds, 3);
  assert.equal(state.goal?.roundLimit, 5);
});

test("an entry of another kind is not misread as a child or a goal", () => {
  const state = agentStateOf([
    { kind: "usage", content: { subagent: "not-a-child" } },
    { kind: "plugin:something-else/status", content: { goal: "g", status: "running" } },
    { kind: "message", content: { text: "hello" } },
  ]);
  assert.equal(state.live.length, 0);
  assert.equal(state.goal, null);
});

test("a malformed entry is passed over, not guessed at", () => {
  // The surface draws what the ledger states; an entry missing the field it needs states
  // nothing about a child.
  const state = agentStateOf([
    { kind: "plugin:subagents/live", content: { provider: "executor" } },
    { kind: "plugin:goals/status", content: { goal: "g1" } },
    { kind: "plugin:subagents/live" },
    { kind: "plugin:subagents/live", content: "not an object" },
    null,
    42,
  ]);
  assert.equal(state.live.length, 0);
  assert.equal(state.goal, null);
});

test("no ledger, and a ledger with nothing to say, both answer an empty state", () => {
  for (const ledger of [null, undefined, []]) {
    const state = agentStateOf(ledger as never);
    assert.deepEqual(state, { live: [], reclaimed: 0, goal: null });
  }
});


test("the subagents panel lists a live child with its provider and task", () => {
  const html = renderToStaticMarkup(
    createElement(SubagentsPanel, {
      entries: [live("a", { provider: "executor", task: "read the tree" }), reclaimed("b")],
    }),
  );
  assert.match(html, /data-subagent="a"/);
  assert.match(html, /data-state="live"/);
  assert.match(html, /read the tree/);
  assert.match(html, /executor/);
  assert.match(html, /data-reclaimed="1"/);
});

test("a session that started no subagent says so, and draws no number", () => {
  // webui.md: a tab with nothing behind it says so rather than showing a number nobody
  // answered. The empty state is a sentence, not "0 subagents".
  const html = renderToStaticMarkup(createElement(SubagentsPanel, { entries: [] }));
  assert.match(html, /data-empty="subagents"/);
  assert.match(html, /started no subagent/);
  assert.doesNotMatch(html, /data-subagent=/);
});

test("a reclaimed child is not listed as live in the panel", () => {
  const html = renderToStaticMarkup(
    createElement(SubagentsPanel, { entries: [live("a"), live("b"), reclaimed("a")] }),
  );
  assert.match(html, /data-subagent="b"/);
  assert.doesNotMatch(html, /data-subagent="a"/);
});

// trajectory.ts — the trajectory ledger's data: the record's own entries.
//
// protocol.md §Trajectory: the trajectory answers what the record holds — every entry the
// session wrote, with time, kind and producer. `session-history` answers the projection.
//
// protocol.md §Transport: "a scalar is its text", so a page read back off the wire carries its
// numbers and booleans as strings. The readings below are what the branches on the values use.

import { test } from "node:test";
import assert from "node:assert/strict";
import { trajectoryOf, countsByKind, hiddenFromProjection } from "../src/trajectory.ts";

test("trajectoryOf reads the page as the record's entries", () => {
  const page = trajectoryOf({
    items: [
      { id: "e1", time: 1700000000, kind: "task", producer: "user", content: "index the repo" },
      { id: "e2", time: 1700000001, kind: "usage", producer: "provider", content: { prompt: 100 } },
    ],
    cursor: "e3",
    has_more: true,
  });
  assert.deepEqual(page, {
    items: [
      { id: "e1", time: 1700000000, kind: "task", producer: "user", content: "index the repo" },
      { id: "e2", time: 1700000001, kind: "usage", producer: "provider", content: { prompt: 100 } },
    ],
    cursor: "e3",
    has_more: true,
  });
});

test("trajectoryOf reads a page as the wire writes it: numbers and booleans as text", () => {
  // protocol.md §Transport — a scalar is its text. This is the shape `/api/rpc` answers.
  const page = trajectoryOf({
    items: [{ id: "e1", time: "1700000000", kind: "task", producer: "user" }],
    cursor: "false",
    has_more: "false",
    reset: "false",
  });
  assert.deepEqual(page, {
    items: [{ id: "e1", time: 1700000000, kind: "task", producer: "user" }],
    cursor: null,
    has_more: false,
  });
});

test("trajectoryOf reads has_more true off the wire and keeps the reset flag", () => {
  const page = trajectoryOf({
    items: [{ id: "e1", time: "1700000000", kind: "task", producer: "user" }],
    cursor: "e7",
    has_more: "true",
    reset: "true",
  });
  assert.equal(page?.has_more, true);
  assert.equal(page?.cursor, "e7");
  assert.equal(page?.reset, true);
});

test("trajectoryOf drops an entry that is not a record entry", () => {
  const page = trajectoryOf({
    items: [
      { id: "e1", time: 1700000000, kind: "task", producer: "user" },
      { time: 1700000001, kind: "usage", producer: "provider" },
      { id: "e3", kind: "usage", producer: "provider" },
      { id: "e4", time: 1700000002, producer: "user" },
      { id: "e5", time: "not a number", kind: "task", producer: "user" },
    ],
    cursor: null,
    has_more: false,
  });
  assert.deepEqual(page, {
    items: [{ id: "e1", time: 1700000000, kind: "task", producer: "user" }],
    cursor: null,
    has_more: false,
  });
});

test("trajectoryOf answers null when what arrived is not a trajectory answer", () => {
  assert.equal(trajectoryOf(null), null);
  assert.equal(trajectoryOf({}), null);
  assert.equal(trajectoryOf({ items: "nope" }), null);
});

test("countsByKind counts the page's entries by kind", () => {
  const counts = countsByKind([
    { id: "e1", time: 1, kind: "task", producer: "user" },
    { id: "e2", time: 2, kind: "usage", producer: "provider" },
    { id: "e3", time: 3, kind: "usage", producer: "provider" },
  ]);
  assert.deepEqual(counts, { task: 1, usage: 2 });
});

test("the kinds the conversation projection passes over are named as such", () => {
  assert.equal(hiddenFromProjection("usage"), true);
  assert.equal(hiddenFromProjection("todo"), true);
  assert.equal(hiddenFromProjection("compact"), true);
  assert.equal(hiddenFromProjection("plugin:jobs/running"), true);
  assert.equal(hiddenFromProjection("reply"), false);
  assert.equal(hiddenFromProjection("task"), false);
});

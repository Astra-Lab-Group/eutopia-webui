// schedules.ts — the scheduled jobs page's data: the schedules the deployment declares.
//
// protocol.md §Schedules: `schedule-list` answers the schedules the deployment declares, each
// with when it is due and the names of the work it starts. A schedule knows when, not what.

import { test } from "node:test";
import assert from "node:assert/strict";
import { schedulesOf, whenText } from "../src/schedules.ts";

test("schedulesOf reads the declared schedules", () => {
  const roster = schedulesOf({
    items: [
      { kind: "at", when: "1700000000", work: ["nightly"] },
      { kind: "after", when: "3600", work: ["sweep", "prune"] },
    ],
  });
  assert.deepEqual(roster, {
    items: [
      { kind: "at", when: "1700000000", work: ["nightly"] },
      { kind: "after", when: "3600", work: ["sweep", "prune"] },
    ],
  });
});

test("schedulesOf reads a numeric when the wire wrote as its digits", () => {
  // protocol.md §Transport: a scalar is its text — a number arrives as a string.
  const roster = schedulesOf({ items: [{ kind: "at", when: 1700000000, work: ["x"] }] });
  assert.equal(roster?.items[0].when, "1700000000");
});

test("schedulesOf drops an entry that is not a schedule", () => {
  const roster = schedulesOf({
    items: [
      { kind: "at", when: "1", work: ["good"] },
      { when: "2", work: ["no kind"] },
      { kind: "at", work: ["no when"] },
      { kind: "", when: "3", work: [] },
    ],
  });
  assert.deepEqual(roster?.items.map((s) => s.kind), ["at"]);
});

test("schedulesOf answers null when what arrived is not a schedule-list answer", () => {
  assert.equal(schedulesOf(null), null);
  assert.equal(schedulesOf({}), null);
  assert.equal(schedulesOf({ items: "nope" }), null);
});

test("a deployment that declares no schedule answers an empty roster, not a null", () => {
  assert.deepEqual(schedulesOf({ items: [] }), { items: [] });
});

test("whenText says when a schedule is due in words a reader can act on", () => {
  assert.equal(whenText({ kind: "at", when: "1700000000", work: [] }), "at 1700000000");
  assert.equal(whenText({ kind: "after", when: "3600", work: [] }), "after 3600");
  assert.equal(whenText({ kind: "when", when: "build", work: [] }), "when build");
  // an unknown kind is shown as the deployment stated it rather than guessed at
  assert.equal(whenText({ kind: "cron", when: "0 3 * * *", work: [] }), "cron 0 3 * * *");
});

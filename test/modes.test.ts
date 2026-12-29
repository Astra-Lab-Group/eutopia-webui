// The input modes, as assertions. input-modes.md §Whether a turn is running decides what is
// available: a surface offers `steer`, `interrupt` and `queue` only while a turn runs, and when
// no turn runs it offers a plain send. A surface that offers a mode the state does not support
// is offering a message the loop will refuse, so availability is derived rather than fixed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { availableModes, modeFor } from "../src/modes.ts";

test("the three modes are offered while a turn runs", () => {
  // Exactly the three input-modes.md names — no fourth. `inject` was a mode no plan named and
  // no caller submitted; the loop refuses it, so offering it here would offer a refusal.
  assert.deepEqual(availableModes(true), ["interrupt", "steer", "queue"]);
});

test("no mode is offered when no turn is running", () => {
  // With no turn running there is nothing to steer, nothing to interrupt and nothing to
  // follow, so the group is absent rather than drawn with a mode the loop would refuse.
  assert.deepEqual(availableModes(false), []);
});

test("the mode travels with the prompt only while a turn runs", () => {
  assert.equal(modeFor(true, "interrupt"), "interrupt");
  assert.equal(modeFor(true, "steer"), "steer");
  assert.equal(modeFor(true, "queue"), "queue");
});

test("with no turn running the prompt carries no mode", () => {
  // An absent mode is the ordinary send: a prompt with no mode is `queue` by default
  // (input-modes.md §What a mode answers), and the interface claims no turn it cannot see.
  assert.equal(modeFor(false, "interrupt"), undefined);
  assert.equal(modeFor(false, "steer"), undefined);
  assert.equal(modeFor(false, "queue"), undefined);
});

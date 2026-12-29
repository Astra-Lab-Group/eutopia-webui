// The session's view ring, as assertions.
//
// slots.md §conversation.view is the session's view ring: the conversation is one view, a
// trajectory ledger another, an audit a third — each a contribution of the same slot. The
// shell must not keep its own list beside them: a view the interface ships and one a plug-in
// adds are then drawn the same way, and the bar can only offer what is registered.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { declareSlot, declareContribution, contributionsOf } from "../src/slots.ts";
import { activeView, showsViewBar } from "../src/views.ts";

test("the view ring is the contributions registered in conversation.view", () => {
  declareSlot("test.ring", "list", "root", "view");
  declareContribution({ slot: "test.ring", key: "one", kind: "view", title: "One" });
  declareContribution({ slot: "test.ring", key: "two", kind: "view", title: "Two" });

  const ring = contributionsOf("test.ring").map((c) => c.key);
  assert.deepEqual(ring, ["one", "two"]);
});

test("the tab bar appears only while two or more views are available", () => {
  assert.equal(showsViewBar([]), false);
  assert.equal(showsViewBar([{ key: "conversation", title: "Conversation" }]), false);
  assert.equal(
    showsViewBar([
      { key: "conversation", title: "Conversation" },
      { key: "trajectory", title: "Trajectory" },
    ]),
    true,
  );
});

test("a view the session was left on is shown again while it is still available", () => {
  const views = [
    { key: "conversation", title: "Conversation" },
    { key: "trajectory", title: "Trajectory" },
  ];
  assert.equal(activeView(views, "trajectory"), "trajectory");
  // one that is gone falls back to the first rather than showing nothing
  assert.equal(activeView(views, "gone"), "conversation");
  assert.equal(activeView(views, undefined), "conversation");
});

// The shell must draw the ring from what is registered, not from a list it keeps: a
// hardcoded `VIEWS` beside the contributions would let the two disagree, and a view a
// plug-in added would never be offered.
test("the shell keeps no view list of its own", () => {
  const app = readFileSync(join(new URL("../src", import.meta.url).pathname, "App.tsx"), "utf8");
  assert.equal(/const\s+VIEWS\s*=/.test(app), false, "App keeps a VIEWS constant");
  assert.ok(app.includes('contributionsOf("conversation.view")'), "the ring comes from the slot");
  assert.ok(app.includes('slot="conversation.view"'), "the view body is a keyed slot render");
});

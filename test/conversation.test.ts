// The conversation fold, as assertions. protocol.md §Updates: every session/update carries
// seq; a message is delta; `done` is the terminating marker.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendMessage, fold, fromPage } from "../src/conversation.ts";

test("a delta continues the message it belongs to", () => {
  let c = fold([], [
    { seq: 1, kind: "message", role: "assistant", text: "Hel", messageId: "m1", delta: true },
    { seq: 2, kind: "message", role: "assistant", text: "lo", messageId: "m1", delta: true },
  ]).conversation;
  assert.equal(c.length, 1);
  assert.equal((c[0] as { text: string }).text, "Hello");
});

test("a whole message (no delta) is its own item", () => {
  const c = fold([], [
    { seq: 1, kind: "message", role: "assistant", text: "done", messageId: "m1" },
  ]).conversation;
  assert.equal(c.length, 1);
  assert.equal((c[0] as { text: string }).text, "done");
});

test("a replayed update is deduplicated by seq", () => {
  const first = fold([], [{ seq: 1, kind: "message", text: "a", messageId: "m1" }]);
  // a reconnected stream replays seq 1 and continues at 2
  const again = fold(first.conversation, [
    { seq: 1, kind: "message", text: "a", messageId: "m1" },
    { seq: 2, kind: "message", text: "b", messageId: "m2" },
  ]);
  assert.equal(again.conversation.length, 2);
  assert.equal(again.lastSeq, 2);
});

test("tool-call, result and done are assembled", () => {
  const c = fold([], [
    { seq: 1, kind: "tool-call", id: "c1", name: "terminal", arguments: { command: "ls" } },
    { seq: 2, kind: "result", id: "c1", status: "ok", content: "README.md" },
    { seq: 3, kind: "done", state: "concluded" },
  ]).conversation;
  assert.deepEqual(c.map((i) => i.kind), ["tool-call", "result", "done"]);
});

test("an unknown kind is not shown", () => {
  const c = fold([], [{ seq: 1, kind: "invented-event", x: 1 }]).conversation;
  assert.equal(c.length, 0);
});

test("a history page becomes the conversation's base", () => {
  const c = fromPage([
    { seq: 1, kind: "message", role: "user", text: "hi", messageId: "u1" },
    { seq: 2, kind: "message", role: "assistant", text: "hello", messageId: "a1" },
  ]);
  assert.equal(c.length, 2);
  assert.equal(c[0].seq, 1);
});

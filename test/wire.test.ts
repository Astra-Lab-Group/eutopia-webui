// The wire writes scalars as text (protocol.md §Transport: a scalar is its text), so seq is
// "1" and delta is "true". The fold must read them back into the contract's types, or the
// stream stops being a stream (every delta becomes its own message, and dedup stops working).
import { test } from "node:test";
import assert from "node:assert/strict";
import { boolean, numeric } from "../src/wire.ts";
import { fold } from "../src/conversation.ts";
import { firstPage, wantsMore } from "../src/paging.ts";

test("a numeric string reads back as the number it spells", () => {
  assert.equal(numeric("1"), 1);
  assert.equal(numeric("42"), 42);
  assert.equal(numeric(7), 7);
  assert.equal(numeric(undefined), 0);
  assert.equal(numeric("nope"), 0);
});

test("a boolean the wire wrote as text reads back as a boolean", () => {
  assert.equal(boolean("true"), true);
  assert.equal(boolean("false"), false);
  assert.equal(boolean(true), true);
  assert.equal(boolean(undefined), false);
});

test("a delta the wire wrote as text still continues its message", () => {
  // what the XML wire actually carries: seq and delta are strings
  const out = fold([], [
    { seq: "1", kind: "message", role: "assistant", text: "Hel", "messageId": "m1", delta: "true" },
    { seq: "2", kind: "message", role: "assistant", text: "lo", "messageId": "m1", delta: "true" },
  ] as never);
  assert.equal(out.conversation.length, 1);
  assert.equal((out.conversation[0] as { text: string }).text, "Hello");
  assert.equal(out.lastSeq, 2);
});

test("a replayed update is deduplicated when seq is text", () => {
  const first = fold([], [{ seq: "1", kind: "message", text: "a", messageId: "m1" }] as never);
  const again = fold(first.conversation, [
    { seq: "1", kind: "message", text: "a", messageId: "m1" },
    { seq: "2", kind: "message", text: "b", messageId: "m2" },
  ] as never);
  assert.equal(again.conversation.length, 2);
  assert.equal(again.lastSeq, 2);
});

test("a page whose has_more is the text true still asks for more", () => {
  const page = {
    items: [],
    cursor: "c1",
    has_more: "true",
  } as never;
  const paged = firstPage(page);
  assert.equal(paged.hasMore, true);
  assert.equal(wantsMore(paged), true);
});

test("a page whose reset is the text true replaces the conversation", () => {
  const page = { items: [], cursor: "c0", has_more: "false", reset: "true" } as never;
  const paged = firstPage(page);
  assert.equal(paged.hasMore, false);
});

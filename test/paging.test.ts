// Paging, as assertions. docs/reference/webui.md §A long conversation is paged: the cursor is
// the interface's anchor; a reset reply reloads from the start; an empty page ends it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { firstPage, olderPage, wantsMore } from "../src/paging.ts";

const page = (items: { seq: number; kind: string; [k: string]: unknown }[], cursor: string | null, has_more: boolean) => ({
  items,
  cursor,
  has_more,
});

test("a first page becomes the conversation's base", () => {
  const p = firstPage(page([{ seq: 1, kind: "message", text: "a", messageId: "m1" }], "c2", true));
  assert.equal(p.conversation.length, 1);
  assert.equal(p.cursor, "c2");
  assert.equal(p.hasMore, true);
});

test("an older page is prepended, in order", () => {
  const base = firstPage(page([{ seq: 5, kind: "message", text: "new", messageId: "m5" }], "c5", true));
  const older = olderPage(base, page([{ seq: 1, kind: "message", text: "old", messageId: "m1" }], null, false));
  assert.deepEqual(
    older.conversation.map((i) => i.seq),
    [1, 5],
  );
  assert.equal(older.hasMore, false);
  assert.equal(older.cursor, null);
});

test("a reset reply replaces the conversation rather than stitching two versions", () => {
  const base = firstPage(page([{ seq: 5, kind: "message", text: "new", messageId: "m5" }], "c5", true));
  const reset = olderPage(base, { ...page([{ seq: 1, kind: "message", text: "fresh", messageId: "f1" }], null, false), reset: true });
  assert.equal(reset.conversation.length, 1);
  assert.equal((reset.conversation[0] as { text: string }).text, "fresh");
});

test("an empty page ends the asking", () => {
  const done = firstPage(page([], null, false));
  assert.equal(wantsMore(done), false);
  const more = firstPage(page([{ seq: 1, kind: "message", text: "a", messageId: "m1" }], "c2", true));
  assert.equal(wantsMore(more), true);
});

test("a page with has_more but no cursor does not ask again", () => {
  const weird = firstPage(page([{ seq: 1, kind: "message", text: "a", messageId: "m1" }], null, true));
  assert.equal(wantsMore(weird), false);
});

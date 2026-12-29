// The waiting queue, as assertions. protocol.md §Queue: the mode travels with the text, only
// the two modes that wait are on the wire, and an empty queue draws nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueueStatus, queueOf } from "../src/queue.ts";

test("the wire's items are read as the interface's", () => {
  const raw = { items: [{ mode: "queue", text: "second thing" }, { mode: "steer", text: "change of plan" }] };
  assert.deepEqual(queueOf(raw), {
    items: [
      { mode: "queue", text: "second thing" },
      { mode: "steer", text: "change of plan" },
    ],
  });
});

test("only the two modes that wait are shown as waiting", () => {
  // input-modes.md §The three behaviours, in order: the interrupt itself is not a message and
  // is never on the wire — the message it carries waits as a `queue` entry, which is shown,
  // because what waits is what `session-queue` reads out of the inbox. A mode the interface
  // does not know is not a waiting message either.
  const q = queueOf({ items: [{ mode: "interrupt", text: "stop" }, { mode: "nonsense", text: "x" }] });
  assert.deepEqual(q, { items: [] });
});

test("a queue that is not a queue answer is refused", () => {
  assert.equal(queueOf(null), null);
  assert.equal(queueOf({}), null);
  assert.equal(queueOf({ items: "not a list" }), null);
});

test("an empty queue draws nothing", () => {
  // Nothing is waiting, and a line saying so would be a claim about a state the deployment
  // did not report.
  assert.equal(renderToStaticMarkup(createElement(QueueStatus, { queue: { items: [] } })), "");
  assert.equal(renderToStaticMarkup(createElement(QueueStatus, { queue: null })), "");
  assert.equal(renderToStaticMarkup(createElement(QueueStatus, {})), "");
});

test("a queue with something waiting draws the count and the modes", () => {
  const html = renderToStaticMarkup(
    createElement(QueueStatus, {
      queue: { items: [{ mode: "queue", text: "second thing" }, { mode: "steer", text: "change of plan" }] },
    }),
  );
  assert.match(html, /2 waiting/);
  assert.match(html, /data-slot="conversation\.status\.queue"/);
  assert.match(html, /data-count="2"/);
  // the tooltip names what is waiting and what each will do when it is taken
  assert.match(html, /queue: second thing/);
  assert.match(html, /steer: change of plan/);
});

test("one waiting message is one, not a plural", () => {
  const html = renderToStaticMarkup(
    createElement(QueueStatus, { queue: { items: [{ mode: "queue", text: "one" }] } }),
  );
  assert.match(html, /1 waiting/);
});

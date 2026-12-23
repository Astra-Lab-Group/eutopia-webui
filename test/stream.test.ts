import test from "node:test";
import assert from "node:assert/strict";
import { subscribe, type StreamEvent } from "../src/stream.ts";

test("a tool id is not a request id", () => {
  const original = globalThis.EventSource;
  const events: StreamEvent[] = [];
  const bus = new EventTarget();
  try {
    Object.assign(globalThis, { EventSource: class {
      addEventListener = bus.addEventListener.bind(bus);
      removeEventListener = bus.removeEventListener.bind(bus);
    }});
    const off = subscribe("s", event => events.push(event));
    bus.dispatchEvent(new MessageEvent("tab/ready", { data: JSON.stringify("tab-2") }));
    for (const [type, kind] of [["session/update", "tool-call"], ["session/update", "result"], ["session/request", "approval"]]) {
      bus.dispatchEvent(new MessageEvent(type, { data: JSON.stringify({ id: "c1", kind, seq: "1" }) }));
    }
    off();
    assert.deepEqual(events.map(e => e.type), ["ready", "update", "update", "request"]);
  } finally {
    if (original) globalThis.EventSource = original;
    else Reflect.deleteProperty(globalThis, "EventSource");
  }
});

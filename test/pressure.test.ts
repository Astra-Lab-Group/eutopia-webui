// The context reading in the status bar, as assertions. protocol.md §Context pressure: the
// reading is computed by the deployment, and the interface shows a reading it was given and
// invents none.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PressureStatus, pressurePercent, readingOf } from "../src/pressure.ts";

const reading = { surfaceTokens: 1420, window: 200000, fraction: 0.0071, nextRequestEstimate: 1478 };

test("a reading the deployment answered is drawn, as a percentage of the window", () => {
  const html = renderToStaticMarkup(createElement(PressureStatus, { reading }));
  assert.match(html, /0\.7% context/);
  assert.match(html, /data-slot="conversation\.status\.pressure"/);
  assert.match(html, /1420 of 200000 tokens/);
});

test("no reading draws nothing at all — not a zero, not a placeholder", () => {
  // protocol.md §Context pressure: "a percentage with no source is a claim about the
  // deployment that nobody made". Every shape of "no reading" draws nothing.
  for (const none of [null, undefined, {}, { surfaceTokens: 1420 }]) {
    assert.equal(renderToStaticMarkup(createElement(PressureStatus, { reading: none })), "");
  }
});

test("a window that is not positive is no reading", () => {
  // "no window means no reading": a fraction measured against a limit that is not there.
  for (const window of [0, -1]) {
    assert.equal(readingOf({ ...reading, window }), null);
    assert.equal(
      renderToStaticMarkup(createElement(PressureStatus, { reading: { ...reading, window } })),
      "",
    );
  }
});

test("the wire's field names are read as the interface's", () => {
  // The protocol names the fields `surface-tokens` and `next-request-estimate`; the interface
  // keeps them as camelCase. A reading in the wire's spelling is the same reading.
  const wire = {
    "surface-tokens": 1420,
    window: 200000,
    fraction: 0.0071,
    "next-request-estimate": 1478,
  };
  assert.deepEqual(readingOf(wire), reading);
});

test("a number that arrives as its digits is the number", () => {
  // protocol.md §Transport writes a number as its digits, so the reading arrives as text.
  // The reading is the same either way; only a value that is not a number at all is refused.
  assert.deepEqual(readingOf({ ...reading, "surface-tokens": "1420", window: "200000" }), reading);
  assert.equal(readingOf({ ...reading, window: "abc" }), null);
  assert.equal(readingOf({ ...reading, surfaceTokens: "abc" }), null);
  assert.equal(readingOf({ ...reading, fraction: "" }), null);
});

test("the percentage is the fraction, to one decimal", () => {
  assert.equal(pressurePercent({ ...reading, fraction: 0.0071 }), 0.7);
  assert.equal(pressurePercent({ ...reading, fraction: 0.71 }), 71);
  assert.equal(pressurePercent({ ...reading, fraction: 1 }), 100);
});

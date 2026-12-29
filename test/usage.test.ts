// The usage totals, as assertions. protocol.md §Usage: the totals are sums over the record's
// `usage` entries, `cache-read` travels only when a provider reported one, and a hit rate
// needs both numbers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UsageStatus, hitRatePercent, usageOf } from "../src/usage.ts";

const totals = { prompt: 3600, completion: 1020, cacheRead: 2700 };

test("the wire's totals are read as the interface's", () => {
  // protocol.md §Transport writes a number as its digits, so the totals arrive as text.
  assert.deepEqual(usageOf({ prompt: "3600", completion: "1020", cacheRead: "2700" }), totals);
});

test("a total that is not a number is refused", () => {
  assert.equal(usageOf({ prompt: "abc", completion: 10 }), null);
  assert.equal(usageOf({ prompt: 10 }), null);
  assert.equal(usageOf(null), null);
});

test("cache-read is absent when the provider reported none — not zero", () => {
  // A zero would claim the providers counted zero cached tokens, which is a different fact
  // from their not counting them (protocol.md §Usage).
  const silent = usageOf({ prompt: 800, completion: 120 });
  assert.deepEqual(silent, { prompt: 800, completion: 120 });
  assert.equal(silent?.cacheRead, undefined);
});

test("the hit rate needs both numbers, and shows nothing when given one", () => {
  assert.equal(hitRatePercent(totals), 75);
  assert.equal(hitRatePercent({ prompt: 3600, completion: 1020 }), null);
  assert.equal(hitRatePercent({ prompt: 0, completion: 0, cacheRead: 0 }), null);
});

test("the status line shows the rate when there is one, the totals when there is not", () => {
  const cached = renderToStaticMarkup(createElement(UsageStatus, { totals }));
  assert.match(cached, /75% cached/);
  assert.match(cached, /data-slot="conversation\.status\.usage"/);
  const silent = renderToStaticMarkup(
    createElement(UsageStatus, { totals: { prompt: 800, completion: 120 } }),
  );
  assert.match(silent, /800\+120 tokens/);
  assert.ok(!silent.includes("cached"), "a silent provider must not be drawn as a cache figure");
});

test("a session with no calls draws zeroes, which is the honest total of nothing", () => {
  const html = renderToStaticMarkup(
    createElement(UsageStatus, { totals: { prompt: 0, completion: 0 } }),
  );
  assert.match(html, /0\+0 tokens/);
});

test("no totals at all draws nothing", () => {
  assert.equal(renderToStaticMarkup(createElement(UsageStatus, { totals: null })), "");
  assert.equal(renderToStaticMarkup(createElement(UsageStatus, {})), "");
});

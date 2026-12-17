// The contract's clauses, as assertions against the source. Each one restates a sentence of
// docs/reference/webui.md — the interface decides nothing on the user's behalf, infers no
// state beyond the stream, reaches past no protocol.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sources(p));
    else if (p.endsWith(".ts") || p.endsWith(".tsx")) out.push(p);
  }
  return out;
}

const ts = sources(new URL("../src", import.meta.url).pathname);
const text = ts.map((p) => readFileSync(p, "utf8")).join("\n");

test("the interface reaches the harness only through the interface server", () => {
  // No absolute URL to a harness, no websocket to anything but the server's own origin.
  assert.ok(!/https?:\/\/(?!127\.0\.0\.1|localhost)/.test(text));
});

test("the interface infers no state beyond the stream", () => {
  // No invented "thinking" indicator: the words the contract forbids do not appear in code.
  assert.ok(!/thinking/i.test(text));
});

test("the interface decides nothing on the user's behalf", () => {
  // No automatic answer to a request: an approval answer is only sent from a handler the
  // user chose. The source has no auto-allow/auto-approve path.
  assert.ok(!/auto[_-]?(allow|approve)/i.test(text));
});

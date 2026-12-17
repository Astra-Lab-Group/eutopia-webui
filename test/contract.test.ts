// The contract's clauses, as assertions against the source. Each one restates a sentence of
// docs/reference/webui.md — the interface decides nothing on the user's behalf, infers no
// state beyond the stream, reaches past no protocol, and talks only to the interface server.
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

test("the browser talks to the interface server's routes, not to the harness", () => {
  // Every fetch path is a route on the same origin: /api/... or /events.
  const paths = [...text.matchAll(/(?:fetch|EventSource)\(\s*[`"']([^`"']+)/g)].map((m) => m[1]);
  assert.ok(paths.length > 0, "expected at least one fetch/EventSource call");
  for (const p of paths) {
    assert.ok(p.startsWith("/api/") || p.startsWith("/events"), `not a same-origin route: ${p}`);
  }
});

test("the browser holds no harness credential", () => {
  // No Authorization header, no bearer token, no cookie of the harness's making.
  assert.ok(!/Authorization|Bearer|document\.cookie/i.test(text));
});

test("the interface does not assemble JSON-RPC frames of its own", () => {
  // No "jsonrpc" key: the server speaks the protocol, the browser calls routes.
  assert.ok(!/jsonrpc/i.test(text));
});

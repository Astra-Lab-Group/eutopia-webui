// mcp.ts — the MCP page's data: the servers the deployment declares.
//
// protocol.md §MCP servers: `mcp-servers` answers the declared servers, each with the name
// its tools are namespaced under, its transport, what it offers, and whether it is connected.
// Declared and connected are two different facts.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mcpServersOf } from "../src/mcp.ts";

test("mcpServersOf reads the declared servers", () => {
  const roster = mcpServersOf({
    items: [
      { name: "docs", transport: "stdio", tools: ["search", "read"], resources: ["file:///a.md"], connected: true },
      { name: "search", transport: "http", url: "http://x", tools: [], resources: [], connected: false },
    ],
  });
  assert.deepEqual(roster, {
    items: [
      { name: "docs", transport: "stdio", tools: ["search", "read"], resources: ["file:///a.md"], connected: true },
      { name: "search", transport: "http", url: "http://x", tools: [], resources: [], connected: false },
    ],
  });
});

test("mcpServersOf reads the wire's text booleans", () => {
  // protocol.md §Transport: a scalar is its text, so `connected` arrives as "true"/"false".
  const roster = mcpServersOf({
    items: [
      { name: "docs", transport: "stdio", tools: [], resources: [], connected: "true" },
      { name: "search", transport: "http", tools: [], resources: [], connected: "false" },
    ],
  });
  assert.equal(roster?.items[0].connected, true);
  assert.equal(roster?.items[1].connected, false);
});

test("mcpServersOf drops a server that is not a server", () => {
  const roster = mcpServersOf({
    items: [
      { name: "docs", transport: "stdio" },
      { transport: "stdio" },
      { name: "no-transport" },
      { name: "", transport: "stdio" },
    ],
  });
  assert.deepEqual(roster?.items.map((s) => s.name), ["docs"]);
});

test("mcpServersOf answers null when what arrived is not an mcp-servers answer", () => {
  assert.equal(mcpServersOf(null), null);
  assert.equal(mcpServersOf({}), null);
  assert.equal(mcpServersOf({ items: "nope" }), null);
});

test("a deployment that declares no server answers an empty roster, not a null", () => {
  assert.deepEqual(mcpServersOf({ items: [] }), { items: [] });
});

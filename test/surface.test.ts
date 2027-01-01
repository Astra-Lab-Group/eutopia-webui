// The surface's own state, as assertions: what a version fact says when the peer stated it,
// and what it says when the peer said nothing.
//
// docs/reference/webui.md §Version and connection facts are on the main surface: the harness
// version is what the harness's own hello carried; a build that supplied none shows as
// unknown, never as an empty value. §The interface infers no state beyond the stream: a state
// dot is drawn from the session summary or the stream.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dotState,
  groupSessions,
  peerVersionFacts,
  sessionState,
  versionFacts,
} from "../src/surface.ts";

test("the harness's own hello becomes the version facts the surface shows", () => {
  const facts = peerVersionFacts({
    versions: { release: "0.5.0", commit: "a01e030", dirty: "true" },
  });
  assert.equal(facts.harness, "0.5.0");
  assert.equal(facts.harnessCommit, "a01e030");
  assert.equal(facts.harnessDirty, true);
});

test("a peer that stated no version leaves the facts absent, not empty", () => {
  const facts = peerVersionFacts({});
  assert.equal("harness" in facts, false);
  assert.equal("harnessCommit" in facts, false);
  assert.equal("harnessDirty" in facts, false);
  assert.equal("server" in facts, false);
});

// ui-server.md §The handshake's answer is kept as what this connection reached: the same
// answer carries the interface server's own build version under `server`, because only the
// harness's came through the handshake.
test("the interface server's own version is shown when it stated one", () => {
  const facts = peerVersionFacts({
    versions: { release: "0.6.4" },
    server: { release: "0.6.4", commit: "af53050" },
  });
  assert.equal(facts.harness, "0.6.4");
  assert.equal(facts.server, "0.6.4");
});

test("a server that stated no version leaves the fact absent, not empty", () => {
  const facts = peerVersionFacts({ versions: { release: "0.6.4" } });
  assert.equal(facts.harness, "0.6.4");
  assert.equal("server" in facts, false);
});

test("a clean build is not marked modified", () => {
  const facts = peerVersionFacts({ versions: { release: "0.5.0", dirty: "false" } });
  assert.equal(facts.harness, "0.5.0");
  assert.equal("harnessDirty" in facts, false);
});

test("the WebUI build names itself even when nothing else is known", () => {
  const facts = versionFacts({});
  assert.equal(typeof facts.webui, "string");
  assert.ok(facts.webui.length > 0);
  assert.equal(facts.harness, undefined);
});

test("a session state is the protocol's own vocabulary, and nothing else", () => {
  assert.equal(sessionState("blank"), "blank");
  assert.equal(sessionState("running"), "running");
  assert.equal(sessionState("idle"), "idle");
  assert.equal(sessionState("archived"), "archived");
  assert.equal(sessionState("thinking"), "unknown");
  assert.equal(sessionState(undefined), "unknown");
});

test("a state dot says needs-input only from a pending request", () => {
  assert.equal(dotState("running", true), "needs-input");
  assert.equal(dotState("running", false), "working");
  assert.equal(dotState("idle", false), "idle");
  assert.equal(dotState("archived", false), "archived");
  assert.equal(dotState("blank", false), "blank");
  // An unknown protocol state is not dressed up as a working one.
  assert.equal(dotState("unknown", false), "idle");
});

test("sessions are grouped by what the summary says, never by a guess", () => {
  const groups = groupSessions([
    { id: "a", project: "alpha" },
    { id: "b", project: "alpha" },
    { id: "c" },
  ]);
  const alpha = groups.find((g) => g.key === "project:alpha");
  assert.ok(alpha);
  assert.deepEqual(alpha.sessions.map((s) => s.id), ["a", "b"]);
  const recent = groups.find((g) => g.key === "recent");
  assert.ok(recent);
  assert.deepEqual(recent.sessions.map((s) => s.id), ["c"]);
});

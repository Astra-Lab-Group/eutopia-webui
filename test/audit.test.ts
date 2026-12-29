// audit.ts — the audit view's data: what the record holds that a reader would verify.
//
// session.md §Compaction: "An operation needing the full history — an audit, a rewind — reads
// every record, not the projection."

import { test } from "node:test";
import assert from "node:assert/strict";
import { auditOf, auditCounts } from "../src/audit.ts";
import type { TrajectoryEntry } from "../src/trajectory.ts";

function entry(over: Partial<TrajectoryEntry>): TrajectoryEntry {
  return { id: "e1", time: 1700000000, kind: "task", producer: "user", ...over };
}

test("auditOf finds a refused tool result", () => {
  const findings = auditOf([
    entry({
      id: "e1",
      kind: "tool-result",
      producer: "tool",
      content: { id: "c1", name: "terminal", status: "refused", text: "no" },
    }),
  ]);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].kind, "refusal");
  assert.equal(findings[0].summary, "terminal was refused");
  assert.equal(findings[0].sourceKind, "tool-result");
});

test("auditOf does not flag a tool result that succeeded", () => {
  const findings = auditOf([
    entry({ kind: "tool-result", content: { id: "c1", name: "terminal", status: "ok" } }),
  ]);
  assert.deepEqual(findings, []);
});

test("auditOf finds a compaction and how many positions it replaced", () => {
  const findings = auditOf([
    entry({ kind: "compact", content: { positions: [1, 2, 3], summary: "…" } }),
  ]);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].kind, "compaction");
  assert.equal(findings[0].summary, "compacted 3 position(s)");
});

test("auditOf finds what a call cost", () => {
  const findings = auditOf([
    entry({ kind: "usage", producer: "provider", content: { prompt: 1200, completion: 340 } }),
  ]);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].kind, "usage");
  assert.equal(findings[0].summary, "1200 in, 340 out");
});

test("auditOf reads a cost the wire wrote as text", () => {
  // protocol.md §Transport: a scalar is its text — this is the shape /api/rpc answers.
  const findings = auditOf([
    entry({ kind: "usage", producer: "provider", content: { prompt: "1200", completion: "340" } }),
  ]);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].summary, "1200 in, 340 out");
});

test("auditOf says nothing was counted when a cost did not arrive", () => {
  const findings = auditOf([entry({ kind: "usage", producer: "provider", content: {} })]);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].summary, "? in, ? out");
});

test("auditOf finds a component's own state entry", () => {
  const findings = auditOf([
    entry({ kind: "plugin:jobs/running", producer: "system", content: "one" }),
  ]);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].kind, "component-state");
  assert.match(findings[0].summary, /plugin:jobs\/running/);
});

test("auditOf ignores ordinary conversation entries", () => {
  const findings = auditOf([
    entry({ kind: "task", content: "do the thing" }),
    entry({ kind: "reply", producer: "model", content: { text: "done" } }),
    entry({ kind: "conclusion", producer: "model", content: "all done" }),
  ]);
  assert.deepEqual(findings, []);
});

test("auditCounts counts the findings by kind", () => {
  const counts = auditCounts(
    auditOf([
      entry({ id: "e1", kind: "usage", content: { prompt: 1, completion: 1 } }),
      entry({ id: "e2", kind: "usage", content: { prompt: 2, completion: 2 } }),
      entry({ id: "e3", kind: "compact", content: { positions: [] } }),
    ]),
  );
  assert.deepEqual(counts, { usage: 2, compaction: 1 });
});

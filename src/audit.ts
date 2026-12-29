// The audit view's data: what the record holds that a reader would want to verify.
//
// session.md §Compaction: "An operation needing the full history — an audit, a rewind — reads
// every record, not the projection." The audit view is that reading, narrowed to the facts a
// reader checks rather than the conversation they follow: operations that were refused, what
// was compacted away, what the calls cost, and the state components recorded under their own
// namespace.
//
// It is a projection of the same `session-trajectory` page the trajectory ledger shows — one
// source, two readings — so the two can never disagree about what the record holds.

import type { TrajectoryEntry } from "./trajectory.ts";

/** What the audit view found: one line per fact a reader would verify. */
export interface AuditFinding {
  entryId: string;
  time: number;
  kind: "refusal" | "compaction" | "usage" | "component-state";
  /** The entry kind it came from, so a reader can trace it back to the record. */
  sourceKind: string;
  summary: string;
}

function contentOf(entry: TrajectoryEntry): Record<string, unknown> {
  const c = entry.content;
  return c && typeof c === "object" && !Array.isArray(c) ? (c as Record<string, unknown>) : {};
}

/** A number the record wrote, read from the wire's text; NaN when there is none. */
function numberOf(raw: unknown): number {
  if (typeof raw === "number") return raw;
  if (typeof raw === "string" && raw !== "") {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return Number.NaN;
}

/** The audit findings, in the record's order. */
export function auditOf(entries: TrajectoryEntry[]): AuditFinding[] {
  const out: AuditFinding[] = [];
  for (const e of entries) {
    if (e.kind === "tool-result") {
      const c = contentOf(e);
      if (c.status === "refused") {
        out.push({
          entryId: e.id,
          time: e.time,
          kind: "refusal",
          sourceKind: e.kind,
          summary: `${String(c.name ?? "a tool")} was refused`,
        });
      }
      continue;
    }
    if (e.kind === "compact") {
      const c = contentOf(e);
      const positions = Array.isArray(c.positions) ? c.positions.length : 0;
      out.push({
        entryId: e.id,
        time: e.time,
        kind: "compaction",
        sourceKind: e.kind,
        summary: positions > 0 ? `compacted ${positions} position(s)` : "compacted the surface",
      });
      continue;
    }
    if (e.kind === "usage") {
      const c = contentOf(e);
      const prompt = numberOf(c.prompt);
      const completion = numberOf(c.completion);
      out.push({
        entryId: e.id,
        time: e.time,
        kind: "usage",
        sourceKind: e.kind,
        summary: `${Number.isNaN(prompt) ? "?" : prompt} in, ${Number.isNaN(completion) ? "?" : completion} out`,
      });
      continue;
    }
    if (e.kind.startsWith("plugin:")) {
      out.push({
        entryId: e.id,
        time: e.time,
        kind: "component-state",
        sourceKind: e.kind,
        summary: `${e.kind} written by ${e.producer || "unknown"}`,
      });
    }
  }
  return out;
}

/** How many findings of each kind. */
export function auditCounts(findings: AuditFinding[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of findings) out[f.kind] = (out[f.kind] ?? 0) + 1;
  return out;
}

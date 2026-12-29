// The trajectory ledger's data: the record's own entries, as `session-trajectory` answers them.
//
// protocol.md §Trajectory: the trajectory answers what the record holds — every entry the
// session wrote, in the order it was written, with time, kind and producer. `session-history`
// answers the projection (compaction applied, only the kinds the conversation shows); the
// trajectory is the ledger behind it.
//
// Like the other data modules this one carries no JSX, so `node --test` loads it directly.

import { boolean } from "./wire.ts";

/** One entry of the record, as `session-trajectory` answers it. */
export interface TrajectoryEntry {
  id: string;
  time: number;
  kind: string;
  producer: string;
  content?: unknown;
}

/** One page of the record's entries. */
export interface TrajectoryPage {
  items: TrajectoryEntry[];
  cursor: string | null;
  has_more: boolean;
  reset?: boolean;
}

function entryOf(raw: unknown): TrajectoryEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || r.id === "") return null;
  if (typeof r.kind !== "string" || r.kind === "") return null;
  // The wire writes a number as its digits and a boolean as text (protocol.md §Transport:
  // "a scalar is its text"), so a value read back is a string; `number` is the reading.
  const time = typeof r.time === "number" ? r.time : Number(r.time);
  if (!Number.isFinite(time)) return null;
  const producer = typeof r.producer === "string" ? r.producer : "";
  return {
    id: r.id,
    time,
    kind: r.kind,
    producer,
    ...(r.content !== undefined ? { content: r.content } : {}),
  };
}

/** A cursor the wire wrote as text; `false` and the empty scalar both mean "no more". */
function cursorOf(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  if (raw === "" || raw === "false") return null;
  return raw;
}

/** The page, or null when what arrived is not a trajectory answer. */
export function trajectoryOf(raw: unknown): TrajectoryPage | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.items)) return null;
  const items: TrajectoryEntry[] = [];
  for (const item of r.items) {
    const entry = entryOf(item);
    if (entry) items.push(entry);
  }
  return {
    items,
    cursor: cursorOf(r.cursor),
    has_more: boolean(r.has_more),
    ...(boolean(r.reset) ? { reset: true } : {}),
  };
}

/** How many entries of each kind the page holds. */
export function countsByKind(entries: TrajectoryEntry[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entries) out[e.kind] = (out[e.kind] ?? 0) + 1;
  return out;
}

/** Whether an entry is one the conversation projection passes over. */
export function hiddenFromProjection(kind: string): boolean {
  return kind === "usage" || kind === "todo" || kind === "compact" || kind.startsWith("plugin:");
}

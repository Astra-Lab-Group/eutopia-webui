// The session's background jobs, as data and as a view.
//
// protocol.md §Jobs: the jobs the session owns, read as they stand. The owner is a label on
// the registry, not an entry in the record — so this is not a projection of the session's
// history, and a session that started no job answers an empty list.
//
// Like `queue.ts` this module carries no JSX so it can be asserted directly (`node --test`
// loads `.ts` and not `.tsx`).

import { createElement } from "react";

/** A job's lifecycle: running, then exactly one of the finished states. */
export type JobState = "running" | "finished";

/** What a finished job reports (jobs.md §What a finished job reports). */
export type JobOutcome = "returned" | "raised" | "cancelled";

/** One job as the wire carries it (protocol.md §Jobs). */
export interface JobRow {
  id: number;
  label: string;
  state: JobState;
  outcome?: JobOutcome;
}

/** The jobs one session owns, newest first. */
export interface JobsState {
  items: JobRow[];
}

function rowOf(entry: unknown): JobRow | null {
  if (!entry || typeof entry !== "object") return null;
  const r = entry as Record<string, unknown>;
  if (typeof r.id !== "number" || typeof r.label !== "string") return null;
  if (r.state !== "running" && r.state !== "finished") return null;
  const outcome =
    r.outcome === "returned" || r.outcome === "raised" || r.outcome === "cancelled"
      ? r.outcome
      : undefined;
  // A finished job carries its outcome; one that claims to be finished without one is not
  // shown as finished, because the surface would have no way to say how it ended.
  if (r.state === "finished" && !outcome) return null;
  return { id: r.id, label: r.label, state: r.state, ...(outcome ? { outcome } : {}) };
}

/** The jobs, or null when what arrived is not a jobs answer. */
export function jobsOf(raw: unknown): JobsState | null {
  if (!raw || typeof raw !== "object") return null;
  if (!Array.isArray((raw as Record<string, unknown>).items)) return null;
  const out: JobRow[] = [];
  for (const entry of (raw as { items: unknown[] }).items) {
    const row = rowOf(entry);
    if (row) out.push(row);
  }
  return { items: out };
}

/** How many of the jobs are still running. */
export function runningCount(jobs: JobsState | null): number {
  return jobs ? jobs.items.filter((j) => j.state === "running").length : 0;
}

/**
 * The jobs line in the status bar (`conversation.status`, slots.md).
 *
 * Nothing to show when the session owns no job: an ordinary conversation never grows a line
 * for a capability it is not using, and a line saying "0 jobs" would be a claim about a
 * state the deployment did not report.
 */
export function JobsStatus({ jobs }: { jobs?: unknown }) {
  const state = jobsOf(jobs ?? null);
  if (!state || state.items.length === 0) return null;
  const running = runningCount(state);
  const finished = state.items.length - running;
  const summary =
    running > 0
      ? finished > 0
        ? `${running} running, ${finished} finished`
        : `${running} running`
      : `${finished} finished`;
  return createElement(
    "span",
    {
      "data-slot": "conversation.status.jobs",
      "data-count": String(state.items.length),
      "data-running": String(running),
      title: state.items
        .map((j) => `${j.label} — ${j.state}${j.outcome ? ` (${j.outcome})` : ""}`)
        .join("\n"),
    },
    summary,
  );
}

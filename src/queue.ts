// The session's waiting messages, as data and as a view.
//
// protocol.md §Queue: what is waiting in the session's inbox, read as it stands — a message
// leaves the inbox the moment the loop takes it, so this is what is waiting now. The mode
// travels with the text because `steer` and `queue` do different things when they are taken
// (input-modes.md §The three behaviours, in order).
//
// Like `pressure.ts` and `usage.ts` this module carries no JSX so it can be asserted directly
// (`node --test` loads `.ts` and not `.tsx`).

import { createElement } from "react";

/** One message waiting in the inbox, with the mode it was submitted under. */
export interface WaitingMessage {
  mode: "queue" | "steer";
  text: string;
}

/** What is waiting in the session's inbox. */
export interface QueueState {
  items: WaitingMessage[];
}

function waitingOf(raw: unknown): WaitingMessage[] {
  if (!raw || typeof raw !== "object") return [];
  const list = (raw as Record<string, unknown>).items;
  if (!Array.isArray(list)) return [];
  const out: WaitingMessage[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const r = entry as Record<string, unknown>;
    const mode = r.mode;
    const text = r.text;
    // Only the two modes that wait travel on the wire (protocol.md §Queue); anything else is
    // not a waiting message and is not shown as one.
    if ((mode === "queue" || mode === "steer") && typeof text === "string") {
      out.push({ mode, text });
    }
  }
  return out;
}

/** The waiting messages, or null when what arrived is not a queue answer. */
export function queueOf(raw: unknown): QueueState | null {
  if (!raw || typeof raw !== "object") return null;
  if (!Array.isArray((raw as Record<string, unknown>).items)) return null;
  return { items: waitingOf(raw) };
}

/**
 * The waiting line in the status bar (`conversation.status`, slots.md). An empty queue draws
 * nothing: nothing is waiting, and a line saying so would be a claim about a state the
 * deployment did not report.
 */
export function QueueStatus({ queue }: { queue?: unknown }) {
  const q = queueOf(queue ?? null);
  if (!q || q.items.length === 0) return null;
  return createElement(
    "span",
    {
      "data-slot": "conversation.status.queue",
      "data-count": String(q.items.length),
      title: q.items.map((m) => `${m.mode}: ${m.text}`).join("\n"),
    },
    `${q.items.length} waiting`,
  );
}

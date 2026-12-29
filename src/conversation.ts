// The conversation, folded from the stream. A pure fold: the same page and the same updates
// yield the same conversation. No state the stream did not carry is invented here.
//
// protocol.md §Updates: every session/update carries `seq`; a message is delta (`delta: true`)
// or whole; `done` is the terminating marker. The wire writes scalars as text, so seq and
// delta are read back into a number and a boolean here (wire.ts).

import { boolean, numeric } from "./wire.ts";

export interface Message {
  seq: number;
  kind: "message";
  role: string;
  text: string;
  messageId: string;
  done: boolean;
  /** The turn this piece belongs to, when known; the interface shows one turn at a time. */
  turn?: number;
  attachments?: { id: string; mediaType?: string; bytes?: number; digest?: string }[];
}

export interface ToolCall {
  seq: number;
  kind: "tool-call";
  id: string;
  name: string;
  arguments: unknown;
}

export interface ToolResult {
  seq: number;
  kind: "result";
  id: string;
  status: string;
  content: unknown;
}

export interface Done {
  seq: number;
  kind: "done";
  state: string;
}

export type Item = Message | ToolCall | ToolResult | Done | TodoList;

/**
 * A todo snapshot: the whole list the model last wrote (protocol.md §Updates). There is no
 * delta to apply — the newest snapshot is the list — and an item names a status or names
 * none, so the interface adds none of its own.
 */
export interface TodoList {
  seq: number;
  kind: "todo";
  items: Record<string, unknown>[];
}

/** The list as the newest snapshot carries it; an older one is not the list. */
export function latestTodo(conversation: Item[]): TodoList | undefined {
  for (let i = conversation.length - 1; i >= 0; i -= 1) {
    const item = conversation[i];
    if (item.kind === "todo") return item;
  }
  return undefined;
}

/** One page of projected history, as session/attach and session/history answer it. */
export interface Page {
  items: { seq: number; kind: string; [k: string]: unknown }[];
  cursor: string | null;
  has_more: boolean;
  seq?: number;
  reset?: boolean;
}

/** A history page item or an update, folded into the conversation. */
export function appendMessage(conversation: Item[], item: Item): Item[] {
  if (item.kind === "message") {
    const last = conversation[conversation.length - 1];
    // A delta continues the message it belongs to: same messageId, still open.
    if (
      last &&
      last.kind === "message" &&
      last.messageId === item.messageId &&
      !last.done &&
      item.text !== undefined
    ) {
      const merged: Message = { ...last, text: last.text + item.text, seq: item.seq };
      return [...conversation.slice(0, -1), merged];
    }
    return [...conversation, { ...item }];
  }
  return [...conversation, item];
}

export interface Applied {
  conversation: Item[];
  /** The last seq seen: the boundary the next page is anchored on. */
  lastSeq: number;
}

export function fold(conversation: Item[], updates: { seq: number; kind: string; [k: string]: unknown }[]): Applied {
  let out = conversation;
  let lastSeq = out.reduce((m, i) => Math.max(m, i.seq), 0);
  for (const raw of updates) {
    // The wire writes seq as text; compare as a number, never as a string.
    const u: { seq: number; kind: string; [k: string]: unknown } = { ...raw, seq: numeric(raw.seq) };
    if (u.seq <= lastSeq) continue; // deduplicate: a reconnected stream may replay
    lastSeq = u.seq;
    const kind = u.kind;
    if (kind === "message") {
      const attachments = Array.isArray(u.attachments)
        ? u.attachments.filter((value): value is Record<string, unknown> => !!value && typeof value === "object")
            .map((value) => ({
              id: String(value.id ?? ""),
              mediaType: value.mediaType === undefined ? undefined : String(value.mediaType),
              bytes: value.bytes === undefined ? undefined : numeric(value.bytes),
              digest: value.digest === undefined ? undefined : String(value.digest),
            }))
        : undefined;
      out = appendMessage(out, {
        seq: u.seq,
        kind: "message",
        role: String(u.role ?? "assistant"),
        text: String(u.text ?? ""),
        messageId: String(u.messageId ?? `seq-${u.seq}`),
        done: !boolean(u.delta),
        ...(attachments?.length ? { attachments } : {}),
      });
    } else if (kind === "tool-call") {
      out = [...out, { seq: u.seq, kind: "tool-call", id: String(u.id ?? ""), name: String(u.name ?? ""), arguments: u.arguments }];
    } else if (kind === "result") {
      out = [...out, { seq: u.seq, kind: "result", id: String(u.id ?? ""), status: String(u.status ?? ""), content: u.content }];
    } else if (kind === "done") {
      out = [...out, { seq: u.seq, kind: "done", state: String(u.state ?? "") }];
    } else if (kind === "todo") {
      // The whole list, as the newest snapshot carries it: the record keeps snapshots and the
      // last write wins, so there is no delta to merge. The items are the harness's own
      // objects, carried as they came; no status is added to an item that named none.
      const items = Array.isArray(u.items)
        ? (u.items as unknown[]).filter(
            (value): value is Record<string, unknown> => !!value && typeof value === "object",
          )
        : [];
      out = [...out, { seq: u.seq, kind: "todo", items }];
    }
    // An unknown kind is not an update the contract defines: it is not shown.
  }
  return { conversation: out, lastSeq };
}

/** A page's items, in the shape the fold takes. */
export function toPage(page: Page): { seq: number; kind: string; [k: string]: unknown }[] {
  return page.items;
}

/** A page (session/attach or session/history) becomes the conversation's base. */
export function fromPage(items: { seq: number; kind: string; [k: string]: unknown }[]): Item[] {
  return fold([], items).conversation;
}

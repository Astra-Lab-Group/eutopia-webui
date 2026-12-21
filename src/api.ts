// The interface server's routes, as the browser calls them. Same origin only: the server
// speaks the protocol; the browser names a route, never a JSON-RPC frame and never a harness
// address (docs/reference/webui.md §The interface talks to the interface server only).

export interface SessionSummary {
  id: string;
  state?: string;
  title?: string;
  lastActivity?: number;
}

export interface HistoryItem {
  seq: number;
  kind: string;
  [key: string]: unknown;
}

export interface Page {
  items: HistoryItem[];
  cursor: string | null;
  has_more: boolean;
  seq?: number;
  reset?: boolean;
}

export interface Update {
  seq: number;
  kind: string;
  [key: string]: unknown;
}

/** One protocol method, through the server: POST /api/rpc { method, params }. */
export async function rpc<T>(method: string, params: unknown = {}): Promise<T> {
  const r = await fetch("/api/rpc", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method, params }),
  });
  if (!r.ok) throw new Error(`rpc ${method}: ${r.status}`);
  return (await r.json()) as T;
}

export async function listSessions(): Promise<SessionSummary[]> {
  const r = await fetch("/api/sessions");
  if (!r.ok) throw new Error(`sessions: ${r.status}`);
  const body = (await r.json()) as unknown;
  // protocol.md §Session list: the reply is { items, cursor, has_more }. A backend that
  // answers a bare array is the same list; accept both.
  if (Array.isArray(body)) return body as SessionSummary[];
  if (body && typeof body === "object" && Array.isArray((body as { items?: unknown }).items)) {
    return (body as { items: SessionSummary[] }).items;
  }
  return [];
}

export interface NewSession {
  session: string;
  capabilities?: string[];
}

/** Open a new session: the server allocates the identifier (protocol.md §The session). */
export async function newSession(): Promise<NewSession> {
  const reply = await rpc<unknown>("session-new", {});
  // The reply is the identifier, or an object carrying it with the capability set.
  if (typeof reply === "string") return { session: reply };
  if (reply && typeof reply === "object") {
    const r = reply as { session?: string; id?: string; capabilities?: string[] };
    return { session: String(r.session ?? r.id ?? ""), capabilities: r.capabilities };
  }
  return { session: "" };
}

export function attach(session: string, cursor: string | null = null): Promise<Page> {
  return rpc<Page>("session-attach", cursor ? { session, cursor } : { session });
}

export function history(session: string, cursor: string | null = null): Promise<Page> {
  return rpc<Page>("session-history", cursor ? { session, cursor } : { session });
}

export function prompt(session: string, text: string, mode?: string): Promise<unknown> {
  return rpc("session-prompt", mode ? { session, text, mode } : { session, text });
}

export function cancel(session: string): Promise<unknown> {
  return rpc("session-cancel", { session });
}

// protocol.md §Session: a fork branches at a completed turn and is a new session; a rewind
// forks there and keeps the branch as the current session (the tab stays, the identifier
// behind it changes). `at` is the entry id of the user input being acted on.
export function fork(session: string, at: string): Promise<unknown> {
  return rpc("session-fork", { session, at });
}

export function rewind(session: string, at: string, text: string): Promise<unknown> {
  return rpc("session-rewind", { session, at, text });
}

export function answer(session: string, id: string, value: string): Promise<unknown> {
  return rpc("session-answer", { session, id, answer: value });
}

export interface ModelEntry {
  id: string;
  provider?: string;
  window?: number;
  reasoning?: string[];
  label?: string;
}

export function models(): Promise<ModelEntry[]> {
  return rpc<ModelEntry[]>("session-models", {});
}

export function selectModel(
  session: string,
  provider: string,
  model: string,
  reasoning?: string,
): Promise<unknown> {
  return rpc("session-select-model", reasoning ? { session, provider, model, reasoning } : { session, provider, model });
}

/** The interface's own state: where the user last read. */
export async function seen(session: string, cursor: string | null): Promise<void> {
  await fetch("/api/seen", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session, cursor }),
  });
}

// The deployment's configuration, through the protocol's own two methods
// (docs/reference/webui.md §Settings show the deployment's configuration).

export interface DescribedComponent {
  id: string;
  config: Array<Record<string, unknown>> | Record<string, unknown>;
}

export function configDescribe(): Promise<DescribedComponent[] | { components: DescribedComponent[] }> {
  return rpc("config-describe", {});
}

export function configSet(component: string, field: string, value: unknown): Promise<unknown> {
  return rpc("config-set", { component, field, value });
}

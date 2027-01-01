// The interface server's routes, as the browser calls them. Same origin only: the server
// speaks the protocol; the browser names a route, never a JSON-RPC frame and never a harness
// address (docs/reference/webui.md §The interface talks to the interface server only).

import { tabHeaders } from "./stream.ts";
import { readingOf, type PressureReading } from "./pressure.ts";
import { usageOf, type UsageTotals } from "./usage.ts";
import { queueOf, type QueueState } from "./queue.ts";
import { jobsOf, type JobsState } from "./jobs.ts";
import { presetOf } from "./approval.ts";
import { skillsOf, type SkillsCatalogue } from "./skills.ts";
import { trajectoryOf, type TrajectoryPage } from "./trajectory.ts";
import { mcpServersOf, type McpServers } from "./mcp.ts";
import { createdProjectOf, projectsOf, type Project } from "./projects.ts";
import { schedulesOf, type ScheduleList } from "./schedules.ts";


export interface SessionModelChoice {
  provider?: string;
  model?: string;
  reasoning?: string;
}

export interface SessionSummary {
  id: string;
  state?: string;
  title?: string;
  lastActivity?: number;
  /** protocol.md §Session list: the model in force for the session, or absent when the
   *  session has made no choice and the deployment's default is in force. */
  model?: SessionModelChoice;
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

export interface AttachmentReference {
  id: string;
  mediaType?: string;
  bytes?: number;
  digest?: string;
}

export interface Update {
  seq: number;
  kind: string;
  [key: string]: unknown;
}

/** One protocol method, through the server: POST /api/rpc { method, params }. */
export async function rpc<T>(method: string, params: unknown = {}, options: { signal?: AbortSignal } = {}): Promise<T> {
  const r = await fetch("/api/rpc", {
    method: "POST",
    headers: { ...await tabHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ method, params }),
    signal: options.signal,
  });
  if (!r.ok) throw new Error(`rpc ${method}: ${r.status}`);
  const body = await r.json();
  if (body?.error) throw new Error(body.error.message ?? body.error.code ?? method);
  return body as T;
}

export async function listSessions(): Promise<SessionSummary[]> {
  const r = await fetch("/api/sessions", { headers: await tabHeaders() });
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

/**
 * One page of the record's own entries (protocol.md §Trajectory) — the ledger, not the
 * projection. `session-history` answers what the conversation shows; this answers what the
 * record holds, including the kinds the projection passes over.
 */
export function trajectory(session: string, cursor: string | null = null): Promise<TrajectoryPage | null> {
  return rpc<Record<string, unknown> | null>(
    "session-trajectory",
    cursor ? { session, cursor } : { session },
  )
    .then((raw) => trajectoryOf(raw))
    .catch(() => null);
}

export function prompt(session: string, text: string, mode?: string, attachments: AttachmentReference[] = []): Promise<unknown> {
  return rpc("session-prompt", { session, text, ...(mode ? { mode } : {}), ...(attachments.length ? { attachments } : {}) });
}

export function cancel(session: string): Promise<unknown> {
  return rpc("session-cancel", { session });
}

/** Close a session: the record stays on disk (protocol.md §Session: Close). */
export function closeSession(session: string): Promise<unknown> {
  return rpc("session-close", { session });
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

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function bytesFromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function attachmentReference(value: unknown): AttachmentReference {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return {
    id: String(v.id ?? ""),
    mediaType: v.mediaType === undefined ? undefined : String(v.mediaType),
    bytes: v.bytes === undefined ? undefined : Number(v.bytes),
    digest: v.digest === undefined ? undefined : String(v.digest),
  };
}

export async function uploadAttachment(
  file: File,
  onProgress?: (uploaded: number, total: number) => void,
  signal?: AbortSignal,
): Promise<AttachmentReference> {
  const opened = await rpc<{ uploadId?: string; chunkSize?: number }>("attachment-open", {
    mediaType: file.type || "text/plain",
    bytes: file.size,
  }, { signal });
  const uploadId = String(opened.uploadId ?? "");
  const chunkSize = Math.max(1, Number(opened.chunkSize ?? 1048576));
  if (!uploadId) throw new Error("attachment-open returned no upload id");
  try {
    let uploaded = 0;
    for (let offset = 0, index = 0; offset < file.size; offset += chunkSize, index += 1) {
      const bytes = new Uint8Array(await file.slice(offset, Math.min(offset + chunkSize, file.size)).arrayBuffer());
      await rpc("attachment-chunk", { uploadId, index, data: base64(bytes) }, { signal });
      uploaded += bytes.length;
      onProgress?.(uploaded, file.size);
    }
    const committed = await rpc<unknown>("attachment-commit", { uploadId }, { signal });
    const reference = attachmentReference(committed);
    if (!reference.id) throw new Error("attachment-commit returned no reference");
    onProgress?.(file.size, file.size);
    return reference;
  } catch (error) {
    await rpc("attachment-abort", { uploadId }).catch(() => undefined);
    throw error;
  }
}

export async function downloadAttachment(reference: AttachmentReference): Promise<Blob> {
  const reply = await rpc<{ data?: string }>("attachment-get", { id: reference.id });
  const bytes = bytesFromBase64(String(reply.data ?? ""));
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], {
    type: reference.mediaType || "application/octet-stream",
  });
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

/**
 * The skills the deployment offers (protocol.md §Skills). The catalogue is the deployment's,
 * not a session's, so the call takes no session.
 */
export function skillsCatalogue(): Promise<SkillsCatalogue | null> {
  return rpc<Record<string, unknown> | null>("skills-catalogue", {})
    .then((raw) => skillsOf(raw))
    .catch(() => null);
}

/**
 * The MCP servers the deployment declares (protocol.md §MCP servers). Declared and connected
 * are two different facts: `connected` says which of the declared servers are live.
 */
export function mcpServers(): Promise<McpServers | null> {
  return rpc<Record<string, unknown> | null>("mcp-servers", {})
    .then((raw) => mcpServersOf(raw))
    .catch(() => null);
}

/**
 * The projects this deployment holds (protocol.md §Projects). A project is an entity of its
 * own; a session belongs to one by a relation.
 */
export function projectList(): Promise<{ items: Project[] } | null> {
  return rpc<Record<string, unknown> | null>("project-list", {})
    .then((raw) => projectsOf(raw))
    .catch(() => null);
}

/** Make a project. A name already taken is refused by the deployment, not overwritten. */
export function projectCreate(name: string, description?: string): Promise<Project | null> {
  return rpc<Record<string, unknown> | null>("project-create",
    description ? { name, description } : { name })
    .then((raw) => createdProjectOf(raw))
    .catch(() => null);
}

/**
 * Put a session in a project, or in none (protocol.md §Projects). The affiliation is the
 * caller's act: nothing about the session's record changes, because it is not in the record.
 */
export function projectMove(session: string, project: string | null = null): Promise<unknown> {
  return rpc("project-move", project ? { session, project } : { session, project: "" });
}

/**
 * The schedules the deployment declares (protocol.md §Schedules). A schedule knows when, not
 * what: it carries the work's names and no procedure.
 */
export function scheduleList(): Promise<ScheduleList | null> {
  return rpc<Record<string, unknown> | null>("schedule-list", {})
    .then((raw) => schedulesOf(raw))
    .catch(() => null);
}

/**
 * The approval preset the deployment runs (protocol.md §Approval). It is the deployment's
 * property, so it is the same for every session; a deployment that named none answers an
 * empty object and this reads null — an absence, not a name the surface made up.
 */
export function approvalPreset(): Promise<string | null> {
  // The one reading of the wire's `{ preset? }`: the surface never parses it itself.
  return rpc<unknown>("approval-preset", {})
    .then((raw) => presetOf(raw))
    .catch(() => null);
}

/** One context pressure reading (protocol.md §Context pressure). */
export type { PressureReading } from "./pressure.ts";
export { readingOf } from "./pressure.ts";

/** The session's usage totals (protocol.md §Usage). */
export type { UsageTotals } from "./usage.ts";
export { usageOf } from "./usage.ts";

/** What is waiting in the session's inbox (protocol.md §Queue). */
export type { QueueState } from "./queue.ts";
export { queueOf } from "./queue.ts";

/** The background jobs the session owns (protocol.md §Jobs). */
export type { JobsState, JobRow } from "./jobs.ts";
export { jobsOf, runningCount } from "./jobs.ts";

/**
 * The session's context pressure, as the deployment computes it. A deployment with no
 * reading answers nothing: the interface then shows no context figure at all — a percentage
 * with no source is a claim about the deployment that nobody made.
 */
export function pressure(session: string): Promise<PressureReading | null> {
  return rpc<Record<string, unknown> | null>("session-pressure", { session })
    .then((raw) => readingOf(raw))
    .catch(() => null);
}

/**
 * What the session's calls cost, as the providers counted (protocol.md §Usage). A deployment
 * with no usage accounting answers nothing: the interface then shows no usage figure — a
 * total with no source is a claim about the deployment that nobody made.
 */
export function usageTotals(session: string): Promise<UsageTotals | null> {
  return rpc<Record<string, unknown> | null>("session-usage", { session })
    .then((raw) => usageOf(raw))
    .catch(() => null);
}

/**
 * What is waiting in the session's inbox (protocol.md §Queue). A deployment that keeps no
 * inbox, or a session with nothing waiting, answers an empty list — the interface then draws
 * nothing, because an empty queue is not a thing to show.
 */
export function queueState(session: string): Promise<QueueState | null> {
  return rpc<Record<string, unknown> | null>("session-queue", { session })
    .then((raw) => queueOf(raw))
    .catch(() => null);
}

/**
 * The background jobs the session owns (protocol.md §Jobs). A session that started none
 * answers an empty list — the interface then draws nothing, because an empty roster is not
 * a thing to show.
 */
export function jobsState(session: string): Promise<JobsState | null> {
  return rpc<Record<string, unknown> | null>("session-jobs", { session })
    .then((raw) => jobsOf(raw))
    .catch(() => null);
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
    headers: { ...await tabHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ session, cursor }),
  });
}

/**
 * What `/api/peer` answers with: the harness's own statement from the handshake
 * (protocol.md §Handshake), and the interface server's own statement about its build under
 * `server` (ui-server.md §The handshake's answer is kept as what this connection reached).
 * Either side may have said nothing — a field a build did not supply is absent, not empty.
 */
export interface PeerFacts {
  protocol?: string;
  kind?: string;
  versions?: { release?: string; commit?: string; dirty?: string };
  server?: { release?: string; commit?: string; dirty?: string };
}

/** What this connection reached, as the server kept it from the handshake. */
export async function peer(): Promise<PeerFacts> {
  const response = await fetch("/api/peer", { headers: await tabHeaders() });
  if (!response.ok) throw Error(`peer: ${response.status}`);
  return (await response.json()) as PeerFacts;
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

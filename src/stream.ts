// The real-time channel: the server pushes session/update and session/request on /events
// (text/event-stream). The interface displays what arrives and nothing else — it never
// infers a state the stream did not carry (docs/reference/webui.md).

import { numeric, record } from "./wire.ts";

export interface RequestMessage {
  id: string;
  kind: string;
  /** The payload object (approval: operation/consequence/options; question: text/choices). */
  request?: unknown;
  [k: string]: unknown;
}

export type StreamEvent =
  | { type: "update"; session: string; update: { seq: number; kind: string; [k: string]: unknown } }
  | { type: "settled"; session: string; id: string }
  | { type: "request"; session: string; request: RequestMessage }
  | { type: "ready"; session: string };

export type StreamListener = (event: StreamEvent) => void;

// One EventSource for the document, including list and settings calls before
// a session is selected. The routing handle never goes in the URL.
let channel: EventSource | undefined;
function waitingForTab() {
  let resolve!: (value: string) => void;
  const promise = new Promise<string>(done => { resolve = done; });
  return { resolve, promise };
}
let ready = waitingForTab();
let connected = false;
const lost = new Set<() => void>();
export function onConnectionLost(listener: () => void) {
  lost.add(listener);
  connection();
  return () => { lost.delete(listener); };
}
function connection(): EventSource {
  if (!channel) {
    channel = new EventSource('/events');
    channel.addEventListener('tab/ready', ev => {
      ready.resolve(JSON.parse((ev as MessageEvent).data));
      connected = true;
    });
    channel.onerror = () => {
      if (!connected) return;
      connected = false;
      ready = waitingForTab();
      lost.forEach(listener => listener());
    };
  }
  return channel;
}
export async function tabHeaders() {
  connection();
  return { 'X-Eutopia-Tab': await ready.promise };
}

export function subscribe(session: string, onEvent: StreamListener): () => void {
  const source = connection();
  const handle = (ev: MessageEvent<string>) => {
    try {
      const method = (ev.type || "message") as string;
      if (method === "tab/ready") {
        onEvent({ type: "ready", session });
        return;
      }
      const data = record(JSON.parse(ev.data));
      if (data.session && data.session !== session) return;
      if (method === "session/request-settled") {
        onEvent({ type: "settled", session, id: String(data.requestId) });
        return;
      }
      if (method === "session/request") {
        onEvent({
          type: "request",
          session,
          request: { ...data, id: String(data.id ?? ""), kind: String(data.kind ?? "") },
        });
        return;
      }
      const seq = numeric(data.seq);
      const kind = typeof data.kind === "string" ? data.kind : "message";
      onEvent({ type: "update", session, update: { ...data, seq, kind } });
    } catch {
      // A frame that is not JSON is not an update; the stream carries only its own kinds.
    }
  };
  // The server names the event kind in `event:`; listen for the names the protocol defines.
  const types = ["message", "session/update", "session/request", "session/request-settled", "tab/ready"];
  for (const name of types) {
    source.addEventListener(name, handle as EventListener);
  }
  return () => types.forEach(name => source.removeEventListener(name, handle as EventListener));
}

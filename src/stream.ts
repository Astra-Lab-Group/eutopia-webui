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
  | { type: "request"; session: string; request: RequestMessage };

export type StreamListener = (event: StreamEvent) => void;

/**
 * Subscribe to one session's stream. The server's /events route takes the session in the
 * query string; a browser's EventSource reconnects on its own, and the server re-attaches.
 */
export function subscribe(session: string, onEvent: StreamListener): () => void {
  const source = new EventSource(`/events?session=${encodeURIComponent(session)}`);
  const handle = (ev: MessageEvent<string>) => {
    try {
      const data = record(JSON.parse(ev.data));
      const method = (ev.type || "message") as string;
      if (method === "session/request" || (("id" in data) && ("kind" in data))) {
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
  for (const name of ["message", "session/update", "session/request"]) {
    source.addEventListener(name, handle as EventListener);
  }
  return () => source.close();
}

// The conversation view: the `conversation` contribution of `conversation.view`
// (eutopia-ui-server/docs/reference/slots.md §The window around the conversation).
//
// It draws what the stream carried — messages, tool calls with their paired results, the
// terminating `done`, and the requests the harness sent (approval, question). A message's
// actions are the protocol's own two operations: `session/fork` and `session/rewind`
// (docs/reference/webui.md §Acting on a message).

import { Fragment, useState } from "react";
import { answer, downloadAttachment } from "./api";
import { SlotView } from "./slotview";
import type { Item } from "./conversation";
import type { RequestMessage } from "./stream";

/** What a conversation view receives: the session's own data. */
export interface ConversationData {
  session: string | null;
  items: Item[];
  requests: RequestMessage[];
  onAnswered: (id: string) => void;
  onFork: (at: string) => void;
  onRewind: (at: string, text: string) => void;
}

function ItemView({
  item,
  result,
  onFork,
  onRewind,
}: {
  item: Item;
  result?: Item;
  onFork?: (at: string) => void;
  onRewind?: (at: string, text: string) => void;
}) {
  const [rewinding, setRewinding] = useState(false);
  const [replacement, setReplacement] = useState(item.kind === "message" ? item.text : "");
  if (item.kind === "message") {
    const user = item.role === "user";
    const at = item.messageId;
    return (
      <div
        data-kind="message"
        data-role={item.role}
        className={user ? "u-message-user" : "u-message-assistant"}
        style={{ whiteSpace: "pre-wrap" }}
      >
        {item.text}
        {item.attachments?.map((reference) => (
          <button
            type="button"
            key={reference.id}
            data-action="download-attachment"
            data-attachment-id={reference.id}
            className="u-btn-secondary"
            onClick={() => void downloadAttachment(reference).then((blob) => {
              const link = document.createElement("a");
              const href = URL.createObjectURL(blob);
              link.href = href;
              link.download = reference.id;
              link.click();
              URL.revokeObjectURL(href);
            })}
          >
            Download attachment ({reference.mediaType ?? "file"}, {reference.bytes ?? 0} bytes)
          </button>
        ))}
        {user && at && (
          <div className="u-message-actions" data-actions="message">
            <button
              type="button"
              data-action="fork"
              data-at={at}
              className="u-btn-secondary"
              onClick={() => onFork?.(at)}
            >
              Branch here
            </button>
            {!rewinding ? (
              <button
                type="button"
                data-action="rewind"
                data-at={at}
                className="u-btn-secondary"
                onClick={() => {
                  setReplacement(item.text);
                  setRewinding(true);
                }}
              >
                Start again here
              </button>
            ) : (
              <>
                <input
                  data-action="rewind-input"
                  aria-label="Replacement message"
                  value={replacement}
                  onChange={(event) => setReplacement(event.target.value)}
                  className="u-composer-input"
                />
                <button
                  type="button"
                  data-action="rewind-confirm"
                  className="u-btn-primary"
                  disabled={!replacement.trim()}
                  onClick={() => {
                    setRewinding(false);
                    onRewind?.(at, replacement);
                  }}
                >
                  Rewind
                </button>
                <button type="button" className="u-btn-secondary" onClick={() => setRewinding(false)}>
                  Keep
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  }
  if (item.kind === "tool-call") {
    return (
      <div data-kind="tool-call" data-tool-id={item.id} className="u-tool-call">
        <details>
          <summary>{item.name}</summary>
          <pre>{JSON.stringify(item.arguments, null, 2)}</pre>
        </details>
        <SlotView
          slot="tool.call.toolview"
          data={{ id: item.id, name: item.name, arguments: item.arguments, result }}
        />
      </div>
    );
  }
  if (item.kind === "result") {
    return (
      <pre data-kind="result" data-status={item.status} data-tool-id={item.id} className="u-code-block">
        {typeof item.content === "string" ? item.content : JSON.stringify(item.content)}
      </pre>
    );
  }
  // A todo snapshot is not a bubble: the list lives in the dock above the composer.
  if (item.kind === "todo") return null;
  return (
    <div data-kind="done" style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-small)" }}>
      {item.state}
    </div>
  );
}

export function RequestCard({
  session,
  request,
  onAnswered,
}: {
  session: string;
  request: RequestMessage;
  onAnswered: () => void;
}) {
  const payload = (request.request ?? {}) as { consequence?: string; operation?: string; question?: string };
  const isApproval = request.kind === "approval";
  return (
    <div data-kind="request" data-request-kind={request.kind} className="u-approval-card">
      <div style={{ fontWeight: 500 }}>{isApproval ? "Approval requested" : "Question"}</div>
      <div style={{ margin: "var(--space-sm) 0" }}>{payload.consequence ?? payload.question ?? ""}</div>
      {isApproval ? (
        <div style={{ display: "flex", gap: "var(--space-sm)" }}>
          <button className="u-approval-accept" onClick={() => void answer(session, request.id, "allow-once").then(onAnswered)}>Allow once</button>
          <button className="u-btn-secondary" onClick={() => void answer(session, request.id, "allow-always").then(onAnswered)}>Always</button>
          <button className="u-approval-refuse" onClick={() => void answer(session, request.id, "refuse").then(onAnswered)}>Refuse</button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: "var(--space-sm)" }}>
          <button className="u-btn-secondary" onClick={() => void answer(session, request.id, "skipped").then(onAnswered)}>Skip</button>
          <button className="u-btn-secondary" onClick={() => void answer(session, request.id, "cannot-answer").then(onAnswered)}>
            Cannot answer
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * The todo list, as the newest snapshot carries it (protocol.md §Updates). It lives in the
 * dock above the composer, not in the transcript: the list is the model's bookkeeping, one
 * snapshot replaced whole by the next. An item names a status or names none — the interface
 * shows what was written and adds no status of its own.
 */
export function TodoDock({ items }: { items: Record<string, unknown>[] }) {
  if (items.length === 0) return null;
  return (
    <section data-slot="conversation.dock.todo" data-kind="todo" className="u-todo">
      <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {items.map((item, i) => {
          const status = typeof item.status === "string" ? item.status : undefined;
          const text = String(item.content ?? item.title ?? item.text ?? item.id ?? "");
          return (
            <li key={i} data-todo-status={status ?? "none"}>
              {status !== undefined && <span className="u-todo-status">{status}</span>}
              {text}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The conversation view's own render: items, then the pending requests. */
export function ConversationView({ data }: { data: ConversationData }) {
  return (
    <>
      {data.items.map((item, i) => (
        <Fragment key={`${item.kind}-${item.seq}-${i}`}>
          <ItemView
            item={item}
            result={
              item.kind === "tool-call"
                ? data.items.find((x) => x.kind === "result" && x.id === item.id)
                : undefined
            }
            onFork={data.onFork}
            onRewind={data.onRewind}
          />
          {item.kind === "message" && <SlotView slot="conversation.message" data={item} />}
          {item.kind === "tool-call" && <SlotView slot="conversation.toolcall" data={item} />}
        </Fragment>
      ))}
    </>
  );
}

/**
 * The requests the harness is waiting on. A pending request is a blocking round trip, so it
 * is anchored to the conversation's edge rather than left at the position it arrived in:
 * scrolling away must not hide the question (webui.md §Acting on a message).
 */
export function PendingRequests({ data }: { data: ConversationData }) {
  if (data.requests.length === 0) return null;
  return (
    <div className="u-pending" data-slot="conversation.request">
      {data.requests.map((r) => (
        <Fragment key={r.id}>
          <RequestCard session={data.session ?? ""} request={r} onAnswered={() => data.onAnswered(r.id)} />
          <SlotView slot="conversation.request" data={r} />
        </Fragment>
      ))}
    </div>
  );
}

/** The trajectory ledger's view: a page skeleton until the ledger is projected. */
export function TrajectoryView() {
  return (
    <div data-view="trajectory" style={{ padding: "var(--space-lg)", color: "var(--color-text-muted)" }}>
      No trajectory ledger is projected yet.
    </div>
  );
}

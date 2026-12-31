// The conversation view: the `conversation` contribution of `conversation.view`
// (eutopia-ui-server/docs/reference/slots.md §The window around the conversation).
//
// It draws what the stream carried — messages, tool calls with their paired results, the
// terminating `done`, and the requests the harness sent (approval, question). A message's
// actions are the protocol's own two operations: `session/fork` and `session/rewind`
// (docs/reference/webui.md §Acting on a message).

import { Fragment, useCallback, useEffect, useState } from "react";
import { IconButton } from "./IconButton";
import { IconCheck, IconGitBranch, IconRotate, IconX } from "@tabler/icons-react";
import { answer, downloadAttachment, trajectory } from "./api";
import { countsByKind, hiddenFromProjection, type TrajectoryPage } from "./trajectory";
import { SlotView } from "./slotview";
import type { Item } from "./conversation";
import type { RequestMessage } from "./stream";
import { t, useLanguage } from "./i18n.ts";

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
  useLanguage();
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
            {t("message.downloadAttachment")} ({reference.mediaType ?? "file"}, {reference.bytes ?? 0} bytes)
          </button>
        ))}
        {user && at && (
          <div className="u-message-actions" data-actions="message">
            <IconButton
              data-action="fork"
              data-at={at}
              label={t("message.branchHere")}
              icon={<IconGitBranch />}
              onClick={() => onFork?.(at)}
            />
            {!rewinding ? (
              <IconButton
                data-action="rewind"
                data-at={at}
                label={t("message.startAgainHere")}
                icon={<IconRotate />}
                onClick={() => {
                  setReplacement(item.text);
                  setRewinding(true);
                }}
              />
            ) : (
              <>
                <input
                  data-action="rewind-input"
                  aria-label={t("message.replacement")}
                  value={replacement}
                  onChange={(event) => setReplacement(event.target.value)}
                  className="u-composer-input"
                />
                <IconButton
                  data-action="rewind-confirm"
                  label={t("message.rewind")}
                  primary
                  disabled={!replacement.trim()}
                  icon={<IconCheck />}
                  onClick={() => {
                    setRewinding(false);
                    onRewind?.(at, replacement);
                  }}
                />
                <IconButton label={t("message.keep")} icon={<IconX />} onClick={() => setRewinding(false)} />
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
      <div style={{ fontWeight: 500 }}>{isApproval ? t("message.approvalRequested") : t("message.question")}</div>
      <div style={{ margin: "var(--space-sm) 0" }}>{payload.consequence ?? payload.question ?? ""}</div>
      {isApproval ? (
        <div style={{ display: "flex", gap: "var(--space-sm)" }}>
          <button className="u-approval-accept" onClick={() => void answer(session, request.id, "allow-once").then(onAnswered)}>{t("message.allowOnce")}</button>
          <button className="u-btn-secondary" onClick={() => void answer(session, request.id, "allow-always").then(onAnswered)}>{t("message.always")}</button>
          <button className="u-approval-refuse" onClick={() => void answer(session, request.id, "refuse").then(onAnswered)}>{t("message.refuse")}</button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: "var(--space-sm)" }}>
          <button className="u-btn-secondary" onClick={() => void answer(session, request.id, "skipped").then(onAnswered)}>{t("message.skip")}</button>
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
/**
 * What the conversation pane receives: the conversation's own data, plus the page it is on.
 *
 * slots.md §conversation.view is the session's view ring — the conversation is one of its
 * views, so this is a view like any other rather than a branch in the shell. The older-page
 * control lives here because this is the pane that reaches the edge; `onLoadOlder` decides
 * whether there is anything left to ask for.
 */
export interface ConversationPaneData extends ConversationData {
  hasMore: boolean;
  onLoadOlder: () => void;
  error: string | null;
}

/** The conversation as one of the session's views. */
export function ConversationPane({ data }: { data: ConversationPaneData }) {
  useLanguage();
  return (
    <div
      data-kind="conversation"
      style={{ flex: 1, overflow: "auto", padding: "var(--space-lg)", maxWidth: "var(--content-max-width)" }}
      onScroll={(e) => {
        // At the top: ask for the older page, if one exists. The handler decides whether
        // there is any (App's loadOlder refuses when the page is already the oldest).
        if (e.currentTarget.scrollTop === 0) data.onLoadOlder();
      }}
    >
      {data.hasMore && (
        <button data-action="load-older" className="u-btn-secondary" onClick={() => data.onLoadOlder()}>
          {t("conversation.loadEarlier")}
        </button>
      )}
      {data.error && (
        <div role="alert" style={{ color: "var(--color-error)" }}>
          {data.error}
        </div>
      )}
      <ConversationView data={data} />
    </div>
  );
}

export function ConversationView({ data }: { data: ConversationData }) {
  useLanguage();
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
  useLanguage();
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

/**
 * The trajectory ledger's view: the record's own entries, as `session-trajectory` answers them
 * (protocol.md §Trajectory). It is the ledger behind the conversation — every entry the
 * session wrote, including the kinds the projection passes over (`usage`, `todo`, `compact`,
 * `plugin:…`) — so a surface that wants to see what was compacted or audit what the session
 * did reads this, not the projection.
 *
 * It shows; it does not edit. A deployment that answers no page shows an empty ledger, not an
 * invented one.
 */
export function TrajectoryView({ session }: { session: string | null }) {
  const [page, setPage] = useState<TrajectoryPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!session) {
      setPage(null);
      return;
    }
    setLoading(true);
    try {
      const answer = await trajectory(session);
      setPage(answer);
      setError(null);
    } catch (e: unknown) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const entries = page?.items ?? [];
  const counts = countsByKind(entries);

  return (
    <div data-view="trajectory" style={{ flex: 1, overflow: "auto", padding: "var(--space-lg)" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "var(--space-sm)", marginBottom: "var(--space-sm)" }}>
        <h2 style={{ fontSize: "var(--font-size-h3)", fontWeight: 600, margin: 0 }}>{t("page.trajectoryTitle")}</h2>
        {entries.length > 0 && (
          <span data-slot="trajectory.counts" style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-small)" }}>
            {Object.entries(counts).map(([k, n]) => `${k} ×${n}`).join(" · ")}
          </span>
        )}
        <button type="button" className="u-btn-secondary" data-action="trajectory-refresh" onClick={() => void load()}>
          {t("page.refresh")}
        </button>
      </div>
      {error && <div role="alert" style={{ color: "var(--color-error)" }}>{error}</div>}
      {!error && !loading && entries.length === 0 && (
        <div style={{ color: "var(--color-text-muted)" }}>{t("conversation.recordEmpty")}</div>
      )}
      {entries.length > 0 && (
        <ol data-slot="trajectory.entries" style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "var(--space-xs)" }}>
          {entries.map((e) => (
            <li
              key={e.id}
              data-entry-id={e.id}
              data-entry-kind={e.kind}
              data-entry-producer={e.producer}
              style={{
                display: "grid",
                gridTemplateColumns: "11rem 8rem 7rem 1fr",
                gap: "var(--space-sm)",
                padding: "var(--space-xs) var(--space-sm)",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-sm)",
                fontSize: "var(--font-size-small)",
                opacity: hiddenFromProjection(e.kind) ? 0.75 : 1,
              }}
            >
              <span style={{ color: "var(--color-text-muted)" }}>{new Date(e.time * 1000).toISOString().slice(11, 19)}</span>
              <span data-field="kind" style={{ fontFamily: "var(--font-family-mono)" }}>{e.kind}</span>
              <span data-field="producer" style={{ color: "var(--color-text-muted)" }}>{e.producer}</span>
              <span data-field="content" style={{ overflowWrap: "anywhere" }}>
                {e.content === undefined
                  ? ""
                  : typeof e.content === "string"
                    ? e.content
                    : JSON.stringify(e.content)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// The interface's shell: a sidebar of sessions, the conversation stream, the composer, and
// the requests the harness sent (approval, question). It displays what the server pushed and
// sends back what the user chose — nothing more (docs/reference/webui.md).

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  attach,
  answer,
  cancel,
  downloadAttachment,
  fork,
  history,
  listSessions,
  models,
  newSession,
  prompt,
  rewind,
  selectModel,
  uploadAttachment,
  type AttachmentReference,
  type ModelEntry,
  type Page,
  type SessionSummary,
} from "./api";
import { subscribe, type RequestMessage, type StreamEvent } from "./stream";
import { fold, type Item } from "./conversation";
import { firstPage, olderPage, wantsMore, type Paged } from "./paging";
import { declareSurface } from "./slots";
import { SlotView, KeyedSlotView } from "./slotview";
import { declareSurfaceContributions } from "./contributions";

// The places this surface announces; a contribution fills one.
declareSurface();
// The interface's own pages are contributions like any other (slots.md §A contribution
// fills one slot): the settings page is the `settings` key of `main`.
declareSurfaceContributions();

// One rendered item of the conversation. RESULT is the result item paired with this call, so a
// `tool.call.toolview` contribution receives `(id name arguments result)`, which is the whole
// of what slots.md says it is given. ON_FORK and ON_REWIND are what a user message offers:
// protocol.md §Session says `at` is the entry id of the user input being acted on, and a
// message's own `messageId` is that entry's id.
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
          <div style={{ display: "flex", gap: "var(--space-sm)", marginTop: "var(--space-sm)" }}>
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
    // slots.md: a tool call with its result is the `tool.call.toolview` contribution's data
    // `(id name arguments result)`. The shell shows the call and the place its view fills;
    // the result arrives as its own item and is paired here by id.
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
  return (
    <div data-kind="done" style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-small)" }}>
      {item.state}
    </div>
  );
}

// The identifier a fork or a rewind answered. protocol.md §Session: both answer
// `{ session: <new id> }`; a bare string is the same value.
function idOf(reply: unknown): string {
  if (typeof reply === "string") return reply;
  if (reply && typeof reply === "object") {
    const r = reply as { session?: unknown; id?: unknown };
    const v = r.session ?? r.id;
    if (typeof v === "string") return v;
  }
  return "";
}

// A session's own title when it has one; otherwise the identifier is still what a
// person needs to tell one blank session from another. An empty row is not a row.
function sessionLabel(title: unknown, id: string): string {
  const t = typeof title === "string" ? title.trim() : "";
  if (t) return t;
  const tail = id.includes("_") ? id.slice(id.indexOf("_") + 1) : id;
  return tail.slice(0, 8) || id;
}

function RequestCard({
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
    <div
      data-kind="request"
      data-request-kind={request.kind}
      className="u-approval-card"
    >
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

export function App() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [requests, setRequests] = useState<RequestMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<AttachmentReference[]>([]);
  const [uploadProgress, setUploadProgress] = useState<{ name: string; uploaded: number; total: number } | null>(null);
  const uploadController = useRef<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modelList, setModelList] = useState<ModelEntry[]>([]);
  const [model, setModel] = useState<string>("");
  const [paged, setPaged] = useState<Paged>({ conversation: [], cursor: null, hasMore: false });
  const [view, setView] = useState<"conversation" | "settings">("conversation");

  useEffect(() => {
    listSessions()
      .then((s) => setSessions(s))
      .catch((e: unknown) => setError(String(e)));
    models()
      .then((ms) => setModelList(Array.isArray(ms) ? ms : []))
      .catch(() => setModelList([]));
  }, []);

  const subscription = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    subscription.current?.();
    subscription.current = null;
  }, []);

  const select = useCallback(async (id: string) => {
    subscription.current?.();
    setActive(null);
    setError(null);
    setRequests([]);
    setPaged({ conversation: [], cursor: null, hasMore: false });
    // The host attaches before replying. Keep the same listener across the
    // snapshot boundary; requests and settlements have no history seq.
    let pending: StreamEvent[] | null = [];
    let boundary = 0;
    let reattaching = false;
    const apply = (ev: StreamEvent) => {
      if (ev.type === "ready") {
        return;
      } else if (ev.type === "update") {
        if (ev.update.seq <= boundary) return;
        if (ev.update.kind === "done") setRequests([]);
        setPaged((p) => ({ ...p, conversation: fold(p.conversation, [ev.update]).conversation }));
      } else if (ev.type === "settled") {
        setRequests(r => r.filter(x => x.id !== ev.id));
      } else {
        setRequests((r) => [...r, ev.request]);
      }
    };
    const off = subscribe(id, ev => {
      if (ev.type === "ready" && pending === null && !reattaching) {
        reattaching = true;
        pending = [];
        void attach(id)
          .then((page: Page) => {
            if (subscription.current !== off) return;
            boundary = Number(page.seq ?? 0);
            setPaged(firstPage(page));
            pending?.forEach(apply);
            pending = null;
          })
          .catch((e: unknown) => {
            if (subscription.current === off) setError(String(e));
            pending = null;
          })
          .finally(() => { reattaching = false; });
      } else if (pending) pending.push(ev);
      else apply(ev);
    });
    subscription.current = off;
    try {
      const page: Page = await attach(id);
      if (subscription.current !== off) return;
      boundary = Number(page.seq ?? 0);
      setPaged(firstPage(page));
      pending.forEach(apply);
      pending = null;
      setActive(id);
    } catch (e: unknown) {
      if (subscription.current !== off) return;
      off();
      subscription.current = null;
      setError(String(e));
    }
  }, []);

  // Ask for the older page when the reader reaches the edge of what is shown. An empty page
  // ends it (docs/reference/webui.md §A long conversation is paged).
  const loadOlder = useCallback(async () => {
    if (!active || !wantsMore(paged)) return;
    const owner = subscription.current;
    try {
      const page: Page = await history(active, paged.cursor);
      if (subscription.current !== owner) return;
      setPaged((p) => olderPage(p, page));
    } catch (e: unknown) {
      if (subscription.current !== owner) return;
      setError(String(e));
    }
  }, [active, paged]);

  const startNew = useCallback(async () => {
    try {
      const opened = await newSession();
      if (opened.session) {
        await select(opened.session);
        listSessions().then(setSessions).catch(() => {});
      }
    } catch (e: unknown) {
      setError(String(e));
    }
  }, [select]);

  // A fork branches at a completed turn: protocol.md §Session says the new record keeps every
  // entry before `at`, and the branch is a new session the interface opens as a new tab. This
  // shell keeps one tab, so it selects the branch once it exists.
  const doFork = useCallback(
    async (at: string) => {
      if (!active) return;
      try {
        const reply = await fork(active, at);
        const next = idOf(reply);
        if (next) {
          await select(next);
          listSessions().then(setSessions).catch(() => {});
        }
      } catch (e: unknown) {
        setError(String(e));
      }
    },
    [active, select],
  );

  // A rewind keeps the tab and the visible position; only the identifier behind the tab
  // changes. It appends the new user input, so the text is the one the user typed.
  const doRewind = useCallback(
    async (at: string, text: string) => {
      if (!active) return;
      try {
        const reply = await rewind(active, at, text);
        const next = idOf(reply);
        if (next) {
          await select(next);
          listSessions().then(setSessions).catch(() => {});
        }
      } catch (e: unknown) {
        setError(String(e));
      }
    },
    [active, select],
  );

  const send = useCallback(async () => {
    if (!active || (!draft.trim() && attachments.length === 0) || uploadProgress) return;
    const text = draft;
    const sentAttachments = attachments;
    setDraft("");
    try {
      await prompt(active, text, undefined, sentAttachments);
      setAttachments((current) => current.filter((item) => !sentAttachments.some((sent) => sent.id === item.id)));
    } catch (e: unknown) {
      setError(String(e));
    }
  }, [active, attachments, draft, uploadProgress]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [narrowViewport, setNarrowViewport] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  useEffect(() => {
    const viewport = window.matchMedia("(max-width: 767px)");
    const sync = () => {
      setNarrowViewport(viewport.matches);
      if (!viewport.matches) setSidebarOpen(false);
    };
    viewport.addEventListener("change", sync);
    return () => viewport.removeEventListener("change", sync);
  }, []);
  // The conversation's message stream is the primary surface. On a phone-width viewport
  // navigation is deliberately not competing for the permanent grid track.
  const layoutClass = narrowViewport ? "u-shell u-shell-compact" : "u-shell";

  return (
    <div
      className={layoutClass}
      data-viewport={narrowViewport ? "compact" : "regular"}
      data-navigation-open={sidebarOpen ? "true" : "false"}
    >
      {narrowViewport && (
        <header className="u-topbar">
          <button
            data-action="open-sidebar"
            className="u-btn-secondary"
            aria-label="Open navigation"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(true)}
          >
            Menu
          </button>
          <strong className="u-topbar-title">Eutopia</strong>
        </header>
      )}
      {/* the sidebar: the title and the new-session action on top, the session list
          under them, the settings entry at the foot - where a navigation rail keeps its
          chrome, the list in the middle */}
        {/* Sidebar: title and new session at the top, sessions in the middle, extensions
            and settings at the foot. On a narrow viewport it is an overlay above the
            conversation, with an opaque surface and hairline; no blur or shadow. */}
        <aside
          data-navigation="sidebar"
          data-open={sidebarOpen ? "true" : "false"}
          aria-hidden={!sidebarOpen && narrowViewport}
          className="u-sidebar"
        >
        <h1 style={{ fontSize: "var(--font-size-h3)", fontWeight: 600, margin: 0 }}>Eutopia</h1>
        <button
          data-action="new-session"
          className="u-btn-primary"
          onClick={() => void startNew()}
          style={{ margin: "var(--space-sm) 0" }}
        >
          New session
        </button>
        <ul className="u-session-list">
          {sessions.map((s) => (
            <li key={s.id} data-slot="sidebar.session">
              <button
                data-session={s.id}
                onClick={() => void select(s.id)}
                className={s.id === active ? "u-session-row u-session-row-active" : "u-session-row"}
              >
                {sessionLabel(s.title, s.id)}
              </button>
              {/* slots.md: one session summary is this slot's data, `(id state lastActivity title)` */}
              <SlotView slot="sidebar.session" data={s} />
            </li>
          ))}
        </ul>
        {/* the sidebar's extension point: the surface's own context is the data */}
        <SlotView
          slot="sidebar.panellist"
          data={{ sessions, active, view, select: (id: string) => void select(id), setView }}
        />
        <button
          data-action="settings"
          className={view === "settings" ? "u-nav-item u-nav-item-active" : "u-nav-item"}
          onClick={() => setView("settings")}
          style={{ marginTop: "var(--space-md)" }}
        >
          Settings
          </button>
          {sidebarOpen && (
            <button
              data-action="close-sidebar"
              className="u-nav-item"
              onClick={() => setSidebarOpen(false)}
            >
              Close
            </button>
          )}
        </aside>
        {narrowViewport && sidebarOpen && (
          <button
            data-action="close-sidebar"
            className="u-sidebar-scrim"
            aria-label="Close navigation"
            onClick={() => setSidebarOpen(false)}
          />
        )}
        <main className="u-workspace">
        {/* the `main` page: the settings page is a contribution (key `settings`); the
            conversation is the interface's own key and drawn below */}
        <KeyedSlotView slot="main" slotKey={view} data={{ view, sessions, active, requests, models: modelList }} />
        {view !== "settings" && (
          <>
        <div
          data-kind="conversation"
          style={{ flex: 1, overflow: "auto", padding: "var(--space-lg)", maxWidth: "var(--content-max-width)" }}
          onScroll={(e) => {
            // At the top: ask for the older page, if one exists.
            if (e.currentTarget.scrollTop === 0 && wantsMore(paged)) void loadOlder();
          }}
        >
          {paged.hasMore && (
            <button data-action="load-older" className="u-btn-secondary" onClick={() => void loadOlder()}>
              Load earlier
            </button>
          )}
          {error && <div role="alert" style={{ color: "var(--color-error)" }}>{error}</div>}
          {paged.conversation.map((item, i) => (
            <Fragment key={`${item.kind}-${item.seq}-${i}`}>
              <ItemView
                item={item}
                result={
                  item.kind === "tool-call"
                    ? paged.conversation.find((x) => x.kind === "result" && x.id === item.id)
                    : undefined
                }
                onFork={(at) => void doFork(at)}
                onRewind={(at, text) => void doRewind(at, text)}
              />
              {item.kind === "message" && <SlotView slot="conversation.message" data={item} />}
              {item.kind === "tool-call" && <SlotView slot="conversation.toolcall" data={item} />}
            </Fragment>
          ))}
          {requests.map((r) => (
            <Fragment key={r.id}>
              <RequestCard
                session={active ?? ""}
                request={r}
                onAnswered={() => setRequests((rs) => rs.filter((x) => x.id !== r.id))}
              />
              <SlotView slot="conversation.request" data={r} />
            </Fragment>
          ))}
        </div>
        {modelList.length > 0 && (
          <div
            data-slot="models.selector"
            style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)", padding: "0 var(--space-md)" }}
          >
            <label htmlFor="model-select" style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-small)" }}>
              Model
            </label>
            <select
              id="model-select"
              className="u-composer-input"
              value={model}
              onChange={(e) => {
                const id = e.target.value;
                setModel(id);
                const entry = modelList.find((m) => m.id === id);
                if (active && entry) void selectModel(active, entry.provider ?? "", id);
              }}
            >
              <option value="">deployment default</option>
              {modelList.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label ?? m.id}
                </option>
              ))}
            </select>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          style={{
            display: "flex",
            gap: "var(--space-sm)",
            borderTop: "1px solid var(--color-border)",
            padding: "var(--space-md)",
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Send a message"
            className="u-composer-input"
            style={{ flex: 1 }}
          />
          <label className="u-btn-secondary" data-action="choose-attachment">
            Attach file
            <input
              data-action="attachment-input"
              type="file"
              multiple
              disabled={uploadProgress !== null}
              style={{ display: "none" }}
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = "";
                if (!files.length) return;
                const controller = new AbortController();
                uploadController.current = controller;
                void (async () => {
                  try {
                    for (const file of files) {
                      if (file.size === 0) throw new Error(`${file.name}: empty files cannot be uploaded`);
                      setUploadProgress({ name: file.name, uploaded: 0, total: file.size });
                      const reference = await uploadAttachment(file, (uploaded, total) => {
                        setUploadProgress({ name: file.name, uploaded, total });
                      }, controller.signal);
                      setAttachments((current) => [...current, reference]);
                      setUploadProgress(null);
                    }
                  } catch (e: unknown) {
                    if (!(e instanceof DOMException && e.name === "AbortError")) setError(String(e));
                    setUploadProgress(null);
                  } finally {
                    if (uploadController.current === controller) uploadController.current = null;
                  }
                })();
              }}
            />
          </label>
          {uploadProgress && (
            <div data-action="attachment-progress" role="status">
              {uploadProgress.name}: {uploadProgress.uploaded}/{uploadProgress.total}
              <button type="button" className="u-btn-secondary" onClick={() => uploadController.current?.abort()}>
                Cancel upload
              </button>
            </div>
          )}
          {attachments.map((reference) => (
            <button
              type="button"
              className="u-btn-secondary"
              data-action="remove-attachment"
              data-attachment-id={reference.id}
              key={reference.id}
              onClick={() => setAttachments((current) => current.filter((item) => item.id !== reference.id))}
            >
              {reference.mediaType ?? "file"} · {reference.bytes ?? 0} bytes ×
            </button>
          ))}
          <button type="submit" className="u-btn-primary">Send</button>
          {active && (
            <button type="button" className="u-btn-secondary" onClick={() => void cancel(active).catch(e => setError(String(e)))}>
              Cancel
            </button>
          )}
        </form>
        {/* the input's extension point: the draft and the mode, as slots.md names them */}
        <SlotView slot="conversation.input" data={{ mode: "prompt", draft }} />
          </>
        )}
      </main>
    </div>
  );
}

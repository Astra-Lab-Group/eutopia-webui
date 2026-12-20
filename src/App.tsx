// The interface's shell: a sidebar of sessions, the conversation stream, the composer, and
// the requests the harness sent (approval, question). It displays what the server pushed and
// sends back what the user chose — nothing more (docs/reference/webui.md).

import { Fragment, useCallback, useEffect, useState } from "react";
import {
  attach,
  answer,
  cancel,
  history,
  listSessions,
  models,
  newSession,
  prompt,
  selectModel,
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

// One rendered item of the conversation.
function ItemView({ item }: { item: Item }) {
  if (item.kind === "message") {
    return (
      <div
        data-kind="message"
        data-role={item.role}
        className={item.role === "user" ? "u-message-user" : "u-message-assistant"}
        style={{ whiteSpace: "pre-wrap" }}
      >
        {item.text}
      </div>
    );
  }
  if (item.kind === "tool-call") {
    return (
      <pre data-kind="tool-call" className="u-tool-call">
        {item.name}({JSON.stringify(item.arguments)})
      </pre>
    );
  }
  if (item.kind === "result") {
    return (
      <pre data-kind="result" data-status={item.status} className="u-code-block">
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

  const select = useCallback(async (id: string) => {
    setActive(id);
    setRequests([]);
    setPaged({ conversation: [], cursor: null, hasMore: false });
    try {
      const page: Page = await attach(id);
      setPaged(firstPage(page));
    } catch (e: unknown) {
      setError(String(e));
    }
  }, []);

  // Ask for the older page when the reader reaches the edge of what is shown. An empty page
  // ends it (docs/reference/webui.md §A long conversation is paged).
  const loadOlder = useCallback(async () => {
    if (!active || !wantsMore(paged)) return;
    try {
      const page: Page = await history(active, paged.cursor);
      setPaged((p) => olderPage(p, page));
    } catch (e: unknown) {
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

  useEffect(() => {
    if (!active) return;
    const off = subscribe(active, (ev: StreamEvent) => {
      if (ev.type === "update") {
        setPaged((p) => ({ ...p, conversation: fold(p.conversation, [ev.update]).conversation }));
      } else {
        setRequests((r) => [...r, ev.request]);
      }
    });
    return off;
  }, [active]);

  const send = useCallback(async () => {
    if (!active || !draft.trim()) return;
    const text = draft;
    setDraft("");
    try {
      await prompt(active, text);
    } catch (e: unknown) {
      setError(String(e));
    }
  }, [active, draft]);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "16rem 1fr", height: "100vh", fontFamily: "var(--font-body)" }}>
      {/* the sidebar: the title and the new-session action on top, the session list
          under them, the settings entry at the foot - where a navigation rail keeps its
          chrome, the list in the middle */}
      <aside
        style={{
          borderRight: "1px solid var(--color-border)",
          padding: "var(--space-md)",
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
        }}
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
        <ul style={{ listStyle: "none", padding: 0, margin: "var(--space-md) 0 0", overflow: "auto", flex: 1 }}>
          {sessions.map((s) => (
            <li key={s.id}>
              <button
                data-session={s.id}
                onClick={() => void select(s.id)}
                className={s.id === active ? "u-session-row u-session-row-active" : "u-session-row"}
              >
                {s.title ?? s.id}
              </button>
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
      </aside>
      <main style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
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
          {error && <div style={{ color: "var(--color-error)" }}>{error}</div>}
          {paged.conversation.map((item, i) => (
            <Fragment key={`${item.kind}-${item.seq}-${i}`}>
              <ItemView item={item} />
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
          <button type="submit" className="u-btn-primary">Send</button>
          {active && (
            <button type="button" className="u-btn-secondary" onClick={() => void cancel(active)}>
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

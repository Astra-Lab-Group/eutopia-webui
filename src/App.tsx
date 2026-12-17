// The interface's shell: a sidebar of sessions, the conversation stream, the composer, and
// the requests the harness sent (approval, question). It displays what the server pushed and
// sends back what the user chose — nothing more (docs/reference/webui.md).

import { useCallback, useEffect, useState } from "react";
import {
  attach,
  answer,
  cancel,
  listSessions,
  models,
  prompt,
  selectModel,
  type ModelEntry,
  type Page,
  type SessionSummary,
} from "./api";
import { subscribe, type RequestMessage, type StreamEvent } from "./stream";
import { fold, fromPage, type Item } from "./conversation";
import { declareSurface } from "./slots";

// The places this surface announces; a contribution fills one.
declareSurface();

// One rendered item of the conversation.
function ItemView({ item }: { item: Item }) {
  if (item.kind === "message") {
    return (
      <div data-kind="message" data-role={item.role} style={{ whiteSpace: "pre-wrap", padding: "var(--space-sm) 0" }}>
        {item.text}
      </div>
    );
  }
  if (item.kind === "tool-call") {
    return (
      <pre
        data-kind="tool-call"
        style={{ background: "var(--color-code-background)", padding: "var(--space-sm)", margin: "var(--space-sm) 0" }}
      >
        {item.name}({JSON.stringify(item.arguments)})
      </pre>
    );
  }
  if (item.kind === "result") {
    return (
      <pre data-kind="result" data-status={item.status} style={{ padding: "var(--space-sm)", margin: "var(--space-sm) 0" }}>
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
      style={{ background: "var(--color-surface)", padding: "var(--space-md) var(--space-lg)", margin: "var(--space-md) 0" }}
    >
      <div style={{ fontWeight: 500 }}>{isApproval ? "Approval requested" : "Question"}</div>
      <div style={{ margin: "var(--space-sm) 0" }}>{payload.consequence ?? payload.question ?? ""}</div>
      {isApproval ? (
        <div style={{ display: "flex", gap: "var(--space-sm)" }}>
          <button onClick={() => void answer(session, request.id, "allow-once").then(onAnswered)}>Allow once</button>
          <button onClick={() => void answer(session, request.id, "allow-always").then(onAnswered)}>Always</button>
          <button onClick={() => void answer(session, request.id, "refuse").then(onAnswered)}>Refuse</button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: "var(--space-sm)" }}>
          <button onClick={() => void answer(session, request.id, "skipped").then(onAnswered)}>Skip</button>
          <button onClick={() => void answer(session, request.id, "cannot-answer").then(onAnswered)}>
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
  const [conversation, setConversation] = useState<Item[]>([]);
  const [requests, setRequests] = useState<RequestMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [modelList, setModelList] = useState<ModelEntry[]>([]);
  const [model, setModel] = useState<string>("");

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
    setConversation([]);
    setRequests([]);
    try {
      const page: Page = await attach(id);
      setConversation(fromPage(page.items));
    } catch (e: unknown) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    const off = subscribe(active, (ev: StreamEvent) => {
      if (ev.type === "update") {
        setConversation((c) => fold(c, [ev.update]).conversation);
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
      <aside style={{ borderRight: "1px solid var(--color-border)", padding: "var(--space-md)", overflow: "auto" }}>
        <h1 style={{ fontSize: "var(--font-size-h3)", fontWeight: 600, margin: 0 }}>Eutopia</h1>
        <ul style={{ listStyle: "none", padding: 0, margin: "var(--space-md) 0 0" }}>
          {sessions.map((s) => (
            <li key={s.id}>
              <button
                data-session={s.id}
                onClick={() => void select(s.id)}
                style={{
                  all: "unset",
                  display: "block",
                  width: "100%",
                  cursor: "pointer",
                  padding: "var(--space-sm)",
                  background: s.id === active ? "var(--color-surface)" : "transparent",
                }}
              >
                {s.title ?? s.id}
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <main style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
        <div style={{ flex: 1, overflow: "auto", padding: "var(--space-lg)", maxWidth: "var(--content-max-width)" }}>
          {error && <div style={{ color: "var(--color-error)" }}>{error}</div>}
          {conversation.map((item, i) => (
            <ItemView key={`${item.kind}-${item.seq}-${i}`} item={item} />
          ))}
          {requests.map((r) => (
            <RequestCard
              key={r.id}
              session={active ?? ""}
              request={r}
              onAnswered={() => setRequests((rs) => rs.filter((x) => x.id !== r.id))}
            />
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
            style={{ flex: 1, padding: "var(--space-sm)", fontFamily: "var(--font-body)", fontSize: "var(--font-size-body)" }}
          />
          <button type="submit">Send</button>
          {active && (
            <button type="button" onClick={() => void cancel(active)}>
              Cancel
            </button>
          )}
        </form>
      </main>
    </div>
  );
}

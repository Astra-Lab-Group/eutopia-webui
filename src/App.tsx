// The interface's shell: a top bar, a left rail, the centre and an optional right rail.
// It displays what the server pushed and sends back what the user chose — nothing more
// (docs/reference/webui.md). The window's edges are slots (slots.md §The window around
// the conversation): a feature contributes to the frame rather than being hard-coded in it.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  attach,
  approvalPreset,
  cancel,
  closeSession,
  fork,
  history,
  listSessions,
  models,
  newSession,
  peer,
  pressure,
  prompt,
  queueState,
  jobsState,
  rewind,
  selectModel,
  trajectory,
  uploadAttachment,
  usageTotals,
  type AttachmentReference,
  type ModelEntry,
  type Page,
  type PressureReading,
  type QueueState,
  type JobsState,
  type SessionSummary,
  type UsageTotals,
} from "./api";
import { subscribe, type RequestMessage, type StreamEvent } from "./stream";
import { fold, latestTodo } from "./conversation";
import { firstPage, olderPage, wantsMore, type Paged } from "./paging";
import { declareSurface, contributionsOf, type Contribution } from "./slots";
import { SlotView, KeyedSlotView } from "./slotview";
import { declareSurfaceContributions } from "./contributions";
import { PendingRequests, TodoDock } from "./ConversationView";
import { IconButton } from "./IconButton";
import { ReasoningEffortSelect } from "./reasoning";
import {
  IconArchive,
  IconBook,
  IconClock,
  IconComponents,
  IconHandStop,
  IconLayoutSidebarRight,
  IconMenu2,
  IconNavigation,
  IconPaperclip,
  IconPlug,
  IconPlayerStop,
  IconPlus,
  IconSend,
  IconSettings,
  IconX,
} from "@tabler/icons-react";
import { activeView, rememberView, showsViewBar, type ViewMemory } from "./views";
import { dotState, peerVersionFacts, sessionState, versionFacts } from "./surface";
import { groupByProject, affiliationOf, type Project } from "./projects";
import { availableModes, modeFor, type InputMode } from "./modes.ts";
import { projectCreate, projectList, projectMove } from "./api";
import { t, useLanguage } from "./i18n.ts";
import {
  rememberedPage,
  rememberedSession,
  rememberedViews,
  rememberPage,
  rememberSession,
  rememberViewFor,
} from "./remember.ts";

// What each input mode is called where a reader reads it: the tooltip and what assistive
// technology announces. The glyphs are deliberately distinct from Cancel's stop — interrupt
// stops the turn, steer guides it, queue waits for it to end — because two controls that
// look alike are one control.
const MODE_LABELS: Record<InputMode, { key: string; icon: ReactNode }> = {
  interrupt: { key: "composer.mode.interrupt", icon: <IconHandStop size={16} /> },
  steer: { key: "composer.mode.steer", icon: <IconNavigation size={16} /> },
  queue: { key: "composer.mode.queue", icon: <IconClock size={16} /> },
};

// The places this surface announces; a contribution fills one.
declareSurface();
// The interface's own pages are contributions like any other (slots.md §A contribution
// fills one slot): the settings page is the `settings` key of `main`.
declareSurfaceContributions();

// The management entries the left rail's top group shows. A page may be declared before the
// harness capability it manages exists; a page with nothing behind it says so.
// Each entry carries the glyph the collapsed rail shows (webui.md §The left rail: a collapsed
// rail keeps a narrow icon column rather than disappearing), so the word and the glyph are the
// same entry — not a second list the rail keeps in step with this one.
const MANAGEMENT = [
  { key: "components", titleKey: "page.components", icon: <IconComponents size={16} /> },
  { key: "mcp", titleKey: "page.mcp", icon: <IconPlug size={16} /> },
  { key: "skills", titleKey: "page.skills", icon: <IconBook size={16} /> },
  { key: "schedules", titleKey: "page.schedules", icon: <IconClock size={16} /> },
];

// A session's own title when it has one; otherwise the identifier is still what a
// person needs to tell one blank session from another. An empty row is not a row.
function sessionLabel(title: unknown, id: string): string {
  const t = typeof title === "string" ? title.trim() : "";
  if (t) return t;
  const tail = id.includes("_") ? id.slice(id.indexOf("_") + 1) : id;
  return tail.slice(0, 8) || id;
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

// A page that has nothing behind it says so, rather than inventing state (PLAN 0.6.0: a
// page skeleton never shows a number or a state the protocol did not give).
function ManagementPage({ page }: { page: string }) {
  const titleKey = MANAGEMENT.find((m) => m.key === page)?.titleKey;
  const title = titleKey ? t(titleKey) : page;
  return (
    <div data-page={page} style={{ padding: "var(--space-lg)", color: "var(--color-text-muted)" }}>
      <h2 style={{ fontSize: "var(--font-size-h3)", fontWeight: 600, margin: 0, color: "var(--color-text)" }}>{title}</h2>
      <p>{t("page.notWired")}</p>
    </div>
  );
}

export function App() {
  // A change of language is a change of every sentence on screen: subscribe so the
  // shell re-renders when the reader picks one in settings.
  useLanguage();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  // The latest session list, readable from a callback that must not be re-created when the
  // list changes (select is a dependency of four effects; re-creating it would re-run them).
  const sessionsRef = useRef<SessionSummary[]>([]);
  sessionsRef.current = sessions;
  // The projects the deployment holds (protocol.md §Projects). A session belongs to one by a
  // relation; the roster is what the list is grouped by.
  const [projects, setProjects] = useState<Project[]>([]);
  // Which session's affiliation menu is open, if any (protocol.md §Projects: moving is the
  // caller's act, so a reader names the session and the project it should belong to).
  const [moveMenuFor, setMoveMenuFor] = useState<string | null>(null);
  // A project name being typed: a project must exist before a session can belong to it.
  const [newProject, setNewProject] = useState<string>("");
  const [active, setActive] = useState<string | null>(null);
  const [requests, setRequests] = useState<RequestMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<AttachmentReference[]>([]);
  const [uploadProgress, setUploadProgress] = useState<{ name: string; uploaded: number; total: number } | null>(null);
  const uploadController = useRef<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modelList, setModelList] = useState<ModelEntry[]>([]);
  const [model, setModel] = useState<string>("");
  // The reasoning effort in force, one of the levels the selected model lists. A model that
  // names no levels offers no choice, and the selection stays empty — an empty effort means
  // the deployment's own default, not a level the interface guessed (protocol.md §Models:
  // the model's description names its efforts; the deployment decides what omission means).
  const [reasoning, setReasoning] = useState<string>("");
  const [paged, setPaged] = useState<Paged>({ conversation: [], cursor: null, hasMore: false });
  // Which page the centre shows: the conversation (`conversation`) or a management page.
  // The page the reader was on is the reader's view, so it survives a reload; a page whose
  // key no longer names anything falls back to the conversation.
  const [page, setPageState] = useState<string>(() => rememberedPage() ?? "conversation");
  const setPage = useCallback((next: string) => {
    setPageState(next);
    rememberPage(next);
  }, []);
  // The session the displayed items were loaded for; a mismatch shows no transcript.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const views = useRef<ViewMemory>(new Map(Object.entries(rememberedViews())));
  const [sessionView, setSessionView] = useState<Record<string, string>>(() => rememberedViews());

  // Whether the harness's session list has answered once: the restore after a reload waits
  // for that answer rather than for a non-empty list (an empty deployment still answered).
  const [listLoaded, setListLoaded] = useState(false);
  useEffect(() => {
    listSessions()
      .then((s) => { setSessions(s); setListLoaded(true); })
      .catch((e: unknown) => { setError(String(e)); setListLoaded(true); });
    projectList()
      .then((r) => setProjects(r?.items ?? []))
      .catch(() => setProjects([]));
    models()
      .then((ms) => setModelList(Array.isArray(ms) ? ms : []))
      .catch(() => setModelList([]));
  }, []);

  const subscription = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    subscription.current?.();
    subscription.current = null;
  }, []);

  // Which session the stream says has a turn in flight. An update that is not `done` begins
  // one and `done` ends it, so this is the stream's own report rather than a guess; the
  // session list is the other report and is refreshed at the two moments it can change (a
  // session chosen, a turn that reported `done`), so the two never disagree for long
  // (input-modes.md §Whether a turn is running decides what is available; webui.md §The
  // interface infers no state beyond the stream).
  const [runningTurn, setRunningTurn] = useState<string | null>(null);
  // How many turns have reported `done` on this connection. `session-prompt` answers when
  // the turn it started is over, so a turn set after that reply can be one the stream has
  // already ended — the counter is what tells the two apart rather than the order they
  // happened to arrive in.
  const turnsDone = useRef(0);

  const select = useCallback(async (id: string, options?: { keepPage?: boolean }) => {
    subscription.current?.();
    setRunningTurn(null);
    listSessions().then(setSessions).catch(() => {});
    setActive(null);
    setLoadedFor(null);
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
        if (ev.update.kind === "done") {
          setRequests([]);
          // The turn is over: the session list is refreshed so the state dot and the input
          // modes both stop claiming a turn nobody is running any more.
          turnsDone.current += 1;
          setRunningTurn(null);
          listSessions().then(setSessions).catch(() => {});
        } else {
          // The same value again is a no-op for React, so a stream of deltas costs nothing
          // beyond the re-render the deltas already cause.
          setRunningTurn((current) => (current === id ? current : id));
        }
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
    // protocol.md §Session list: the session's own model choice is in its summary. Reading it
    // back is what makes the composer show the model and effort in force for THIS session
    // rather than whatever the last session left behind; a session with no choice leaves the
    // deployment's default, which is what empty state already means.
    const chosen = sessionsRef.current.find((s) => s.id === id)?.model;
    setModel(chosen?.model ?? "");
    setReasoning(chosen?.reasoning ?? "");
    try {
      const page: Page = await attach(id);
      if (subscription.current !== off) return;
      boundary = Number(page.seq ?? 0);
      setPaged(firstPage(page));
      pending.forEach(apply);
      pending = null;
      setActive(id);
      setLoadedFor(id);
      rememberSession(id);
      // Choosing a session leaves a management page: the conversation comes forward. A
      // restore after reload keeps the page the reader was on — they did not choose again.
      if (!options?.keepPage) setPage("conversation");
    } catch (e: unknown) {
      if (subscription.current !== off) return;
      off();
      subscription.current = null;
      setError(String(e));
    }
  }, []);

  // A reload is a new connection: the cookie resumes the account (webui.md §A reload is not
  // a logout), and the session the reader had open is reopened once the harness's list has
  // answered. The remembered id is checked against that list first: a session the harness no
  // longer lists is not reopened, and the surface goes back to the empty state rather than
  // guessing at one that is gone. The page the reader was on is kept as it was — reopening a
  // session only pulls the conversation forward when the reader picked one from the list.
  const restoreDone = useRef(false);
  useEffect(() => {
    if (restoreDone.current || !listLoaded) return;
    restoreDone.current = true;
    const remembered = rememberedSession();
    if (remembered && sessions.some((s) => s.id === remembered)) {
      void select(remembered, { keepPage: true });
    } else if (remembered) {
      // The session is gone from the harness: the remembered id is no longer a thing to
      // reopen, so the empty state is the honest answer.
      rememberSession(null);
    }
  }, [listLoaded, sessions, select]);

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

  // A session opened in a project belongs to it from the start (protocol.md §Projects:
  // `session-new` may carry a project). Opening it and moving it are two calls because the
  // affiliation is not in the record the session is opened with.
  const startNewIn = useCallback(async (project: string | null) => {
    try {
      const opened = await newSession();
      if (opened.session) {
        if (project) await projectMove(opened.session, project);
        await select(opened.session);
        listSessions().then(setSessions).catch(() => {});
      }
    } catch (e: unknown) {
      setError(String(e));
    }
  }, [select]);

  const moveTo = useCallback(async (session: string, project: string | null) => {
    try {
      await projectMove(session, project);
      setMoveMenuFor(null);
      listSessions().then(setSessions).catch(() => {});
    } catch (e: unknown) {
      setError(String(e));
    }
  }, []);

  const addProject = useCallback(async () => {
    const name = newProject.trim();
    if (!name) return;
    try {
      const made = await projectCreate(name);
      if (made) {
        setNewProject("");
        const r = await projectList();
        setProjects(r?.items ?? []);
      }
    } catch (e: unknown) {
      setError(String(e));
    }
  }, [newProject]);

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

  // input-modes.md §Whether a turn is running decides what is available: a surface offers
  // `steer`, `interrupt` and `queue` only while a turn runs, and when no turn runs it offers
  // a plain send. A surface that offers a mode the state does not support is offering a
  // message the loop will refuse, so the group below is drawn from this session's own state
  // rather than being a fixed part of the shell.
  const [inputMode, setInputMode] = useState<InputMode>("interrupt");
  const turnRunning =
    runningTurn === active ||
    sessionState(sessions.find((s) => s.id === active)?.state) === "running";
  const offeredModes = availableModes(turnRunning);

  const send = useCallback(async () => {
    if (!active || (!draft.trim() && attachments.length === 0) || uploadProgress) return;
    const text = draft;
    const sentAttachments = attachments;
    // input-modes.md §Whether a turn is running decides what is available: the mode travels
    // only while a turn runs. With no turn running the mode is absent, and a prompt with no
    // mode is the ordinary send rather than a claim about a turn nobody reported.
    const mode = modeFor(turnRunning, inputMode);
    const before = turnsDone.current;
    setDraft("");
    try {
      await prompt(active, text, mode, sentAttachments);
      setAttachments((current) => current.filter((item) => !sentAttachments.some((sent) => sent.id === item.id)));
      // The prompt's reply is not the turn's end: the harness accepted it and a turn is now
      // running. The list is re-read so the row's state dot says so, and the surface marks
      // this session as running itself until the stream reports `done` — the stream is the
      // other report, and the two never disagree (protocol.md §Session list; §Updates).
      listSessions().then(setSessions).catch(() => {});
      // A turn that already reported `done` before this reply was answered is not running:
      // the reply arrives after the turn it started, so the counter is what says so.
      if (turnsDone.current === before) setRunningTurn(active);
    } catch (e: unknown) {
      setError(String(e));
    }
  }, [active, attachments, draft, uploadProgress, turnRunning, inputMode]);

  const closeTab = useCallback(async () => {
    if (!active) return;
    try {
      await closeSession(active);
      subscription.current?.();
      subscription.current = null;
      setActive(null);
      setLoadedFor(null);
      rememberSession(null);
      setPaged({ conversation: [], cursor: null, hasMore: false });
      setRequests([]);
      listSessions().then(setSessions).catch(() => {});
    } catch (e: unknown) {
      setError(String(e));
    }
  }, [active]);

  // Archive a session: it leaves the default list and is reachable under "Show archived"
  // (protocol.md §Session: Close releases the session; the record stays on disk). The same
  // act as closing the tab, without needing that tab to be open first.
  const archiveSession = useCallback(async (session: string) => {
    try {
      await closeSession(session);
      setMoveMenuFor(null);
      if (session === active) {
        subscription.current?.();
        subscription.current = null;
        setActive(null);
        setLoadedFor(null);
        rememberSession(null);
        setPaged({ conversation: [], cursor: null, hasMore: false });
        setRequests([]);
      }
      listSessions().then(setSessions).catch(() => {});
    } catch (e: unknown) {
      setError(String(e));
    }
  }, [active]);

  const [narrowViewport, setNarrowViewport] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  const [rightOpen, setRightOpen] = useState(false);
  // The right rail's tabs (webui.md §The right rail): each key of `sidebar.right.tab` is a
  // tab, drawn from what is registered rather than from a list the shell keeps. A rail with
  // no contributions shows the honest line below instead of an empty panel.
  const rightTabs = useMemo(
    () =>
      contributionsOf("sidebar.right.tab")
        .filter((c) => typeof c.key === "string" && typeof c.title === "string")
        .map((c) => ({ key: c.key as string, title: c.title as string })),
    [],
  );
  const [rightTab, setRightTab] = useState<string>("");
  const chosenRightTab = rightTabs.some((tab) => tab.key === rightTab)
    ? rightTab
    : (rightTabs[0]?.key ?? "");
  // A narrow viewport opens with the rail closed: it would cover the conversation.
  const [leftOpen, setLeftOpen] = useState(() => !window.matchMedia("(max-width: 767px)").matches);
  useEffect(() => {
    const viewport = window.matchMedia("(max-width: 767px)");
    const sync = () => {
      setNarrowViewport(viewport.matches);
      // The rail is closed on a narrow viewport (it would cover the conversation) and open
      // on a wide one; a viewport that changed under the reader is the same rule as the
      // one the page opened with.
      setLeftOpen(!viewport.matches);
    };
    viewport.addEventListener("change", sync);
    return () => viewport.removeEventListener("change", sync);
  }, []);
  const layoutClass = narrowViewport ? "u-shell u-shell-compact" : "u-shell";

  // The default list carries the sessions that are not archived; an archived one is reached
  // through the control below it (webui.md §Acting on a message).
  const live = useMemo(
    () => sessions.filter((s) => sessionState(s.state) !== "archived"),
    [sessions],
  );
  // The list is grouped by the project each session belongs to, and a session that belongs to
  // none is drawn in its own group rather than dropped (protocol.md §Projects: none is a real
  // affiliation).
  const groups = useMemo(
    () => groupByProject(live as Array<SessionSummary & { project?: unknown }>, projects),
    [live, projects],
  );
  const [showArchived, setShowArchived] = useState(false);
  const archived = useMemo(
    () => sessions.filter((s) => sessionState(s.state) === "archived"),
    [sessions],
  );
  // The session's view ring is what is registered in `conversation.view` (slots.md): the
  // conversation, a trajectory ledger, an audit — and a view a plug-in adds, the same way.
  // The bar draws only while two or more are available.
  const viewRingEntries = useMemo(
    () =>
      contributionsOf("conversation.view")
        .filter((c) => typeof c.key === "string" && typeof c.title === "string")
        .map((c) => ({ key: c.key as string, title: c.title as string })),
    [],
  );
  const currentView = activeView(
    viewRingEntries,
    active ? (sessionView[active] ?? views.current.get(active)) : undefined,
  );
  const chooseView = useCallback((key: string) => {
    if (!active) return;
    rememberView(views.current, active, key);
    rememberViewFor(active, key);
    setSessionView((m) => ({ ...m, [active]: key }));
  }, [active]);

  // What is shown belongs to the session it was loaded for: a mismatch shows nothing.
  const shownItems = active !== null && loadedFor === active ? paged.conversation : [];
  const shownRequests = active !== null && loadedFor === active ? requests : [];
  const pendingRequest = shownRequests.length > 0;

  // What this connection reached: the harness's own hello, as the server kept it. The surface
  // shows what it stated; a build that supplied no version shows as unknown rather than as an
  // empty value (webui.md §Version and connection facts).
  const [peerFacts, setPeerFacts] = useState<{
    versions?: { release?: string; commit?: string; dirty?: string };
    server?: { release?: string; commit?: string; dirty?: string };
  }>({});
  // The approval preset is the deployment's fact, not a session's (protocol.md §Approval), so
  // it is read once the way the handshake's own facts are — the same value in every session,
  // and nothing to re-read when a session changes.
  const [approval, setApproval] = useState<string | null>(null);
  useEffect(() => {
    approvalPreset().then(setApproval).catch(() => setApproval(null));
  }, []);
  useEffect(() => {
    peer()
      .then((facts) => setPeerFacts(facts ?? {}))
      .catch(() => setPeerFacts({}));
  }, []);

  const versions = versionFacts(peerVersionFacts(peerFacts));

  // The session's context pressure, as the deployment computes it (protocol.md §Context
  // pressure). Re-read when the session changes and when its conversation grows — a reading
  // taken before the last turn describes a surface that no longer exists. A deployment that
  // answers nothing leaves this null, and the surface then shows no context figure at all.
  const [pressureReading, setPressureReading] = useState<PressureReading | null>(null);
  // What the session's calls cost (protocol.md §Usage), read alongside the pressure reading:
  // both answer about the same session, and a turn changes both.
  const [usageSummary, setUsageSummary] = useState<UsageTotals | null>(null);
  // What is waiting in the session's inbox (protocol.md §Queue), read with the other two: all
  // three answer about the same session, and a turn changes all three.
  const [queueSummary, setQueueSummary] = useState<QueueState | null>(null);
  // The background jobs the session owns (protocol.md §Jobs), read with the other three:
  // all four answer about the same session, and a turn changes all four.
  const [jobsSummary, setJobsSummary] = useState<JobsState | null>(null);
  useEffect(() => {
    if (!active) {
      setJobsSummary(null);
      return;
    }
    let live = true;
    jobsState(active)
      .then((r) => { if (live) setJobsSummary(r); })
      .catch(() => { if (live) setJobsSummary(null); });
    return () => { live = false; };
  }, [active, shownItems.length]);
  useEffect(() => {
    if (!active) {
      setQueueSummary(null);
      return;
    }
    let live = true;
    queueState(active)
      .then((r) => { if (live) setQueueSummary(r); })
      .catch(() => { if (live) setQueueSummary(null); });
    return () => { live = false; };
  }, [active, shownItems.length]);
  useEffect(() => {
    if (!active) {
      setUsageSummary(null);
      return;
    }
    let live = true;
    usageTotals(active)
      .then((r) => { if (live) setUsageSummary(r); })
      .catch(() => { if (live) setUsageSummary(null); });
    return () => { live = false; };
  }, [active, shownItems.length]);
  useEffect(() => {
    if (!active) {
      setPressureReading(null);
      return;
    }
    let live = true;
    pressure(active)
      .then((r) => { if (live) setPressureReading(r); })
      .catch(() => { if (live) setPressureReading(null); });
    return () => { live = false; };
  }, [active, shownItems.length]);
  // The record's own ledger, read for the state a component owns and the projection passes
  // over (protocol.md §Trajectory): a subagent's liveness and a goal's status are stated
  // under the component's namespace, so the conversation never grows a bubble for them and
  // the status bar reads them here. A deployment that states neither answers entries this
  // reading simply does not find.
  const [ledger, setLedger] = useState<unknown[] | null>(null);
  useEffect(() => {
    if (!active) {
      setLedger(null);
      return;
    }
    let live = true;
    trajectory(active)
      .then((page) => { if (live) setLedger(page ? page.items : null); })
      .catch(() => { if (live) setLedger(null); });
    return () => { live = false; };
  }, [active, shownItems.length]);

  // The data the conversation's slots are given. The reading travels with it so a contribution
  // can show it; a deployment that answered nothing carries null, and a contribution that
  // shows nothing for null shows nothing — it must not substitute a number of its own.
  const sessionContext = {
    session: active,
    items: shownItems,
    requests: shownRequests,
    pressure: pressureReading,
    usage: usageSummary,
    queue: queueSummary,
    jobs: jobsSummary,
    approval,
    ledger,
  };

  const auxContributions = contributionsOf("topbar.aux");

  return (
    <div
      className={layoutClass}
      data-viewport={narrowViewport ? "compact" : "regular"}
      data-navigation-open={leftOpen ? "true" : "false"}
      data-right-open={rightOpen ? "true" : "false"}
    >
      {/* The first thing a keyboard reaches is the way past the frame: a skip link is the
          one navigation control a reader should never have to tab through the rail to find
          (WCAG 2.4.1). It is visible only while focused — it is not a button anyone clicks. */}
      <a href="#eutopia-main" className="u-skip-link" data-action="skip-to-main">
        {t("nav.skipToMain")}
      </a>
      <header className="u-topbar">
        <IconButton
          data-action="toggle-left"
          label={leftOpen ? t("nav.hideNavigation") : t("nav.showNavigation")}
          aria-expanded={leftOpen}
          icon={<IconMenu2 />}
          onClick={() => setLeftOpen((v) => !v)}
        />
        {/* the brand: the name the surface is, until there is a mark to draw instead. It is
            a word, not a button — a reader who does not know where they are needs it said. */}
        {/* The document's one h1: every page below draws an h2, and a page whose headings
            start at h2 has no root for a reader's outline to hang them from. */}
        <h1 className="u-brand" data-version="brand">Eutopia</h1>
        {/* the tab strip: the open sessions, occupying the centre's own width. The tab is a
            control, not a label: a reader who went to a management page or to settings
            reaches the conversation again by clicking the tab they left it in. */}
        <div className="u-tabstrip" role="tablist">
          {active ? (
            <span className="u-tab" role="presentation">
              <button
                type="button"
                role="tab"
                className="u-tab-name"
                aria-selected={page === "conversation"}
                data-action="open-conversation"
                data-session={active}
                onClick={() => setPage("conversation")}
              >
                {sessionLabel(sessions.find((s) => s.id === active)?.title, active)}
              </button>
              <IconButton
                data-action="close-tab"
                label={t("nav.closeSession")}
                icon={<IconX size={14} />}
                onClick={() => void closeTab()}
              />
            </span>
          ) : (
            /* With no session open there is no tab to click back to, and a reader on a
               management page or in settings would have no way to reach the conversation
               again. The strip carries the way back itself. */
            <span className="u-tab" role="presentation">
              <button
                type="button"
                role="tab"
                className="u-tab-name"
                aria-selected={page === "conversation"}
                data-action="open-conversation"
                onClick={() => setPage("conversation")}
              >
                {t("nav.conversation")}
              </button>
            </span>
          )}
        </div>
        <div className="u-topbar-aux" data-slot="topbar.aux">
          <SlotView slot="topbar.aux" data={{ sessions, active, page, setPage, versions }} />
          {auxContributions.length === 0 && (
            <span className="u-version" data-version="webui" title={t("version.webui")}>
              webui {versions.webui}
            </span>
          )}
        </div>
        <IconButton
          data-action="toggle-right"
          label={rightOpen ? t("nav.hideRightRail") : t("nav.showRightRail")}
          aria-expanded={rightOpen}
          icon={<IconLayoutSidebarRight />}
          onClick={() => setRightOpen((v) => !v)}
        />
      </header>
      <aside data-navigation="sidebar" data-open={leftOpen ? "true" : "false"} aria-hidden={!leftOpen && narrowViewport} className="u-sidebar">
        {/* the management entries: the top group of the left rail */}
        <div className="u-rail-top" data-slot="sidebar.rail.top">
          {MANAGEMENT.map((m) => (
            <button
              key={m.key}
              data-action="open-page"
              data-page={m.key}
              className={page === m.key ? "u-nav-item u-nav-item-active" : "u-nav-item"}
              onClick={() => setPage(m.key)}
            >
              {m.icon}
              <span className="u-nav-label">{t(m.titleKey)}</span>
            </button>
          ))}
          <SlotView slot="sidebar.rail.top" data={{ sessions, active, page, setPage, select: (id: string) => void select(id) }} />
        </div>
        <button
          data-action="new-session"
          className="u-btn-primary u-btn-with-icon"
          onClick={() => void startNew()}
          style={{ margin: "var(--space-sm) 0" }}
        >
          <IconPlus />
          <span className="u-nav-label">{t("nav.newSession")}</span>
        </button>
        {/* A project must exist before a session can belong to one (protocol.md §Projects),
            so the rail carries the one control that makes one. */}
        <div data-slot="sidebar.projects" style={{ display: "flex", gap: "var(--space-xs)", margin: "var(--space-xs) 0" }}>
          <input
            data-field="new-project-name"
            aria-label={t("nav.newProjectName")}
            placeholder={t("nav.newProject")}
            className="u-field-input"
            value={newProject}
            onChange={(e) => setNewProject(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void addProject(); }}
            style={{ flex: 1, minWidth: 0 }}
          />
          <IconButton
            data-action="create-project"
            label={t("nav.createProject")}
            icon={<IconPlus />}
            disabled={newProject.trim() === ""}
            onClick={() => void addProject()}
          />
        </div>
        {/* the session list: the middle of the rail, grouped, with a state dot per row */}
        <div className="u-session-list" role="list">
          {groups.map((group) => (
            <div key={group.key} data-group={group.key}>
              <div className="u-group-title" style={{ display: "flex", alignItems: "baseline", gap: "var(--space-xs)" }}>
                <span>{group.title}</span>
                {/* a session opened here belongs to this project from the start
                    (protocol.md §Projects) */}
                {group.key !== "none" && (
                  <IconButton
                    data-action="new-session-in-project"
                    data-project={group.key.replace(/^project:/, "")}
                    label={t("nav.newSessionIn", { project: group.title })}
                    icon={<IconPlus size={14} />}
                    onClick={() => void startNewIn(group.key.replace(/^project:/, ""))}
                  />
                )}
              </div>
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {group.sessions.map((s) => (
                  <li key={s.id} data-slot="sidebar.session" className="u-session-row-wrap">
                    <button
                      data-session={s.id}
                      onClick={() => void select(s.id)}
                      className={s.id === active ? "u-session-row u-session-row-active" : "u-session-row"}
                    >
                      <span
                        className="u-dot"
                        data-dot={dotState(
                          runningTurn === s.id ? "running" : sessionState(s.state),
                          pendingRequest && s.id === active,
                        )}
                      />
                      {sessionLabel(s.title, s.id)}
                    </button>
                    {/* the row's own menu: a session is moved from the row it is listed in
                        (protocol.md §Projects: moving is the caller's act). It sits beside the
                        row rather than under it: a row is one line. */}
                    <IconButton
                      data-action="session-menu"
                      data-session={s.id}
                      aria-haspopup="menu"
                      aria-expanded={moveMenuFor === s.id}
                      label={t("nav.sessionMenu")}
                      icon={<span aria-hidden="true">⋯</span>}
                      onClick={() => setMoveMenuFor(moveMenuFor === s.id ? null : s.id)}
                    />
                    <SlotView slot="sidebar.session" data={s} />
                    {moveMenuFor === s.id && (
                      <div data-menu="session-affiliation" role="menu" style={{ display: "grid", gap: "2px", padding: "var(--space-xs) 0", gridColumn: "1 / -1" }}>
                        <span style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-small)" }}>
                          {t("nav.belongsTo", { project: affiliationOf((s as { project?: unknown }).project)?.name ?? t("nav.noProject") })}
                        </span>
                        {projects.map((p) => (
                          <button
                            key={p.id}
                            role="menuitem"
                            data-action="move-to-project"
                            data-session={s.id}
                            data-project={p.id}
                            className="u-nav-item"
                            onClick={() => void moveTo(s.id, p.id)}
                          >
                            {t("nav.moveTo", { project: p.name })}
                          </button>
                        ))}
                        <button
                          role="menuitem"
                          data-action="move-to-no-project"
                          data-session={s.id}
                          className="u-nav-item"
                          onClick={() => void moveTo(s.id, null)}
                        >
                          {t("nav.moveToNoProject")}
                        </button>
                        {/* protocol.md §Session: Close releases the session and its record stays
                            on disk — the archived list still holds it (webui.md §Acting on a
                            message: the old session is archived, not deleted). */}
                        <button
                          role="menuitem"
                          data-action="archive-session"
                          data-session={s.id}
                          className="u-nav-item"
                          onClick={() => void archiveSession(s.id)}
                        >
                          {t("nav.archiveSession")}
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {/* an archived session is not lost: it leaves the default list and is reachable here
            (webui.md §Acting on a message: the old session is archived, not deleted) */}
        <IconButton
          data-action="toggle-archived"
          label={showArchived ? t("nav.hideArchived") : t("nav.showArchived")}
          aria-expanded={showArchived}
          icon={<IconArchive />}
          onClick={() => setShowArchived((v) => !v)}
        />
        {showArchived && archived.length > 0 && (
          <div data-group="archived">
            <div className="u-group-title">{t("nav.archived")}</div>
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {archived.map((s) => (
                <li key={s.id}>
                  <button
                    data-session={s.id}
                    data-archived="true"
                    onClick={() => void select(s.id)}
                    className={s.id === active ? "u-session-row u-session-row-active" : "u-session-row"}
                  >
                    <span className="u-dot" data-dot="archived" />
                    {sessionLabel(s.title, s.id)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* the sidebar's extension point: the surface's own context is the data */}
        <SlotView
          slot="sidebar.panellist"
          data={{ sessions, active, page, select: (id: string) => void select(id), setPage }}
        />
        {/* the foot: settings and the connection facts */}
        <div className="u-rail-bottom" data-slot="sidebar.rail.bottom">
          <button
            data-action="settings"
            className={page === "settings" ? "u-nav-item u-nav-item-active" : "u-nav-item"}
            onClick={() => setPage("settings")}
          >
            <IconSettings size={16} />
            <span className="u-nav-label">{t("nav.settings")}</span>
          </button>
          <SlotView slot="sidebar.rail.bottom" data={{ versions, active }} />
          <div className="u-connection" data-connection="backend">
            <span data-version="harness">
              harness {versions.harness ?? "unknown"}
              {versions.harnessCommit ? ` @${versions.harnessCommit}` : ""}
              {versions.harnessDirty ? " (modified)" : ""}
            </span>
            <span data-version="server">ui-server {versions.server ?? "unknown"}</span>
          </div>
        </div>
      </aside>
      {narrowViewport && leftOpen && (
        <button
          data-action="close-sidebar"
          className="u-sidebar-scrim"
          aria-label={t("nav.closeNavigation")}
          onClick={() => setLeftOpen(false)}
        />
      )}
      <main className="u-workspace" id="eutopia-main" tabIndex={-1}>
        {/* An error the shell itself holds — a session list that would not load, a prompt
            that was refused — is drawn wherever the reader is, not only in the conversation:
            a management page is a place a reader can be when the call they made failed. */}
        {error && page !== "conversation" && (
          <div role="alert" data-error="shell" style={{ color: "var(--color-error)", padding: "var(--space-sm) var(--space-lg)" }}>
            {error}
          </div>
        )}
        {/* the `main` page: the settings page is a contribution (key `settings`); a management
            page is a key; the conversation is the interface's own key and drawn below */}
        <KeyedSlotView slot="main" slotKey={page} data={{ view: page, sessions, active, requests, models: modelList }} />
        {page === "conversation" && !active && (
          /* Closing the last tab leaves an empty surface: no transcript, and a way to open
             one rather than a blank page (webui.md §Switching between pages). */
          <div data-page="empty" style={{ padding: "var(--space-lg)", color: "var(--color-text-muted)" }}>
            <p>{t("conversation.empty")}</p>
            <button type="button" data-action="new-session-empty" className="u-btn-primary" onClick={() => void startNew()}>
              {t("nav.newSession")}
            </button>
          </div>
        )}
        {page === "conversation" && active && (
          <>
            {showsViewBar(viewRingEntries) && (
              <nav className="u-viewbar" data-slot="conversation.view" role="tablist">
                {viewRingEntries.map((v) => (
                  <button
                    key={v.key}
                    role="tab"
                    data-action="choose-view"
                    data-view={v.key}
                    aria-selected={currentView === v.key}
                    className={currentView === v.key ? "u-nav-item u-nav-item-active" : "u-nav-item"}
                    onClick={() => chooseView(v.key)}
                  >
                    {t(v.title)}
                  </button>
                ))}
              </nav>
            )}
            {/* the view the session is on: whatever is registered for that key in
                `conversation.view` — the ring is what is registered, so a view this interface
                ships and one a plug-in adds are drawn the same way (slots.md) */}
            <KeyedSlotView
              slot="conversation.view"
              slotKey={currentView}
              data={{
                session: active,
                items: shownItems,
                requests: shownRequests,
                onAnswered: (id: string) => setRequests((rs) => rs.filter((x) => x.id !== id)),
                onFork: (at: string) => void doFork(at),
                onRewind: (at: string, text: string) => void doRewind(at, text),
                hasMore: paged.hasMore,
                onLoadOlder: () => void loadOlder(),
                error,
              }}
            />
            {/* above the composer: the session's active work. The todo list is the newest
                snapshot the stream carried (protocol.md §Updates) */}
            <div className="u-dock">
              {/* What the harness said, not a state the surface made up: the stream began a
                  turn when it carried an update that was not `done`, and the session list
                  says `running` (protocol.md §Session list; §Updates). Both are the harness's
                  own reports, so the line is a reading of them — an activity indicator the
                  interface invented would be a claim nobody made (webui.md §The interface
                  infers no state beyond the stream). */}
              {turnRunning && (
                <div data-action="turn-status" role="status" className="u-turn-status">
                  {t("conversation.working")}
                </div>
              )}
              <TodoDock items={latestTodo(shownItems)?.items ?? []} />
              <SlotView slot="conversation.dock" data={sessionContext} />
            </div>
            {/* the pending requests stay anchored to the conversation's edge, so scrolling
                away never hides the question the harness is waiting on */}
            <PendingRequests
              data={{
                session: active,
                items: shownItems,
                requests: shownRequests,
                onAnswered: (id) => setRequests((rs) => rs.filter((x) => x.id !== id)),
                onFork: (at) => void doFork(at),
                onRewind: (at, text) => void doRewind(at, text),
              }}
            />
            {/* what is happening in the input itself: the draft, its mode, and its queue */}
            <SlotView slot="conversation.input.activity" data={{ ...sessionContext, mode: "prompt", draft }} />
            <form
              className="u-composer"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              {/* the left of the composer: attachments, and what is being uploaded */}
              <div className="u-composer-left" data-region="composer-left">
              <label
                className="u-btn-icon"
                data-action="choose-attachment"
                title={t("composer.attach")}
                aria-label={t("composer.attach")}
              >
                <IconPaperclip />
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
                  <IconButton
                    label={t("composer.cancelUpload")}
                    icon={<IconX />}
                    onClick={() => uploadController.current?.abort()}
                  />
                </div>
              )}
              {attachments.map((reference) => (
                <span
                  className="u-chip"
                  data-action="remove-attachment"
                  data-attachment-id={reference.id}
                  key={reference.id}
                >
                  {reference.mediaType ?? "file"} · {reference.bytes ?? 0} bytes
                  <IconButton
                    label={t("composer.removeAttachment", { name: reference.mediaType ?? "file" })}
                    icon={<IconX size={14} />}
                    onClick={() => setAttachments((current) => current.filter((item) => item.id !== reference.id))}
                  />
                </span>
              ))}
              </div>
              {/* A prompt is prose, and prose has lines: Enter sends, Shift+Enter breaks the
                  line. An <input> would send on Enter and give a reader no way to write a
                  second line at all — a chat message that cannot hold a paragraph is not a
                  message box. */}
              <textarea
                aria-label={t("composer.sendMessage")}
                value={draft}
                rows={1}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send();
                  }
                }}
                placeholder={t("composer.sendMessage")}
                className="u-composer-input u-composer-entry"
              />
              {/* the right of the composer: the model in force, and the two ways to end an input */}
              <div className="u-composer-right" data-region="composer-right">
              {modelList.length > 0 && (
                <div className="u-composer-model">
                  <select
                    id="model-select"
                    aria-label={t("composer.model")}
                    title={t("composer.model")}
                    className="u-field-input u-composer-model-select"
                    value={model}
                    onChange={(e) => {
                      const id = e.target.value;
                      setModel(id);
                      // A new model may list different efforts; the old one may not exist
                      // there, so the effort falls back to the deployment's default.
                      setReasoning("");
                      const entry = modelList.find((m) => m.id === id);
                      if (active && entry) void selectModel(active, entry.provider ?? "", id);
                    }}
                  >
                    <option value="">{t("composer.deploymentDefault")}</option>
                    {modelList.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label ?? m.id}
                      </option>
                    ))}
                  </select>
                  <ReasoningEffortSelect
                    model={modelList.find((m) => m.id === model) ?? null}
                    effort={reasoning}
                    onChoose={(effort) => {
                      setReasoning(effort);
                      const entry = modelList.find((m) => m.id === model);
                      if (active && entry)
                        void selectModel(active, entry.provider ?? "", model, effort || undefined);
                    }}
                  />
                  <SlotView slot="models.selector" data={{ models: modelList, model, session: active }} />
                </div>
              )}
              {/* The input modes: offered only while a turn runs, because each one presupposes a
                  turn to steer, interrupt or follow (input-modes.md §Whether a turn is running
                  decides what is available). With no turn running this group is absent and Send
                  is the ordinary send — offering a mode the state does not support offers a
                  message the loop will refuse. */}
              {offeredModes.length > 0 && (
                <div
                  className="u-composer-modes"
                  role="radiogroup"
                  aria-label={t("composer.inputMode")}
                  data-region="composer-modes"
                >
                  {offeredModes.map((mode) => (
                    <IconButton
                      key={mode}
                      label={t(MODE_LABELS[mode].key)}
                      icon={MODE_LABELS[mode].icon}
                      role="radio"
                      aria-checked={inputMode === mode}
                      data-action={`mode-${mode}`}
                      data-mode={mode}
                      className={inputMode === mode ? "is-selected" : undefined}
                      onClick={() => setInputMode(mode)}
                    />
                  ))}
                </div>
              )}
              {/* A send that would do nothing is disabled rather than silently ignored: an
                  empty or whitespace-only entry with no attachment has nothing to send, and
                  a control that looks pressable but does nothing is a dead end. */}
              <IconButton
                type="submit"
                label={t("composer.send")}
                primary
                disabled={!active || (!draft.trim() && attachments.length === 0) || uploadProgress !== null}
                icon={<IconSend />}
              />
              {/* Cancel belongs to a turn in flight: with none, there is nothing to stop and
                  the control would be a dead end. A pending request is a turn too — the
                  harness is blocked on the reader's answer — so it counts as running. */}
              {(turnRunning || pendingRequest) && (
                <IconButton
                  data-action="cancel-turn"
                  label={t("composer.cancelTurn")}
                  icon={<IconPlayerStop />}
                  onClick={() => void cancel(active).catch(e => setError(String(e)))}
                />
              )}
              </div>
            </form>
            {/* the input's extension point: the draft and the mode, as slots.md names them */}
            <SlotView slot="conversation.input" data={{ mode: "prompt", draft }} />
            {/* below the composer: the session's live facts */}
            <div className="u-statusbar">
              <SlotView slot="conversation.status" data={sessionContext} />
            </div>
          </>
        )}
        {page !== "conversation" && page !== "settings" && !contributionsOf("main").some((c) => c.key === page) && (
          <ManagementPage page={page} />
        )}
      </main>
      {rightOpen && (
        <aside className="u-rightrail" data-navigation="right">
          {rightTabs.length > 0 && (
            <nav className="u-righttabs" role="tablist">
              {rightTabs.map((tab) => (
                <button
                  key={tab.key}
                  role="tab"
                  data-action="choose-right-tab"
                  data-right-tab={tab.key}
                  aria-selected={chosenRightTab === tab.key}
                  className={chosenRightTab === tab.key ? "u-righttab u-righttab-active" : "u-righttab"}
                  onClick={() => setRightTab(tab.key)}
                >
                  {t(tab.title)}
                </button>
              ))}
            </nav>
          )}
          {chosenRightTab !== "" && (
            <KeyedSlotView slot="sidebar.right.tab" slotKey={chosenRightTab} data={sessionContext} />
          )}
          {rightTabs.length === 0 && (
            <div style={{ padding: "var(--space-md)", color: "var(--color-text-muted)" }}>
              {t("nav.noRightPanel")}
            </div>
          )}
        </aside>
      )}
    </div>
  );
}

// The slot contributions of the frame that this interface ships itself: the management
// entries and the version facts are drawn by the shell, and a plugin fills the same slots.
export const __frameSlots = [
  "topbar.aux",
  "sidebar.rail.top",
  "sidebar.rail.bottom",
  "sidebar.right.tab",
  "conversation.view",
  "conversation.dock",
  "conversation.status",
] as const;

// Keep `Contribution` in the module's public type surface: the frame's slots take them.
export type FrameContribution = Contribution;

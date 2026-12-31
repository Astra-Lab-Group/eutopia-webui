// The session's subagents and goals, as data and as a view.
//
// subagent.md §The parent is a session and goal.md §Entries a component owns: a child or a
// goal records its own state under the component's namespace — `plugin:subagents/live`,
// `plugin:subagents/reclaimed`, `plugin:goals/status` — because that state belongs to the
// component and not to the conversation's vocabulary. The projection passes those entries
// over, so the conversation never grows a bubble for them.
//
// `session/trajectory` is the record's own ledger and answers every entry, including the
// ones the projection passes over (protocol.md §Trajectory). That is where a surface reads
// this state: it asks the record for its ledger rather than reaching into a component, which
// is the same road every other reading takes.
//
// Like `jobs.ts` this module carries no JSX so it can be asserted directly (`node --test`
// loads `.ts` and not `.tsx`).

import { createElement } from "react";
import { t } from "./i18n.ts";

/** One child a session started, as `plugin:subagents/live` states it. */
export interface LiveSubagent {
  id: string;
  provider?: string;
  task?: string;
}

/** The newest goal status a session's record holds. */
export interface GoalState {
  id: string;
  status: string;
  /** Round the goal is on, counted from its own rounds. */
  rounds?: number;
  /** The round limit the goal was started with. */
  roundLimit?: number;
}

/** What the status bar reads off the ledger: children still live, and the goal in force. */
export interface AgentState {
  live: LiveSubagent[];
  /** Children that have been reclaimed, counted rather than listed. */
  reclaimed: number;
  goal: GoalState | null;
}

/** The entries this reading consumes, as protocol.md §Trajectory names them. */
const LIVE_KIND = "plugin:subagents/live";
const RECLAIMED_KIND = "plugin:subagents/reclaimed";
const GOAL_KIND = "plugin:goals/status";

/** A field of an entry's content, read as text; absent stays absent. */
function textField(content: Record<string, unknown>, key: string): string | undefined {
  const v = content[key];
  if (typeof v === "string") return v === "" ? undefined : v;
  if (typeof v === "number") return String(v);
  return undefined;
}

function numberField(content: Record<string, unknown>, key: string): number | undefined {
  const v = content[key];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/** The content of one ledger entry, when the entry carries an object. */
function contentOf(entry: unknown): Record<string, unknown> | null {
  if (!entry || typeof entry !== "object") return null;
  const c = (entry as Record<string, unknown>).content;
  return c && typeof c === "object" && !Array.isArray(c) ? (c as Record<string, unknown>) : null;
}

/**
 * The subagents and goal a session's ledger states.
 *
 * A child is live until its own `reclaimed` entry names it: the record keeps both, so the
 * reading is the set of live ids minus the ones already reclaimed, and the order the entries
 * were written is the order the children were started. A goal's status is the newest one —
 * the component writes a status entry each time its state changes, and the last one is what
 * the goal is now (goal.md: a status is state the component owns, replaced whole).
 */
export function agentStateOf(entries: unknown[] | null | undefined): AgentState {
  const live = new Map<string, LiveSubagent>();
  const reclaimed = new Set<string>();
  let goal: GoalState | null = null;
  for (const entry of entries ?? []) {
    if (!entry || typeof entry !== "object") continue;
    const kind = (entry as Record<string, unknown>).kind;
    if (typeof kind !== "string") continue;
    const content = contentOf(entry);
    if (!content) continue;
    if (kind === LIVE_KIND) {
      const id = textField(content, "subagent");
      if (!id) continue;
      const provider = textField(content, "provider");
      const task = textField(content, "task");
      live.set(id, { id, ...(provider ? { provider } : {}), ...(task ? { task } : {}) });
    } else if (kind === RECLAIMED_KIND) {
      const id = textField(content, "subagent");
      if (id) reclaimed.add(id);
    } else if (kind === GOAL_KIND) {
      const id = textField(content, "goal");
      const status = textField(content, "status");
      if (!id || !status) continue;
      const rounds = numberField(content, "rounds");
      const roundLimit = numberField(content, "round-limit");
      goal = { id, status, ...(rounds !== undefined ? { rounds } : {}), ...(roundLimit !== undefined ? { roundLimit } : {}) };
    }
  }
  const stillLive = [...live.values()].filter((child) => !reclaimed.has(child.id));
  return { live: stillLive, reclaimed: reclaimed.size, goal };
}

/**
 * The subagents and goal in the status bar (`conversation.status`, slots.md).
 *
 * Nothing to show when the record states neither: an ordinary conversation never grows a
 * line for a capability it is not using, and a line saying "0 subagents" would be a claim
 * about a state nothing reported.
 */
export function AgentsStatus({ entries }: { entries?: unknown }) {
  const state = agentStateOf(Array.isArray(entries) ? entries : null);
  const parts: string[] = [];
  if (state.live.length > 0) {
    const providers = state.live
      .map((child) => child.provider)
      .filter((p): p is string => typeof p === "string");
    parts.push(
      providers.length > 0 && providers.length === state.live.length
        ? `${state.live.length} subagent${state.live.length === 1 ? "" : "s"} (${[...new Set(providers)].join(", ")})`
        : `${state.live.length} subagent${state.live.length === 1 ? "" : "s"}`,
    );
  }
  if (state.goal) {
    const rounds =
      state.goal.rounds !== undefined && state.goal.roundLimit !== undefined
        ? ` round ${state.goal.rounds}/${state.goal.roundLimit}`
        : state.goal.rounds !== undefined
          ? ` round ${state.goal.rounds}`
          : "";
    parts.push(`goal ${state.goal.status}${rounds}`);
  }
  if (parts.length === 0) return null;
  return createElement(
    "span",
    {
      "data-slot": "conversation.status.agents",
      "data-live": String(state.live.length),
      "data-reclaimed": String(state.reclaimed),
      title: [
        ...state.live.map((child) =>
          `${child.id}${child.task ? ` — ${child.task}` : ""} (live${child.provider ? `, ${child.provider}` : ""})`,
        ),
        ...(state.goal ? [`${state.goal.id} — ${state.goal.status}`] : []),
      ].join("\n"),
    },
    parts.join(" · "),
  );
}


/**
 * The subagents panel in the right rail (`sidebar.right.tab`, key `subagents`).
 *
 * webui.md §The right rail: "Content, files, terminal and subagents are its tabs". This is
 * the one of the four the protocol carries a reading for — a child's liveness is recorded
 * under the component's own namespace (`plugin:subagents/live`, `plugin:subagents/reclaimed`)
 * and the ledger is where it is read. The other tabs have nothing behind them yet, and a tab
 * with nothing behind it says so rather than showing a number nobody answered.
 *
 * A session that started no child shows that plainly, and a child already reclaimed is not
 * listed as live: the record keeps both entries and the reading subtracts them.
 */
export function SubagentsPanel({ entries }: { entries?: unknown }) {
  const state = agentStateOf(Array.isArray(entries) ? entries : null);
  return createElement(
    "section",
    // The rail's tab strip already names the panel — the tab is its title, and a second
    // heading under it says the same word twice.
    { "data-slot": "sidebar.right.tab", "data-key": "subagents", className: "u-rightpanel" },
    state.live.length === 0 && state.reclaimed === 0
      ? createElement(
          "p",
          { className: "u-rightpanel-empty", "data-empty": "subagents" },
          t("subagents.none"),
        )
      : createElement(
          "ul",
          { className: "u-rightpanel-list" },
          ...state.live.map((child) =>
            createElement(
              "li",
              { key: child.id, "data-subagent": child.id, "data-state": "live" },
              createElement("span", { className: "u-subagent-id" }, child.id),
              child.provider ? createElement("span", { className: "u-subagent-provider" }, child.provider) : null,
              child.task ? createElement("span", { className: "u-subagent-task" }, child.task) : null,
            ),
          ),
        ),
    state.reclaimed > 0
      ? createElement(
          "p",
          { className: "u-rightpanel-note", "data-reclaimed": String(state.reclaimed) },
          `${state.reclaimed} reclaimed`,
        )
      : null,
  );
}

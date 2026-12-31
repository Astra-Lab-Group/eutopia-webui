// The surface's own contributions: the places it declares in slots.ts, filled by the pages
// this interface itself ships (slots.md §A contribution fills one slot).
//
// A contribution is registered data — the slot, its key, its kind — plus a render where
// behaviour is needed. The interface shell draws a slot through SlotView / KeyedSlotView;
// a page that ships with the interface is a contribution like any other, not a special
// case in the shell.

import { createElement, type ReactNode } from "react";
import { declareContribution } from "./slots.ts";
import { SettingsView } from "./Settings.tsx";
import { ComponentsView } from "./ComponentsView.tsx";
import { SkillsView } from "./SkillsView.tsx";
import { McpView } from "./McpView.tsx";
import { SchedulesView } from "./SchedulesView.tsx";
import { PressureStatus } from "./pressure.ts";
import { UsageStatus } from "./usage.ts";
import { QueueStatus } from "./queue.ts";
import { JobsStatus } from "./jobs.ts";
import { AgentsStatus, SubagentsPanel } from "./agents.ts";
import { ApprovalStatus } from "./approval.ts";
import { ConversationPane, TrajectoryView, type ConversationPaneData } from "./ConversationView.tsx";
import { AuditView } from "./AuditView.tsx";

/** What a `main` page's render receives: the surface's context. */
export interface MainData {
  view: string;
  sessions: unknown[];
  active: string | null;
  requests: unknown[];
  models: unknown[];
}

/**
 * The settings page as a keyed contribution of `main` (slots.md §A page is a keyed entry
 * of main: "the conversation is the key `conversation`; ... a settings screen" is another
 * key). It draws the settings surface, which itself declares `settings.section`.
 */
export function declareSurfaceContributions(): void {
  declareContribution<MainData>({
    slot: "main",
    key: "settings",
    kind: "page",
    title: "nav.settings",
    render: () => createElement(SettingsView) as ReactNode,
  });

  // The components page: the roster of what the deployment configures, read from
  // `config/describe` (protocol.md §Configuration). A management page is a key of `main`
  // (webui.md §A management page is a key of `main`), so it is a contribution like settings.
  declareContribution<MainData>({
    slot: "main",
    key: "components",
    kind: "page",
    title: "page.components",
    render: () => createElement(ComponentsView) as ReactNode,
  });

  // The skills page: the catalogue the deployment offers, read from `skills-catalogue`
  // (protocol.md §Skills). It shows; loading a skill is the model's own tool.
  declareContribution<MainData>({
    slot: "main",
    key: "skills",
    kind: "page",
    title: "page.skills",
    render: () => createElement(SkillsView) as ReactNode,
  });

  // The MCP page: the servers the deployment declares, read from `mcp-servers`
  // (protocol.md §MCP servers). It shows; a connection is a value in the composition.
  declareContribution<MainData>({
    slot: "main",
    key: "mcp",
    kind: "page",
    title: "MCP",
    render: () => createElement(McpView) as ReactNode,
  });

  // The scheduled jobs page: the schedules the deployment declares, read from
  // `schedule-list` (protocol.md §Schedules). A schedule is a value in the composition.
  declareContribution<MainData>({
    slot: "main",
    key: "schedules",
    kind: "page",
    title: "page.schedules",
    render: () => createElement(SchedulesView) as ReactNode,
  });

  // The context reading in the status bar. It is a contribution like any other rather than a
  // line in the shell: slots.md gives `conversation.status` to whoever has something to say,
  // and the reading is the interface's own — it is handed the reading the deployment answered
  // (protocol.md §Context pressure) and draws nothing when there was none.
  declareContribution<{ pressure?: unknown }>({
    slot: "conversation.status",
    key: "pressure",
    kind: "view",
    render: (data) => createElement(PressureStatus, { reading: data?.pressure }) as ReactNode,
  });

  // What the session's calls cost, as the providers counted (protocol.md §Usage). It is a
  // separate contribution from the pressure reading because it answers a different question:
  // one is about the window, the other about what was spent against it.
  declareContribution<{ usage?: unknown }>({
    slot: "conversation.status",
    key: "usage",
    kind: "view",
    render: (data) => createElement(UsageStatus, { totals: data?.usage }) as ReactNode,
  });

  // What is waiting in the session's inbox (protocol.md §Queue). It draws nothing when
  // nothing is waiting: an empty queue is not a thing to show, and a line saying so would be
  // a claim about a state the deployment did not report.
  declareContribution<{ queue?: unknown }>({
    slot: "conversation.status",
    key: "queue",
    kind: "view",
    render: (data) => createElement(QueueStatus, { queue: data?.queue }) as ReactNode,
  });

  // The background jobs the session owns (protocol.md §Jobs). It draws nothing when the
  // session owns none: an ordinary conversation never grows a line for a capability it is
  // not using, and a line saying "0 jobs" would be a claim about a state nobody reported.
  declareContribution<{ jobs?: unknown }>({
    slot: "conversation.status",
    key: "jobs",
    kind: "view",
    render: (data) => createElement(JobsStatus, { jobs: data?.jobs }) as ReactNode,
  });

  // The subagents a session started and the goal in force (subagent.md, goal.md). They are
  // read off the record's own ledger (protocol.md §Trajectory), because their state belongs
  // to the component that owns it and the projection passes those entries over. It draws
  // nothing when the ledger states neither.
  declareContribution<{ ledger?: unknown }>({
    slot: "conversation.status",
    key: "agents",
    kind: "view",
    render: (data) => createElement(AgentsStatus, { entries: data?.ledger }) as ReactNode,
  });

  // The approval preset the deployment runs (protocol.md §Approval, approval.md §Presets).
  // It is the deployment's fact rather than the session's, so the same line appears in every
  // session: a reader is told what will be asked of them here before anything is. A
  // deployment that named none draws nothing — the component answers null rather than a name
  // nobody chose, which is the rule every other figure here follows.
  declareContribution<{ approval?: string | null }>({
    slot: "conversation.status",
    key: "approval",
    kind: "view",
    render: (data) => createElement(ApprovalStatus, { preset: data?.approval }) as ReactNode,
  });

  // The right rail's tabs (webui.md §The right rail): content, files, terminal, subagents.
  // Only subagents has a reading the protocol carries today — a child's liveness is in the
  // record's own ledger — so it is the one tab filled in; the others are absent rather than
  // drawn empty, and a rail with no contributions says so in the shell.
  declareContribution<{ ledger?: unknown }>({
    slot: "sidebar.right.tab",
    key: "subagents",
    kind: "view",
    title: "page.subagents",
    render: (data) => createElement(SubagentsPanel, { entries: data?.ledger }) as ReactNode,
  });

  // The session's view ring (slots.md §conversation.view): the conversation is one view, a
  // trajectory ledger another, an audit a third. Each is a contribution of the same slot, so
  // the bar that offers them is drawn from what is registered rather than from a list the
  // shell keeps — a view this interface ships and one a plug-in adds are the same thing.
  declareContribution<ConversationPaneData>({
    slot: "conversation.view",
    key: "conversation",
    kind: "view",
    title: "nav.conversation",
    render: (data) => createElement(ConversationPane, { data }) as ReactNode,
  });

  // The trajectory ledger: the record's own entries, not the projection's view of them
  // (protocol.md §Trajectory). It reads the ledger for the session it is given.
  declareContribution<{ session: string | null }>({
    slot: "conversation.view",
    key: "trajectory",
    kind: "view",
    title: "page.trajectory",
    render: (data) => createElement(TrajectoryView, { session: data?.session ?? null }) as ReactNode,
  });

  // The audit view: the same ledger read for what a reader would check — who did what, when
  // (webui.md §The audit view). A view is a contribution, so these two are not a list the
  // shell keeps beside the conversation.
  declareContribution<{ session: string | null }>({
    slot: "conversation.view",
    key: "audit",
    kind: "view",
    title: "page.audit",
    render: (data) => createElement(AuditView, { session: data?.session ?? null }) as ReactNode,
  });
}

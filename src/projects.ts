// The projects a deployment holds, and the grouping the session list is drawn from.
//
// protocol.md §Projects: a project is an entity of its own — an identity, the name a person
// reads, and an optional description — and a session belongs to one by a relation rather than
// by carrying a name in its record. A session belongs to at most one project, and to none by
// default: none is a real affiliation (the session is in the list, ungrouped), not a missing
// value to guess about.
//
// Like the other data modules this one carries no JSX, so `node --test` loads it directly.

import { t } from "./i18n.ts";
/** One project the deployment holds. */
export interface Project {
  id: string;
  name: string;
  description?: string;
}

/** What a session-list row says about its affiliation. */
export interface Affiliation {
  id: string;
  name: string;
  description?: string;
}

function projectOf(raw: unknown): Project | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || r.id === "") return null;
  if (typeof r.name !== "string" || r.name === "") return null;
  return {
    id: r.id,
    name: r.name,
    ...(typeof r.description === "string" && r.description !== ""
      ? { description: r.description }
      : {}),
  };
}

/** The roster, or null when what arrived is not a project-list answer. */
export function projectsOf(raw: unknown): { items: Project[] } | null {
  if (!raw || typeof raw !== "object") return null;
  const list = (raw as { items?: unknown }).items;
  if (!Array.isArray(list)) return null;
  const out: Project[] = [];
  for (const entry of list) {
    const project = projectOf(entry);
    if (project) out.push(project);
  }
  return { items: out };
}

/** One project as `project-create` answers it, or null when it answered something else. */
export function createdProjectOf(raw: unknown): Project | null {
  return projectOf(raw);
}

/** A session row's affiliation, or null when the row says it belongs to none. */
export function affiliationOf(raw: unknown): Affiliation | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || r.id === "") return null;
  if (typeof r.name !== "string" || r.name === "") return null;
  return {
    id: r.id,
    name: r.name,
    ...(typeof r.description === "string" && r.description !== ""
      ? { description: r.description }
      : {}),
  };
}

/** A group the session list is drawn in, in the order it is drawn. */
export interface ProjectGroup {
  /** `project:<id>` for a project, `none` for sessions that belong to none. */
  key: string;
  title: string;
  sessions: Array<{ id: string; title?: string; state?: string; lastActivity?: number }>;
}

/**
 * The session list, grouped by the project each session belongs to.
 *
 * A session that belongs to none is drawn in its own group rather than dropped: none is a
 * real affiliation (protocol.md §Projects). Groups are the projects the deployment holds, in
 * the order it holds them, and the ungrouped group last — a session with no project is not a
 * group that competes for position with the ones that have a name.
 */
export function groupByProject(
  sessions: Array<{ id: string; title?: string; state?: string; lastActivity?: number; project?: unknown }>,
  projects: Project[],
): ProjectGroup[] {
  const byKey = new Map<string, ProjectGroup>();
  for (const p of projects) {
    byKey.set(`project:${p.id}`, { key: `project:${p.id}`, title: p.name, sessions: [] });
  }
  const ungrouped: ProjectGroup = { key: "none", title: t("nav.noProject"), sessions: [] };
  for (const s of sessions) {
    const affiliation = affiliationOf(s.project);
    const group = affiliation ? byKey.get(`project:${affiliation.id}`) : undefined;
    if (group) {
      group.sessions.push(s);
    } else if (affiliation) {
      // a row that names a project the roster does not hold: the row is what the session
      // said, so it is drawn under that name rather than dropped or misfiled
      const key = `project:${affiliation.id}`;
      const loose = byKey.get(key) ?? { key, title: affiliation.name, sessions: [] };
      loose.sessions.push(s);
      byKey.set(key, loose);
    } else {
      ungrouped.sessions.push(s);
    }
  }
  // A project the deployment holds is drawn whether or not a session belongs to it yet: the
  // roster is the deployment's statement about what exists (protocol.md §Projects), and a
  // project created a moment ago has to be visible before anything can be put in it. The
  // ungrouped group stays last, and only appears when something is in it.
  const groups = [...byKey.values()];
  if (ungrouped.sessions.length > 0) groups.push(ungrouped);
  return groups;
}

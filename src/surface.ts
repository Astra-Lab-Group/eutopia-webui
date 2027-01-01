// The surface's own state that is not the harness's: the version a client can name, the
// session grouping, and what a state dot says.
//
// docs/reference/webui.md §Version and connection facts are on the main surface: four
// versions exist — harness, interface server, shell, WebUI build — and the WebUI build is
// shown only on a host that has one. Compatibility is judged on harness against client.
//
// §The interface infers no state beyond the stream: a state dot is drawn from what the
// session summary or the stream carried; nothing else is invented.

// The WebUI build's own version. The Vite build replaces `__EUTOPIA_WEBUI_VERSION__` with a
// string literal; a build that did not define it reads as `dev`.
import { t } from "./i18n.ts";
export const WEBUI_BUILD_VERSION: string =
  typeof __EUTOPIA_WEBUI_VERSION__ === "string" ? __EUTOPIA_WEBUI_VERSION__ : "dev";

declare const __EUTOPIA_WEBUI_VERSION__: string;

export interface VersionFacts {
  harness?: string;
  /** The commit behind the harness build, when the build stated one. */
  harnessCommit?: string;
  /** `true` when the harness build came from a modified tree. */
  harnessDirty?: boolean;
  server?: string;
  shell?: string;
  webui: string;
}

/** The versions to show: the WebUI build is always present on a web host; the others when known. */
export function versionFacts(known: Omit<VersionFacts, "webui">): VersionFacts {
  return { ...known, webui: WEBUI_BUILD_VERSION };
}

/**
 * The two statements `/api/peer` carries: the harness's own from its `hello` (protocol.md
 * §Handshake), and the interface server's own about its build (ui-server.md §The handshake's
 * answer is kept as what this connection reached). A field either side did not state stays
 * absent — the surface shows that it did not say, which is a different fact from a version
 * that is empty.
 */
export function peerVersionFacts(peer: {
  versions?: { release?: string; commit?: string; dirty?: string };
  server?: { release?: string; commit?: string; dirty?: string };
}): Pick<VersionFacts, "harness" | "harnessCommit" | "harnessDirty" | "server"> {
  const versions = peer.versions ?? {};
  const server = peer.server ?? {};
  return {
    ...(versions.release ? { harness: versions.release } : {}),
    ...(versions.commit ? { harnessCommit: versions.commit } : {}),
    ...(versions.dirty === "true" ? { harnessDirty: true } : {}),
    ...(server.release ? { server: server.release } : {}),
  };
}

/**
 * Whether the harness and the client agree. A difference is reported, never hidden, and
 * never blocks the reader from working (webui.md §Version and connection facts).
 */
export function versionsAgree(facts: VersionFacts): boolean | undefined {
  if (!facts.harness || !facts.shell) return undefined;
  return facts.harness === facts.shell;
}

export type SessionState = "blank" | "running" | "idle" | "archived" | "unknown";

/** A session summary's state, as the protocol names it (protocol.md §Session list). */
export function sessionState(state: unknown): SessionState {
  return state === "blank" || state === "running" || state === "idle" || state === "archived"
    ? state
    : "unknown";
}

/**
 * What a state dot says. `needs-input` is the interface's own derivation from a pending
 * request (protocol.md §Session list: it is not a protocol state); the others are the
 * protocol's states.
 */
export type DotState = "needs-input" | "working" | "idle" | "archived" | "blank";

export function dotState(state: SessionState, pendingRequest: boolean): DotState {
  if (pendingRequest) return "needs-input";
  if (state === "running") return "working";
  if (state === "archived") return "archived";
  if (state === "blank") return "blank";
  return "idle";
}

/** A session group: by project when the summary carries one, else by recency bucket. */
export interface SessionGroup {
  key: string;
  title: string;
  sessions: Array<{ id: string; title?: string; state?: string; lastActivity?: number }>;
}

/**
 * Group sessions. `project` is a protocol field when a deployment carries one; until it
 * does, the only grouping the interface may make is from what the summary already says
 * (recency), never a guess at a project.
 */
export function groupSessions(
  sessions: Array<{ id: string; title?: string; state?: string; lastActivity?: number; project?: string }>,
): SessionGroup[] {
  const byProject = new Map<string, SessionGroup>();
  for (const s of sessions) {
    const key = typeof s.project === "string" && s.project !== "" ? `project:${s.project}` : "recent";
    const group = byProject.get(key) ?? { key, title: key === "recent" ? t("surface.recent") : s.project!, sessions: [] };
    group.sessions.push(s);
    byProject.set(key, group);
  }
  return [...byProject.values()];
}

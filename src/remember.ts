// What the surface remembers across a reload: the session a reader had open, the view
// they were on for it, and the page they were looking at.
//
// A reload is a new connection (webui.md §A reload is not a logout: the cookie resumes the
// account). What the page itself was showing is the reader's view, not the harness's
// state: it lives here, in this tab, and is validated against the harness's session list
// before it is restored. A session the harness no longer lists is not reopened — the surface
// goes back to the empty state rather than guessing at a session that is gone.
//
// `sessionStorage` and not `localStorage`: the memory is the tab's own. A reload of the tab
// keeps it; a new tab starts fresh, because a second tab on the same session is a second
// connection of its own (ui-server.md §One tab is one connection) and a new tab opening a
// session nobody chose there would be the surface deciding for the reader.

const SESSION_KEY = "eutopia.session";
const VIEW_KEY = "eutopia.view";
const PAGE_KEY = "eutopia.page";

function read(key: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (typeof window === "undefined") return;
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    // no storage: the value lives for this page only
  }
}

/** The session id a reload should reopen, or null when the reader had none open. */
export function rememberedSession(): string | null {
  return read(SESSION_KEY);
}

export function rememberSession(session: string | null): void {
  write(SESSION_KEY, session);
}

/** The page a reader was on: `conversation`, `settings`, or a management page key. */
export function rememberedPage(): string | null {
  return read(PAGE_KEY);
}

export function rememberPage(page: string): void {
  write(PAGE_KEY, page === "conversation" ? null : page);
}

/** The view each session was left on, as a small map session id → view key. */
export function rememberedViews(): Record<string, string> {
  const raw = read(VIEW_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "string") out[k] = v;
      }
      return out;
    }
  } catch {
    // a corrupt record is no record
  }
  return {};
}

export function rememberViewFor(session: string, view: string): void {
  const views = rememberedViews();
  if (views[session] === view) return;
  views[session] = view;
  write(VIEW_KEY, JSON.stringify(views));
}

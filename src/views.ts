// The session's view ring: a view is a contribution of `conversation.view`
// (eutopia-ui-server/docs/reference/slots.md §The window around the conversation).
//
// A session remembers the view it was left on; the view tab bar is drawn only while two
// or more views are available, so a surface with one view shows no bar at all.

export interface ViewEntry {
  key: string;
  title: string;
}

/** Views available for a session, in registration order. */
export function viewRing(views: ViewEntry[]): ViewEntry[] {
  return views;
}

/** Whether the view tab bar is drawn: only while two or more views are available. */
export function showsViewBar(views: ViewEntry[]): boolean {
  return views.length >= 2;
}

/** The view a session shows: the one it was left on when it is still available, else the first. */
export function activeView(views: ViewEntry[], chosen: string | undefined): string {
  if (chosen !== undefined && views.some((v) => v.key === chosen)) return chosen;
  return views[0]?.key ?? "";
}

/** Remember a view per session. */
export type ViewMemory = Map<string, string>;

export function rememberView(memory: ViewMemory, session: string, view: string): void {
  memory.set(session, view);
}

export function viewOf(memory: ViewMemory, session: string): string | undefined {
  return memory.get(session);
}

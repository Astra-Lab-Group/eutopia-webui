// Paging a long conversation. The interface asks for earlier items with the cursor the last
// page carried; a `reset: true` reply means the history changed under it and the interface
// reloads from the start rather than stitching two versions together
// (docs/reference/webui.md §A long conversation is paged).

import { fold, toPage, type Item, type Page } from "./conversation.ts";

export interface Paged {
  conversation: Item[];
  /** The cursor to ask for the next (older) page with; null when there is nothing earlier. */
  cursor: string | null;
  hasMore: boolean;
}

/** A first page (attach or history) becomes the conversation's base. */
export function firstPage(page: Page): Paged {
  return {
    conversation: fold([], page.items).conversation,
    cursor: page.cursor ?? null,
    hasMore: page.has_more === true,
  };
}

/**
 * Prepend one older page to what is already shown. `reset: true` — compaction or a rewind
 * changed the history the cursor was taken against — replaces the conversation with the
 * page rather than merging the two.
 */
export function olderPage(paged: Paged, page: Page): Paged {
  if (page.reset === true) return firstPage(page);
  const older = fold([], page.items).conversation;
  return {
    conversation: [...older, ...paged.conversation],
    cursor: page.cursor ?? null,
    hasMore: page.has_more === true,
  };
}

/** Whether the interface should ask for another page. An empty page ends it. */
export function wantsMore(paged: Paged): boolean {
  return paged.hasMore && paged.cursor !== null;
}

// toPage is re-exported so callers converting a history reply use one shape.
export { toPage };

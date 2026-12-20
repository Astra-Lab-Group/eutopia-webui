// The slot renderer: a slot's contributions, each drawn by its own render.
//
// slots.md: a contribution fills one slot; it receives the slot's data and nothing else; a
// contribution that needs no behaviour has no render and is not drawn by itself. A slot
// nobody contributes to draws nothing.
//
// Written with createElement so the module is plain TypeScript (not JSX), the same way the
// other contract modules are testable under `node --test`.

import { createElement, Fragment, type ReactNode } from "react";
import { contributionsOf, type Contribution } from "./slots.ts";

export function SlotView<D>({ slot, data }: { slot: string; data: D }) {
  const items = contributionsOf(slot).filter((c) => typeof c.render === "function");
  if (items.length === 0) return null;
  return createElement(
    "div",
    { "data-slot": slot },
    items.map((c, i) => {
      const draw = (c as Contribution<D>).render as (data: D) => unknown;
      return createElement(
        Fragment,
        { key: c.key ?? `${slot}-${i}` },
        draw(data) as ReactNode,
      );
    }),
  );
}

// A keyed slot (e.g. `main`): one contribution per key, and a key is a whole view. The
// renderer asks for the contributions whose key matches the one it is drawing; another key
// is another page, not another entry in this one (slots.md §A page is a keyed entry of main).
export function KeyedSlotView<D>({ slot, slotKey, data }: { slot: string; slotKey: string; data: D }) {
  const item = contributionsOf(slot).find((c) => c.key === slotKey);
  if (!item || !item.render) return null;
  return createElement("div", { "data-slot": slot, "data-key": slotKey }, item.render(data) as ReactNode);
}

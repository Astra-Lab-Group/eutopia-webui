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
    title: "Settings",
    render: () => createElement(SettingsView) as ReactNode,
  });
}

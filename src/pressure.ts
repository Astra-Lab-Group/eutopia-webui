// The context reading, as data and as a view.
//
// protocol.md §Context pressure: the reading is computed by the deployment and answered by
// `session-pressure`; the interface shows a reading it was given and invents none. A
// deployment that answers nothing shows no context figure at all — no percentage, no
// placeholder, no dash: a figure with no source is a claim about the deployment that nobody
// made.
//
// This module carries no JSX so the reading can be asserted directly (`node --test`, which
// loads `.ts` and not `.tsx`).

import { createElement } from "react";

/** One reading, as the protocol defines it: every field it names, in the interface's names. */
export interface PressureReading {
  surfaceTokens: number;
  window: number;
  fraction: number;
  nextRequestEstimate: number;
}

/** A number that survived the wire, or NaN when what arrived is not one. */
function asNumber(v: unknown): number {
  // The wire writes a number as its digits (protocol.md §Transport), so a value arriving as
  // "1420" is the same 1420. What is not a number at all — a missing field, a boolean, an
  // object — is not one, and no reading is produced from it.
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() !== "") return Number(v);
  return NaN;
}

/**
 * A reading, or null when what arrived is not one. A window that is not positive is no window,
 * and no window means no reading: a fraction measured against a limit that is not there is
 * not a measurement of anything.
 */
export function readingOf(raw: unknown): PressureReading | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const surfaceTokens = asNumber(r.surfaceTokens ?? r["surface-tokens"]);
  const nextRequestEstimate = asNumber(r.nextRequestEstimate ?? r["next-request-estimate"]);
  const window = asNumber(r.window);
  const fraction = asNumber(r.fraction);
  if (!Number.isFinite(surfaceTokens) || !Number.isFinite(window) || !Number.isFinite(fraction)) {
    return null;
  }
  if (window <= 0) return null;
  return {
    surfaceTokens,
    window,
    fraction,
    nextRequestEstimate: Number.isFinite(nextRequestEstimate) ? nextRequestEstimate : surfaceTokens,
  };
}

/** The reading as a percentage of the window, to one decimal: what the status bar shows. */
export function pressurePercent(reading: PressureReading): number {
  return Math.round(reading.fraction * 1000) / 10;
}

/**
 * The context reading in the status bar (`conversation.status`, slots.md). It draws nothing
 * for no reading — the slot then holds nothing and occupies no space.
 */
export function PressureStatus({ reading }: { reading?: unknown }) {
  const r = readingOf(reading ?? null);
  if (!r) return null;
  return createElement(
    "span",
    {
      "data-slot": "conversation.status.pressure",
      "data-fraction": String(r.fraction),
      title: `${r.surfaceTokens} of ${r.window} tokens`,
    },
    `${pressurePercent(r)}% context`,
  );
}

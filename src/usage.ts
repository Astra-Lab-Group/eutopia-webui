// The session's usage totals, as data and as a view.
//
// protocol.md §Usage: the totals are sums over the record's `usage` entries — the provider's
// own counts, never an estimate. `cache-read` arrives only when a provider reported one; a
// surface that wants a hit rate divides the two it was given and shows nothing when it was
// given only one (protocol.md §Usage).
//
// Like `pressure.ts` this module carries no JSX so the reading can be asserted directly
// (`node --test` loads `.ts` and not `.tsx`).

import { createElement } from "react";

/** The totals a session's calls cost, as the providers counted. */
export interface UsageTotals {
  prompt: number;
  completion: number;
  /** Present only when a provider reported a prompt-cache read. */
  cacheRead?: number;
}

function asNumber(v: unknown): number {
  // The wire writes a number as its digits (protocol.md §Transport), so a value arriving as
  // "1420" is the same 1420. What is not a number at all is not one.
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() !== "") return Number(v);
  return NaN;
}

/**
 * The totals, or null when what arrived is not a set of totals.
 *
 * `cache-read` is read when present and left absent when not: a provider that never mentions
 * a prompt cache contributes no `cache-read`, and filling it in with zero would claim the
 * providers counted zero cached tokens — a different fact from their not counting them.
 */
export function usageOf(raw: unknown): UsageTotals | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const prompt = asNumber(r.prompt);
  const completion = asNumber(r.completion);
  if (!Number.isFinite(prompt) || !Number.isFinite(completion)) return null;
  const rawCache = r.cacheRead ?? r["cache-read"];
  const cacheRead = asNumber(rawCache);
  const totals: UsageTotals = { prompt, completion };
  if (rawCache !== undefined && rawCache !== null && Number.isFinite(cacheRead)) {
    totals.cacheRead = cacheRead;
  }
  return totals;
}

/**
 * The hit rate as a percentage, or null when there is no rate to show: a rate needs both
 * numbers, and one of them being absent is the provider being silent rather than the cache
 * being empty.
 */
export function hitRatePercent(totals: UsageTotals | null): number | null {
  if (!totals || totals.cacheRead === undefined || totals.prompt <= 0) return null;
  return Math.round((totals.cacheRead / totals.prompt) * 1000) / 10;
}

/**
 * The usage line in the status bar (`conversation.status`, slots.md). It shows the hit rate
 * when the providers reported a cache read, and the totals when they did not; a session with
 * no calls shows zeroes, which is the honest total of nothing.
 */
export function UsageStatus({ totals }: { totals?: unknown }) {
  const t = usageOf(totals ?? null);
  if (!t) return null;
  const rate = hitRatePercent(t);
  const title = t.cacheRead === undefined
    ? `${t.prompt} prompt, ${t.completion} completion tokens`
    : `${t.cacheRead} of ${t.prompt} prompt tokens from cache`;
  return createElement(
    "span",
    {
      "data-slot": "conversation.status.usage",
      "data-prompt": String(t.prompt),
      "data-completion": String(t.completion),
      ...(t.cacheRead === undefined ? {} : { "data-cache-read": String(t.cacheRead) }),
      title,
    },
    rate === null ? `${t.prompt}+${t.completion} tokens` : `${rate}% cached`,
  );
}

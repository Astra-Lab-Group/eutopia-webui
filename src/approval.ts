// The approval preset in force, as a status line (protocol.md §Approval, approval.md
// §Presets: "The surface may show which preset is in force").
//
// It is the deployment's property, so it is the same for every session — a reader is being
// told what will be asked of them in this deployment, not what will be asked in this
// conversation. A deployment that named none draws nothing: a preset nobody chose is not a
// figure to show, which is the same rule the other status figures follow.
//
// `presetOf` is the one place a wire answer becomes a name: `approvalPreset` in api.ts reads
// the answer through it, so the surface never parses the wire itself and there is no second
// reading that could disagree with the first. This module carries no JSX so it can be
// asserted directly (`node --test` loads `.ts` and not `.tsx`).

import { createElement } from "react";

/** The preset in force, read off the wire's `{ preset? }`; null when there is none. */
export function presetOf(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const preset = (raw as { preset?: unknown }).preset;
  return typeof preset === "string" && preset.length > 0 ? preset : null;
}

/**
 * The status line, or null when the deployment named no preset. PRESET arrives already read
 * off the wire — the caller is `approvalPreset`, which read it through `presetOf`.
 */
export function ApprovalStatus({ preset }: { preset?: string | null }) {
  if (!preset) return null;
  return createElement(
    "span",
    { "data-slot": "conversation.status.approval", "data-preset": preset },
    `approval ${preset}`,
  );
}

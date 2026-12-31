// The reasoning effort selector, as a component.
//
// protocol.md §Models: a model in the deployment's list carries its own description —
// provider, window, reasoning efforts, label. The efforts are the model's contract, so the
// control follows them rather than offering a fixed ladder: a model that names no efforts
// draws no control, because a selector of nothing offers no choice and a fixed ladder would
// be the interface inventing levels the model does not have.
//
// An empty selection means the deployment's own default. That is a real choice — it is what
// omission means to the deployment (protocol-host.scm: "reasoning is optional: omitted, the
// deployment [decides]") — so it is always offered, under its own name.

import { createElement } from "react";

import type { ModelEntry } from "./api.ts";
import { t } from "./i18n.ts";

/** What the selector is given, and what it hands back. */
export interface ReasoningEffortSelectProps {
  /** The model in force, or null when the deployment's default is. */
  model: ModelEntry | null;
  /** The effort chosen so far; empty is the deployment's default. */
  effort: string;
  /** Called with the chosen effort, or empty when the default is chosen again. */
  onChoose: (effort: string) => void;
}

/**
 * The reasoning efforts the model in force offers, or nothing when it offers none.
 *
 * A select with one option is not a choice; the default option is the floor, so the control
 * appears only when a model names at least one effort of its own.
 */
export function ReasoningEffortSelect({ model, effort, onChoose }: ReasoningEffortSelectProps) {
  const levels = model?.reasoning ?? [];
  if (levels.length === 0) return null;
  return createElement(
    "select",
    {
      "aria-label": t("composer.reasoningEffort"),
      title: t("composer.reasoningEffort"),
      className: "u-field-input u-composer-model-select",
      value: effort,
      onChange: (e: { target: { value: string } }) => onChoose(e.target.value),
    },
    createElement("option", { value: "" }, "default effort"),
    ...levels.map((level) => createElement("option", { key: level, value: level }, level)),
  );
}

// The staged settings form: edits are drafts until one Save writes them.
//
// docs/reference/webui.md §Settings show the deployment's configuration: the interface
// stages edits as drafts and writes them on one save, not as they are typed; an invalid
// draft blocks the save instead of being dropped; a save the harness did not accept keeps
// every draft; leaving the page discards them. The surface keeps no copy of a value — what
// it shows is the last `config/describe` answer.
//
// This module is the pure model: no React, no fetch. The view calls it and sends what it
// answers.

import { isCredentialField, type ConfigField } from "./config.ts";

export interface DraftState {
  /** The text the control renders. */
  text: string;
  /** Whether the draft differs from what the describe answered (and so would be written). */
  dirty: boolean;
  /** Whether the draft is a value the field accepts; an invalid draft blocks the save. */
  invalid: boolean;
  /** Whether a credential is set, per the describe answer (never a value). */
  present?: boolean;
}

export interface DraftPlan {
  /** Field key → the value a save would write. */
  writes: Array<{ key: string; value: string }>;
  /** True while any draft is not a value the field accepts. */
  invalid: boolean;
  /** True while at least one draft differs from the describe answer. */
  dirty: boolean;
}

function textOf(field: ConfigField): string {
  if (field.present !== undefined) return "";
  const v = field.value;
  if (v === undefined || v === null) return "";
  if (typeof v === "string") return v;
  return JSON.stringify(v);
}

/** A draft per field, seeded from the describe answer. */
export type Drafts = Map<string, string>;

export function seedDrafts(fields: ConfigField[]): Drafts {
  const out: Drafts = new Map();
  for (const f of fields) out.set(f.key, textOf(f));
  return out;
}

/** One field's state against its describe answer. */
export function draftState(field: ConfigField, draft: string | undefined): DraftState {
  const credential = isCredentialField(field.key);
  const initial = textOf(field);
  if (credential) {
    // A credential draft starts blank and is never pre-filled; a blank draft writes nothing.
    const text = draft ?? "";
    return { text, dirty: text !== "", invalid: false, present: field.present };
  }
  const text = draft ?? initial;
  return { text, dirty: text !== initial, invalid: false };
}

/**
 * What a save would write, and whether it may run.
 *
 * A draft equal to the describe answer writes nothing; a credential draft that is blank
 * writes nothing; any other draft writes its field. There is no value the interface itself
 * rejects today — validation is the harness's — but the shape leaves room for one: an
 * `invalid` field keeps the save blocked rather than being dropped.
 */
export function planDrafts(fields: ConfigField[], drafts: Drafts): DraftPlan {
  const writes: Array<{ key: string; value: string }> = [];
  let invalid = false;
  for (const field of fields) {
    const state = draftState(field, drafts.get(field.key));
    if (state.invalid) invalid = true;
    if (!state.dirty) continue;
    if (isCredentialField(field.key) && state.text === "") continue;
    writes.push({ key: field.key, value: state.text });
  }
  return { writes, invalid, dirty: writes.length > 0 };
}

/** Drop every draft: leaving the page discards them (the page is the unit of a save). */
export function discardDrafts(_drafts: Drafts, fields: ConfigField[]): Drafts {
  return seedDrafts(fields);
}

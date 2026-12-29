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

import { isCredentialField, type ConfigField, type FieldKind } from "./config.ts";

export interface DraftState {
  /** The text the control renders. */
  text: string;
  /** Whether the draft differs from what the describe answered (and so would be written). */
  dirty: boolean;
  /** Whether the draft is a value the field accepts; an invalid draft blocks the save. */
  invalid: boolean;
  /** Whether a credential is set, per the describe answer (never a value). */
  present?: boolean;
  /** What kind of control the field's component declared, or `text` when it declared none. */
  kind: FieldKind;
}

/** A boolean field's draft as the value it means: `true`/`false`, or `undefined` if neither. */
export function boolOf(text: string): boolean | undefined {
  const t = text.trim().toLowerCase();
  if (t === "true") return true;
  if (t === "false") return false;
  return undefined;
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

/**
 * One field's state against its describe answer.
 *
 * What the field accepts is what its component declared (configuration.md §What a field
 * accepts). A draft the declaration refuses keeps the save blocked: it is never dropped or
 * coerced, because a value the interface silently turned into something else is a value the
 * reader did not write.
 */
export function draftState(field: ConfigField, draft: string | undefined): DraftState {
  const kind: FieldKind = field.schema?.type ?? (isCredentialField(field.key) ? "credential" : "text");
  const initial = textOf(field);
  if (kind === "credential" || isCredentialField(field.key)) {
    // A credential draft starts blank and is never pre-filled; a blank draft writes nothing.
    const text = draft ?? "";
    return { text, dirty: text !== "", invalid: false, present: field.present, kind: "credential" };
  }
  const text = draft ?? initial;
  const dirty = text !== initial;
  // Only a draft the reader changed is judged: the value the describe answered is one the
  // deployment is already running with, whatever this interface thinks of its spelling.
  const invalid = dirty && !accepts(kind, text, field);
  return { text, dirty, invalid, kind };
}

/** Whether TEXT is a value KIND admits. A list is written as the document writes it. */
function accepts(kind: FieldKind, text: string, field: ConfigField): boolean {
  switch (kind) {
    case "number":
      return text.trim() !== "" && Number.isFinite(Number(text));
    case "boolean":
      return boolOf(text) !== undefined;
    case "select": {
      const choices = field.schema?.choices;
      // A choice with no stated values accepts nothing, and the surface offers none.
      return choices ? choices.includes(text) : false;
    }
    default:
      return true;
  }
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

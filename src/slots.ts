// The slot contract, as data. A slot is a named place: a name, a cardinality, a scope and a
// kind (never a widget). A contribution is data plus, where behaviour is needed, a module.
// The contract itself is eutopia-ui-server/docs/reference/slots.md; this file implements it.

export type Cardinality = "single" | "keyed" | "list" | "chain";
export type Scope = "root" | "session" | "session-maybe";
export type Kind = "page" | "view" | "form" | "action";

export interface SlotDeclaration {
  name: string;
  cardinality: Cardinality;
  scope: Scope;
  kind: Kind;
}

export interface Contribution<D = unknown> {
  slot: string;
  key?: string;
  kind: Kind;
  title?: string;
  /** The slot's data; the contribution receives it and nothing else. */
  data?: D;
  /** Draws the contribution. A contribution that needs no behaviour may omit it. */
  render?: (data: D) => unknown;
}

const declarations = new Map<string, SlotDeclaration>();
const contributions = new Map<string, Contribution[]>();

export function declareSlot(name: string, cardinality: Cardinality, scope: Scope, kind: Kind): void {
  if (declarations.has(name)) {
    throw new Error(`slot ${name} is already declared`);
  }
  declarations.set(name, { name, cardinality, scope, kind });
}

export function slots(): SlotDeclaration[] {
  return [...declarations.values()];
}

export function declareContribution<D>(contribution: Contribution<D>): () => void {
  const decl = declarations.get(contribution.slot);
  if (!decl) {
    // An undeclared slot is not a place: registering into it fails.
    throw new Error(`slot ${contribution.slot} is not declared`);
  }
  if (decl.cardinality === "single" && (contributions.get(decl.name)?.length ?? 0) > 0) {
    throw new Error(`slot ${decl.name} takes one contribution`);
  }
  const list = contributions.get(decl.name) ?? [];
  contributions.set(decl.name, [...list, contribution as Contribution]);
  return () => {
    contributions.set(
      decl.name,
      (contributions.get(decl.name) ?? []).filter((c) => c !== contribution),
    );
  };
}

export function contributionsOf(slot: string): Contribution[] {
  return contributions.get(slot) ?? [];
}

/** The places this interface declares. A new place is proposed in the contract first. */
export function declareSurface(): void {
  declareSlot("main", "keyed", "root", "page");
  declareSlot("sidebar.panellist", "list", "root", "action");
  declareSlot("sidebar.session", "list", "root", "view");
  declareSlot("conversation.message", "list", "session", "view");
  declareSlot("conversation.toolcall", "list", "session", "view");
  declareSlot("tool.call.toolview", "keyed", "session", "view");
  declareSlot("conversation.input", "single", "session", "form");
  declareSlot("conversation.input.activity", "single", "session", "view");
  declareSlot("conversation.request", "list", "session", "view");
  declareSlot("models.selector", "single", "root", "form");
  declareSlot("settings.section", "list", "root", "form");
  // The window around the conversation (slots.md §The window around the conversation).
  declareSlot("topbar.aux", "list", "root", "action");
  declareSlot("sidebar.rail.top", "list", "root", "action");
  declareSlot("sidebar.rail.bottom", "list", "root", "action");
  declareSlot("sidebar.right.tab", "keyed", "session-maybe", "view");
  declareSlot("conversation.view", "list", "session", "view");
  declareSlot("conversation.dock", "list", "session", "view");
  declareSlot("conversation.status", "list", "session", "view");
}

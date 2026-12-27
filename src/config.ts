// The deployment's configuration as a settings surface shows it
// (docs/reference/webui.md §Settings show the deployment's configuration).
//
// The contract: `config/describe` answers one entry per configured component; `config/set`
// changes one field of one component. A credential is described, never disclosed — the
// describe answer says "set"/"unset", and the surface shows that, never a value.

/**
 * What kind of value a field holds, as its component declares it
 * (configuration.md §What a field accepts).
 *
 * A component that declares no schema for a field leaves it `text`: the surface draws what
 * it can prove, and a text box accepts anything the harness then judges.
 */
export type FieldKind = "text" | "number" | "boolean" | "select" | "list" | "credential";

/** One declared attribute of a field: `(type number)`, `(choices (a b))`. */
export interface FieldSchema {
  type: FieldKind;
  /** The values a `select` admits, in the order the component stated them. */
  choices?: string[];
}

/** A field as the contract describes it. */
export interface ConfigField {
  key: string;
  /** The value for a non-credential field; undefined for a credential. */
  value?: unknown;
  /** For a credential: whether one is set. Absent for a non-credential field. */
  present?: boolean;
  /** What the component says the field is. Absent when it declared nothing. */
  schema?: FieldSchema;
}

export interface ConfigSection {
  id: string;
  fields: ConfigField[];
}

/** One component's configuration as `config/describe` answers it: entries of `(key value)`,
 * and the schema its component declares for its fields. */
export interface DescribedComponent {
  id: string;
  config: Array<Record<string, unknown>> | Record<string, unknown>;
  /** The component's declared field kinds: `{ window: { type: "number" }, … }`. */
  schema?: Record<string, unknown>;
}

/** The field names the harness treats as credentials (program.scm: credential-field?). */
const CREDENTIAL_KEYS = new Set([
  "credential",
  "secret",
  "token",
  "password",
  "api-key",
  "api_key",
  "auth-key",
]);

export function isCredentialField(key: string): boolean {
  return CREDENTIAL_KEYS.has(key);
}

function entries(config: DescribedComponent["config"]): Array<[string, unknown]> {
  if (Array.isArray(config)) {
    // an array of single-entry objects: [{ endpoint: "…" }, …]
    const out: Array<[string, unknown]> = [];
    for (const row of config) {
      if (row && typeof row === "object") {
        for (const [k, v] of Object.entries(row)) out.push([k, v]);
      }
    }
    return out;
  }
  if (config && typeof config === "object") return Object.entries(config);
  return [];
}

const KINDS = new Set(["text", "number", "boolean", "select", "list", "credential"]);

/**
 * One field's declared schema, read off the describe answer.
 *
 * A schema entry is `{ type, choices? }`; the answer is built that way by the harness
 * (program.scm §component-config). Anything the component did not state — or stated in a
 * shape this interface does not know — leaves the field undeclared, and it is drawn as
 * text. A schema is a statement about the field, so an unknown kind is not guessed at.
 */
function schemaOf(raw: unknown): FieldSchema | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const record = raw as Record<string, unknown>;
  const type = typeof record.type === "string" && KINDS.has(record.type)
    ? (record.type as FieldKind)
    : undefined;
  if (!type) return undefined;
  const choices = Array.isArray(record.choices)
    ? record.choices.map((c) => String(c))
    : undefined;
  return choices && choices.length > 0 ? { type, choices } : { type };
}

/** A component's schema as `field → its declared attributes`. */
function schemaFor(component: DescribedComponent): Record<string, FieldSchema> {
  const out: Record<string, FieldSchema> = {};
  const raw = component.schema;
  if (!raw || typeof raw !== "object") return out;
  for (const [key, value] of Object.entries(raw)) {
    const schema = schemaOf(value);
    if (schema) out[key] = schema;
  }
  return out;
}

/**
 * The describe answer, as the sections the settings surface shows. A credential carries
 * `present` and no `value`: the surface can say "set" and never pre-fill. Each field carries
 * what its component declared it to be, so the surface draws a control rather than a box.
 */
export function describeConfig(described: DescribedComponent[] | null): ConfigSection[] {
  if (!Array.isArray(described)) return [];
  return described.map((component) => {
    const schema = schemaFor(component);
    return {
      id: String(component.id),
      fields: entries(component.config).map(([key, raw]) => {
        const declared = schema[key];
        if (isCredentialField(key)) {
          // configuration.md §A secret is described, never disclosed. A field the contract
          // treats as a credential is drawn as one whatever its component declared: a kind
          // that would pre-fill it would be the disclosure the rule forbids.
          return {
            key,
            present: raw !== "unset" && raw !== "" && raw !== false && raw != null,
            schema: { type: "credential" },
          };
        }
        return { key, value: raw, schema: declared };
      }),
    };
  });
}

/** Only the sections, for a surface that lists them without fields. */
export function describeSections(described: DescribedComponent[] | null): ConfigSection[] {
  return describeConfig(described);
}

/** The credentials, as presence only: what a settings surface may show about one. */
export function credentialFields(
  described: DescribedComponent[] | null,
): Array<{ component: string; field: string; present: boolean }> {
  const out: Array<{ component: string; field: string; present: boolean }> = [];
  for (const section of describeConfig(described)) {
    for (const f of section.fields) {
      if (f.present !== undefined) {
        out.push({ component: section.id, field: f.key, present: f.present });
      }
    }
  }
  return out;
}

/**
 * The section a URL names, or `""` when it names none.
 *
 * webui.md §Settings: a section is addressable — the hash names it, so a link to a section
 * opens it. An empty hash, or one that is not a bare name, names nothing: the surface then
 * picks its own first section rather than pretending to know which one was meant.
 */
export function sectionFromHash(hash: string): string {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  return /^[A-Za-z0-9._-]+$/.test(raw) ? raw : "";
}

/** The hash that addresses section ID. */
export function hashForSection(id: string): string {
  return `#${id}`;
}

/** The `config/set` params for one field of one component: the contract's own names. */
export function fieldEditable(
  component: string,
  field: string,
  value: unknown,
): { component: string; field: string; value: unknown } {
  return { component, field, value };
}

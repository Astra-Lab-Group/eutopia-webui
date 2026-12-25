// The deployment's configuration as a settings surface shows it
// (docs/reference/webui.md §Settings show the deployment's configuration).
//
// The contract: `config/describe` answers one entry per configured component; `config/set`
// changes one field of one component. A credential is described, never disclosed — the
// describe answer says "set"/"unset", and the surface shows that, never a value.

/** A field as the contract describes it. */
export interface ConfigField {
  key: string;
  /** The value for a non-credential field; undefined for a credential. */
  value?: unknown;
  /** For a credential: whether one is set. Absent for a non-credential field. */
  present?: boolean;
}

export interface ConfigSection {
  id: string;
  fields: ConfigField[];
}

/** One component's configuration as `config/describe` answers it: entries of `(key value)`. */
export interface DescribedComponent {
  id: string;
  config: Array<Record<string, unknown>> | Record<string, unknown>;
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

/**
 * The describe answer, as the sections the settings surface shows. A credential carries
 * `present` and no `value`: the surface can say "set" and never pre-fill.
 */
export function describeConfig(described: DescribedComponent[] | null): ConfigSection[] {
  if (!Array.isArray(described)) return [];
  return described.map((component) => ({
    id: String(component.id),
    fields: entries(component.config).map(([key, raw]) =>
      isCredentialField(key)
        ? { key, present: raw !== "unset" && raw !== "" && raw !== false && raw != null }
        : { key, value: raw },
    ),
  }));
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

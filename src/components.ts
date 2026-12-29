// The components page's data: what the deployment configures, as the page lists it.
//
// protocol.md §Configuration: `config/describe` answers one entry per component — an id and
// the configuration that component is running with. The components page is a roster: it lists
// what the deployment configures and shows what each one is configured by. It does not edit:
// editing is the settings page's (webui.md §Settings show the deployment's configuration).
//
// Like the other data modules this one carries no JSX, so `node --test` loads it directly.

/** One component the deployment configures: its id and the fields it is configured by. */
export interface ComponentRow {
  id: string;
  fields: Array<{ key: string; value: unknown }>;
}

/** A field as `config/describe` answers it: a value, or a credential's presence. */
function fieldOf(key: string, raw: unknown): { key: string; value: unknown } {
  // A credential answers a presence, not a value (configuration.md §A secret is described,
  // never disclosed): the page shows that one is set, and never pre-fills it.
  const CREDENTIAL = new Set(["credential", "secret", "token", "password", "api-key", "api_key", "auth-key"]);
  if (CREDENTIAL.has(key)) {
    const set = raw !== "unset" && raw !== "" && raw !== false && raw != null;
    return { key, value: set ? "set" : "unset" };
  }
  return { key, value: raw };
}

function entriesOf(config: unknown): Array<[string, unknown]> {
  if (Array.isArray(config)) {
    // an array of single-entry objects: [{ endpoint: "…" }, …]
    const out: Array<[string, unknown]> = [];
    for (const row of config) {
      if (row && typeof row === "object") {
        for (const [k, v] of Object.entries(row as Record<string, unknown>)) out.push([k, v]);
      }
    }
    return out;
  }
  if (config && typeof config === "object") return Object.entries(config as Record<string, unknown>);
  return [];
}

/** The describe answer as the roster the components page lists. */
export function componentsOf(described: unknown): ComponentRow[] {
  const list = Array.isArray(described)
    ? described
    : described && typeof described === "object" && Array.isArray((described as { components?: unknown }).components)
      ? (described as { components: unknown[] }).components
      : null;
  if (!list) return [];
  const out: ComponentRow[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const r = entry as Record<string, unknown>;
    if (typeof r.id !== "string" || r.id === "") continue;
    out.push({
      id: r.id,
      fields: entriesOf(r.config).map(([k, v]) => fieldOf(k, v)),
    });
  }
  return out;
}

/** Whether the roster has anything to show. */
export function hasComponents(rows: ComponentRow[]): boolean {
  return rows.length > 0;
}

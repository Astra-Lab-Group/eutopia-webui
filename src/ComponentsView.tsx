// The components page: the roster of what the deployment configures.
//
// webui.md §A management page is a key of `main`: the components page reads `config/describe`
// and lists the components the deployment configures — the same answer the settings page
// reads, shown as a roster rather than a form. Editing belongs to the settings page; this
// page shows what each component is configured by.

import { useCallback, useEffect, useState } from "react";
import { configDescribe } from "./api";
import { componentsOf, type ComponentRow } from "./components";

function FieldList({ row }: { row: ComponentRow }) {
  if (row.fields.length === 0) {
    return <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-small)" }}>No configuration fields.</div>;
  }
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "var(--space-xs)" }}>
      {row.fields.map((f) => (
        <li key={f.key} style={{ display: "flex", gap: "var(--space-sm)", fontSize: "var(--font-size-small)" }}>
          <span style={{ minWidth: "10rem", color: "var(--color-text-muted)" }}>{f.key}</span>
          <span data-field={f.key}>
            {typeof f.value === "string" ? f.value : JSON.stringify(f.value)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ComponentsView() {
  const [described, setDescribed] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setDescribed(await configDescribe());
      setError(null);
    } catch (e: unknown) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = componentsOf(described);

  return (
    <div data-page="components" style={{ padding: "var(--space-lg)", overflow: "auto" }}>
      <h2 style={{ fontSize: "var(--font-size-h3)", fontWeight: 600, margin: 0 }}>Components</h2>
      {error && <div style={{ color: "var(--color-error)" }}>{error}</div>}
      {!error && rows.length === 0 && (
        <div style={{ color: "var(--color-text-muted)" }}>
          This deployment configures no component to show.
        </div>
      )}
      {rows.length > 0 && (
        <div data-slot="components.list" style={{ display: "grid", gap: "var(--space-md)", marginTop: "var(--space-md)" }}>
          {rows.map((row) => (
            <section
              key={row.id}
              data-component={row.id}
              style={{ border: "1px solid var(--color-border)", borderRadius: "var(--radius-md)", padding: "var(--space-md)" }}
            >
              <h3 style={{ fontSize: "var(--font-size-body)", fontWeight: 600, margin: 0, marginBottom: "var(--space-sm)" }}>
                {row.id}
              </h3>
              <FieldList row={row} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

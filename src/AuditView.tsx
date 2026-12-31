// The audit view: what the record holds that a reader would verify.
//
// session.md §Compaction: "An operation needing the full history — an audit, a rewind — reads
// every record, not the projection." The audit view reads the same `session-trajectory` page
// the trajectory ledger shows, narrowed to the facts a reader checks: operations that were
// refused, what was compacted away, what the calls cost, and state components recorded under
// their own namespace.

import { useCallback, useEffect, useState } from "react";
import { trajectory } from "./api";
import { auditCounts, auditOf } from "./audit";
import { t, useLanguage } from "./i18n.ts";

export function AuditView({ session }: { session: string | null }) {
  useLanguage();
  const [entries, setEntries] = useState<Awaited<ReturnType<typeof trajectory>>>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!session) {
      setEntries(null);
      return;
    }
    setLoading(true);
    try {
      setEntries(await trajectory(session));
      setError(null);
    } catch (e: unknown) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const findings = auditOf(entries?.items ?? []);
  const counts = auditCounts(findings);

  return (
    <div data-view="audit" style={{ flex: 1, overflow: "auto", padding: "var(--space-lg)" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "var(--space-sm)", marginBottom: "var(--space-sm)" }}>
        <h2 style={{ fontSize: "var(--font-size-h3)", fontWeight: 600, margin: 0 }}>{t("page.audit")}</h2>
        {findings.length > 0 && (
          <span data-slot="audit.counts" style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-small)" }}>
            {Object.entries(counts).map(([k, n]) => `${k} ×${n}`).join(" · ")}
          </span>
        )}
        <button type="button" className="u-btn-secondary" data-action="audit-refresh" onClick={() => void load()}>
          {t("page.refresh")}
        </button>
      </div>
      {error && <div role="alert" style={{ color: "var(--color-error)" }}>{error}</div>}
      {!error && !loading && findings.length === 0 && (
        <div style={{ color: "var(--color-text-muted)" }}>
          {t("audit.empty")}
        </div>
      )}
      {findings.length > 0 && (
        <ol data-slot="audit.findings" style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "var(--space-xs)" }}>
          {findings.map((f) => (
            <li
              key={f.entryId}
              data-finding={f.kind}
              data-entry-id={f.entryId}
              style={{
                display: "grid",
                gridTemplateColumns: "11rem 9rem 1fr",
                gap: "var(--space-sm)",
                padding: "var(--space-xs) var(--space-sm)",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-sm)",
                fontSize: "var(--font-size-small)",
              }}
            >
              <span style={{ color: "var(--color-text-muted)" }}>{new Date(f.time * 1000).toISOString().slice(11, 19)}</span>
              <span data-field="kind" style={{ fontFamily: "var(--font-family-mono)" }}>{f.kind}</span>
              <span data-field="summary">{f.summary}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

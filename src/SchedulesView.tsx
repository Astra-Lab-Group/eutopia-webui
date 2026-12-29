// The scheduled jobs page: the schedules the deployment declares.
//
// webui.md §A management page is a key of `main`: the page reads `schedule-list`
// (protocol.md §Schedules) and lists each schedule by when it is due and the work it starts.
// A schedule knows when, not what — it carries the work's names and no procedure — so the
// page shows what the deployment declared, not what has run. It shows; it does not run or
// edit: a schedule is a value in the composition.

import { useCallback, useEffect, useState } from "react";
import { scheduleList } from "./api";
import { schedulesOf, whenText } from "./schedules";

export function SchedulesView() {
  const [roster, setRoster] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRoster(await scheduleList());
      setError(null);
    } catch (e: unknown) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const schedules = schedulesOf(roster)?.items ?? [];

  return (
    <div data-page="schedules" style={{ padding: "var(--space-lg)", overflow: "auto" }}>
      <h2 style={{ fontSize: "var(--font-size-h3)", fontWeight: 600, margin: 0 }}>Scheduled jobs</h2>
      {error && <div role="alert" style={{ color: "var(--color-error)" }}>{error}</div>}
      {!error && schedules.length === 0 && (
        <div style={{ color: "var(--color-text-muted)" }}>
          This deployment declares no scheduled job.
        </div>
      )}
      {schedules.length > 0 && (
        <ul data-slot="schedules.list" style={{ listStyle: "none", padding: 0, margin: "var(--space-md) 0 0", display: "grid", gap: "var(--space-sm)" }}>
          {schedules.map((s, i) => (
            <li
              key={`${s.kind}-${s.when}-${i}`}
              data-schedule={s.kind}
              data-when={s.when}
              style={{ border: "1px solid var(--color-border)", borderRadius: "var(--radius-md)", padding: "var(--space-md)" }}
            >
              <div style={{ display: "flex", alignItems: "baseline", gap: "var(--space-sm)" }}>
                <span style={{ fontFamily: "var(--font-family-mono)", fontSize: "var(--font-size-small)" }}>
                  {whenText(s)}
                </span>
              </div>
              {s.work.length > 0 && (
                <div data-field="work" style={{ marginTop: "var(--space-xs)", fontSize: "var(--font-size-small)" }}>
                  {s.work.join(", ")}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// The MCP page: the servers the deployment declares.
//
// webui.md §A management page is a key of `main`: the MCP page reads `mcp-servers` and lists
// each server by the name its tools are namespaced under, with its transport, what it offers,
// and whether it is connected. Declared and connected are two different facts and the page
// says which is which rather than folding them together. It shows; it does not connect or
// edit — a connection is a value in the composition.

import { useCallback, useEffect, useState } from "react";
import { mcpServers } from "./api";
import { mcpServersOf } from "./mcp";
import { t, useLanguage } from "./i18n.ts";

export function McpView() {
  useLanguage();
  const [roster, setRoster] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRoster(await mcpServers());
      setError(null);
    } catch (e: unknown) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const servers = mcpServersOf(roster)?.items ?? [];

  return (
    <div data-page="mcp" style={{ padding: "var(--space-lg)", overflow: "auto" }}>
      <h2 style={{ fontSize: "var(--font-size-h3)", fontWeight: 600, margin: 0 }}>MCP</h2>
      {error && <div role="alert" style={{ color: "var(--color-error)" }}>{error}</div>}
      {!error && roster === null && (
        <div role="status" style={{ color: "var(--color-text-muted)" }}>{t("mcp.loading")}</div>
      )}
      {!error && roster !== null && servers.length === 0 && (
        <div style={{ color: "var(--color-text-muted)" }}>
          {t("mcp.none")}
        </div>
      )}
      {servers.length > 0 && (
        <ul data-slot="mcp.list" style={{ listStyle: "none", padding: 0, margin: "var(--space-md) 0 0", display: "grid", gap: "var(--space-sm)" }}>
          {servers.map((s) => (
            <li
              key={s.name}
              data-server={s.name}
              data-transport={s.transport}
              data-connected={s.connected ? "true" : "false"}
              style={{ border: "1px solid var(--color-border)", borderRadius: "var(--radius-md)", padding: "var(--space-md)" }}
            >
              <div style={{ display: "flex", alignItems: "baseline", gap: "var(--space-sm)" }}>
                <span style={{ fontWeight: 600 }}>{s.name}</span>
                <span style={{ fontFamily: "var(--font-family-mono)", fontSize: "var(--font-size-small)", color: "var(--color-text-muted)" }}>
                  {s.transport}
                </span>
                {/* declared and connected are different facts: the page says which this is */}
                <span data-field="connected" style={{ fontSize: "var(--font-size-small)", color: s.connected ? "var(--color-text)" : "var(--color-text-muted)" }}>
                  {s.connected ? t("mcp.connected") : t("mcp.notConnected")}
                </span>
              </div>
              {s.url && (
                <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-small)", overflowWrap: "anywhere" }}>
                  {s.url}
                </div>
              )}
              {s.tools.length > 0 && (
                <div data-field="tools" style={{ marginTop: "var(--space-xs)", fontSize: "var(--font-size-small)" }}>
                  {s.tools.join(", ")}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

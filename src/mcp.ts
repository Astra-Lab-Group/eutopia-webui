// The MCP page's data: the servers the deployment declares.
//
// protocol.md §MCP servers: `mcp-servers` answers the MCP servers the deployment declares,
// each with the name its tools are namespaced under, its transport, where it is, what it
// offers, and whether it is registered against the registry right now.
//
// Declared and connected are two different facts: a server the deployment names but whose
// connect has not run is one this deployment has not reached, not one it lacks. The page
// says which is which rather than folding them together.
//
// Like the other data modules this one carries no JSX, so `node --test` loads it directly.

import { boolean } from "./wire.ts";

/** One MCP server the deployment declares. */
export interface McpServer {
  name: string;
  transport: string;
  url?: string;
  tools: string[];
  resources: string[];
  connected: boolean;
}

/** The servers the deployment declares. */
export interface McpServers {
  items: McpServer[];
}

function names(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((t): t is string => typeof t === "string" && t !== "");
}

function serverOf(raw: unknown): McpServer | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.name !== "string" || r.name === "") return null;
  if (typeof r.transport !== "string" || r.transport === "") return null;
  return {
    name: r.name,
    transport: r.transport,
    ...(typeof r.url === "string" && r.url !== "" ? { url: r.url } : {}),
    tools: names(r.tools),
    resources: names(r.resources),
    connected: boolean(r.connected),
  };
}

/** The roster, or null when what arrived is not an mcp-servers answer. */
export function mcpServersOf(raw: unknown): McpServers | null {
  if (!raw || typeof raw !== "object") return null;
  const list = (raw as { items?: unknown }).items;
  if (!Array.isArray(list)) return null;
  const out: McpServer[] = [];
  for (const entry of list) {
    const server = serverOf(entry);
    if (server) out.push(server);
  }
  return { items: out };
}

// A small MCP server (streamable HTTP, JSON answers, no sessions needed), enough for any MCP client:
// initialize, ping, tools/list, tools/call. Each attempt has its own endpoint; the runner decides what the
// tools are and what they do.

export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

export type Tool = { name: string; description: string; inputSchema: Record<string, unknown> };
export type ToolResult = { text: string; isError?: boolean; image?: { data: string; mimeType: string } };

export type McpHandlers = {
  serverName: string;
  instructions?: string;
  tools: () => Tool[];
  call: (name: string, args: Record<string, unknown>) => Promise<ToolResult>;
};

type RpcMessage = { jsonrpc: "2.0"; id?: string | number | null; method?: string; params?: any };

const rpcError = (id: RpcMessage["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function answer(msg: RpcMessage, h: McpHandlers): Promise<object | null> {
  if (msg.id === undefined || msg.id === null) return null; // a notification: nothing to send back
  switch (msg.method) {
    case "initialize": {
      const asked = msg.params?.protocolVersion;
      return {
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: h.serverName, version: "0.1.0" },
          ...(h.instructions ? { instructions: h.instructions } : {}),
        },
      };
    }
    case "ping":
      return { jsonrpc: "2.0", id: msg.id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id: msg.id, result: { tools: h.tools() } };
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      const args = (msg.params?.arguments ?? {}) as Record<string, unknown>;
      const res = await h.call(name, args);
      const content: object[] = [{ type: "text", text: res.text }];
      if (res.image) content.push({ type: "image", data: res.image.data, mimeType: res.image.mimeType });
      return { jsonrpc: "2.0", id: msg.id, result: { content, isError: Boolean(res.isError) } };
    }
    default:
      return rpcError(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

// Handles one HTTP request to an attempt's MCP endpoint, after the caller checked the token.
export async function handleMcp(method: string, body: string, h: McpHandlers): Promise<{ status: number; body?: string; headers?: Record<string, string> }> {
  // No server-to-client stream: clients fall back to plain request/response.
  if (method === "GET") return { status: 405, headers: { Allow: "POST, DELETE" } };
  if (method === "DELETE") return { status: 200 };
  if (method !== "POST") return { status: 405, headers: { Allow: "POST" } };
  let parsed: RpcMessage | RpcMessage[];
  try {
    parsed = JSON.parse(body);
  } catch {
    return { status: 400, body: JSON.stringify(rpcError(null, -32700, "Parse error")), headers: { "Content-Type": "application/json" } };
  }
  const list = Array.isArray(parsed) ? parsed : [parsed];
  const out = (await Promise.all(list.map((m) => answer(m, h)))).filter(Boolean);
  if (out.length === 0) return { status: 202 };
  return { status: 200, body: JSON.stringify(Array.isArray(parsed) ? out : out[0]), headers: { "Content-Type": "application/json" } };
}

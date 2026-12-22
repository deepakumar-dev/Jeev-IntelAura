// ==========================================
// JEEV INTELAURA - API CONFIGURATION
// ==========================================

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3001";

// ==========================================
// COMMON API REQUEST FUNCTION
// ==========================================

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,

    credentials: "include",

    headers: {
      ...(options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),

      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error || "Something went wrong. Please try again."
    );
  }

  return data as T;
}

// ==========================================
// BACKEND CONNECTION TEST
// ==========================================

export async function checkBackend() {
  return apiRequest("/");
}

// ==========================================
// MCP INTEGRATION API
// ==========================================

export type MCPTransport = "streamable-http" | "sse";

export interface MCPServerConfig {
  id: number;
  name: string;
  url: string;
  transport: MCPTransport;
  hasToken: boolean;
  status?: "connected" | "disconnected";
  toolCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface MCPToolInfo {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export async function getMcpServers() {
  return apiRequest<{ success: boolean; servers: MCPServerConfig[] }>("/api/mcp/servers");
}

export async function addMcpServer(input: {
  name: string;
  url: string;
  transport: MCPTransport;
  token?: string;
}) {
  return apiRequest<{ success: boolean; server: MCPServerConfig }>("/api/mcp/servers", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateMcpServer(
  id: number,
  input: Partial<{ name: string; url: string; transport: MCPTransport; token: string }>
) {
  return apiRequest<{ success: boolean; server: MCPServerConfig }>(`/api/mcp/servers/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function connectMcpServer(id: number) {
  return apiRequest<{ success: boolean; status: string; tools: MCPToolInfo[] }>(
    `/api/mcp/servers/${id}/connect`,
    { method: "POST", body: JSON.stringify({}) }
  );
}

export async function getMcpTools(id: number) {
  return apiRequest<{ success: boolean; tools: MCPToolInfo[] }>(`/api/mcp/servers/${id}/tools`);
}

export async function callMcpTool(
  id: number,
  toolName: string,
  args: Record<string, unknown>,
  approved: boolean
) {
  return apiRequest<{ success: boolean; result: unknown }>(
    `/api/mcp/servers/${id}/tools/${encodeURIComponent(toolName)}`,
    {
      method: "POST",
      body: JSON.stringify({ arguments: args, approved }),
    }
  );
}

export async function disconnectMcpServer(id: number) {
  return apiRequest<{ success: boolean; status: string }>(`/api/mcp/servers/${id}/disconnect`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function deleteMcpServer(id: number) {
  return apiRequest<{ success: boolean }>("/api/mcp/servers/" + id, { method: "DELETE" });
}

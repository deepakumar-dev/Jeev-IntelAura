import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft, Blocks, Calculator, CalendarDays, CheckCircle2, ChevronRight,
  Code2, Compass, Database, FileText, FolderOpen, GitBranch, Globe2, HardDrive,
  Mail, MessageSquare, Plus, Presentation, RefreshCw, Search, ShieldCheck, Trash2,
  Unplug, X, Zap, Cloud, Users, Workflow, PanelsTopLeft,
} from "lucide-react";
import { API_BASE_URL, apiRequest } from "../lib/api";
import "./Tools.css";

type McpServer = { id: number; name: string; url: string; transport: "streamable-http" | "sse"; hasToken: boolean; createdAt?: string };
type McpTool = { name: string; description: string; inputSchema: Record<string, unknown> };
type Tab = "discover" | "built-in" | "connected" | "custom";
type PendingExecution = { server: McpServer; tool: McpTool };

type Integration = { name: string; detail: string; category: string; icon: typeof Mail; color: string; provider: string; permissions: string[]; auth: "oauth" | "mcp" | "local"; status: string };

const integrations: Integration[] = [
  { name: "Gmail", detail: "Search and read email through Google OAuth. This integration is read-only; sending and modifying messages are not enabled.", category: "Email", icon: Mail, color: "coral", provider: "Google", permissions: ["View email messages", "Search your mailbox (read-only)"], auth: "oauth", status: "Google OAuth available · read-only mailbox access" },
  { name: "Google Calendar", detail: "Search and read events from your connected calendar.", category: "Calendar", icon: CalendarDays, color: "blue", provider: "Google", permissions: ["View calendar events", "Search event details (read-only)"], auth: "oauth", status: "Connect Google" },
  { name: "Google Drive", detail: "Search and list files in your Drive with read-only access. Open files in Google Drive to view their contents.", category: "Storage", icon: HardDrive, color: "green", provider: "Google", permissions: ["List files and metadata", "Search file names (read-only)"], auth: "oauth", status: "Google OAuth available · read-only file listing" },
  { name: "Google Contacts", detail: "Find people and contact details from your address book.", category: "Contacts", icon: Users, color: "blue", provider: "Google", permissions: ["View contacts", "Search names and contact details"], auth: "oauth", status: "Google OAuth setup required" },
  { name: "Outlook Mail", detail: "Search recent Outlook messages and read their previews.", category: "Email", icon: Mail, color: "blue", provider: "Microsoft", permissions: ["Read mail previews", "Search messages (read-only)"], auth: "oauth", status: "Connect Microsoft" },
  { name: "Outlook Calendar", detail: "View recent events from your connected Outlook calendar.", category: "Calendar", icon: CalendarDays, color: "blue", provider: "Microsoft", permissions: ["View calendar events (read-only)"], auth: "oauth", status: "Connect Microsoft" },
  { name: "OneDrive", detail: "Search OneDrive file names and open matching files in Microsoft 365.", category: "Storage", icon: Cloud, color: "blue", provider: "Microsoft", permissions: ["Search file names and metadata (read-only)"], auth: "oauth", status: "Connect Microsoft" },
  { name: "Microsoft Teams", detail: "Search team conversations and prepare messages.", category: "Communication", icon: MessageSquare, color: "violet", provider: "Microsoft", permissions: ["Read permitted messages", "Search channels", "Send messages after approval"], auth: "oauth", status: "Microsoft OAuth setup required" },
  { name: "GitHub", detail: "Search issues and pull requests across repositories you can access.", category: "Development", icon: GitBranch, color: "silver", provider: "GitHub", permissions: ["Search issues and pull requests (read-only)"], auth: "oauth", status: "Connect with OAuth or a personal access token" },
  { name: "GitLab", detail: "Search issues across projects you can access.", category: "Development", icon: GitBranch, color: "coral", provider: "GitLab", permissions: ["Search project issues (read-only)"], auth: "oauth", status: "Connect with OAuth or a personal access token" },
  { name: "Bitbucket", detail: "List repositories your connected account can access.", category: "Development", icon: GitBranch, color: "blue", provider: "Bitbucket", permissions: ["List repository names and metadata (read-only)"], auth: "oauth", status: "Connect Bitbucket" },
  { name: "Slack", detail: "Search recent messages in channels available to your connected account.", category: "Communication", icon: MessageSquare, color: "pink", provider: "Slack", permissions: ["Read recent messages in accessible channels (read-only)"], auth: "oauth", status: "Connect Slack" },
  { name: "Discord", detail: "Search and interact with authorised Discord servers.", category: "Communication", icon: MessageSquare, color: "violet", provider: "Discord", permissions: ["Read authorised servers", "Read messages", "Send messages after approval"], auth: "oauth", status: "Discord OAuth setup required" },
  { name: "Notion", detail: "Search pages shared with your connected Notion integration.", category: "Productivity", icon: Blocks, color: "silver", provider: "Notion", permissions: ["Search shared pages (read-only)"], auth: "oauth", status: "Connect Notion" },
  { name: "Trello", detail: "Review boards, cards, checklists and project progress.", category: "Productivity", icon: PanelsTopLeft, color: "blue", provider: "Atlassian", permissions: ["Read boards and cards", "Create or move cards after approval"], auth: "oauth", status: "Trello OAuth setup required" },
  { name: "Asana", detail: "Search tasks in a workspace available to your connected account.", category: "Productivity", icon: CheckCircle2, color: "coral", provider: "Asana", permissions: ["Search tasks (read-only)"], auth: "oauth", status: "Connect Asana" },
  { name: "Dropbox", detail: "Search Dropbox file names and folder paths.", category: "Storage", icon: HardDrive, color: "blue", provider: "Dropbox", permissions: ["Search file metadata (read-only)"], auth: "oauth", status: "Connect Dropbox" },
  { name: "Box", detail: "Search file names and metadata in your connected Box account.", category: "Storage", icon: HardDrive, color: "blue", provider: "Box", permissions: ["Search file metadata (read-only)"], auth: "oauth", status: "Connect Box" },
  { name: "Zapier", detail: "Connect thousands of services through approved Zapier workflows.", category: "Automation", icon: Workflow, color: "coral", provider: "Zapier", permissions: ["Run selected Zaps", "Pass only approved input data"], auth: "oauth", status: "Zapier integration setup required" },
  { name: "n8n", detail: "Trigger your own automation workflows with controlled inputs.", category: "Automation", icon: Workflow, color: "pink", provider: "n8n", permissions: ["Trigger selected workflows", "Pass only approved input data"], auth: "mcp", status: "Connect through MCP or webhook" },
  { name: "PostgreSQL", detail: "Query an authorised database with read/write permissions defined by you.", category: "Databases", icon: Database, color: "blue", provider: "Database", permissions: ["Run approved queries", "Database credentials remain server-side"], auth: "mcp", status: "Connect through a trusted MCP server" },
  { name: "MySQL", detail: "Explore tables and query your authorised MySQL database.", category: "Databases", icon: Database, color: "blue", provider: "Database", permissions: ["Run approved queries", "Database credentials remain server-side"], auth: "mcp", status: "Connect through a trusted MCP server" },
  { name: "Local computer", detail: "Work with selected local folders through a separately installed companion.", category: "Computer", icon: FolderOpen, color: "silver", provider: "IntelAura Companion", permissions: ["Choose folders explicitly", "Read/write access is configurable", "No silent desktop access"], auth: "local", status: "Local companion planned" },
  { name: "Linear", detail: "Search issues in your connected Linear workspace.", category: "Productivity", icon: CheckCircle2, color: "violet", provider: "Linear", permissions: ["Search issues (read-only)"], auth: "oauth", status: "Connect Linear" },
  { name: "Jira", detail: "Search issues on your connected Atlassian site.", category: "Productivity", icon: PanelsTopLeft, color: "blue", provider: "Atlassian", permissions: ["Search Jira issues (read-only)"], auth: "oauth", status: "Connect Atlassian" },
  { name: "Figma", detail: "Find design files and inspect shared design resources.", category: "Development", icon: PanelsTopLeft, color: "pink", provider: "Figma", permissions: ["Read shared files", "Search design projects"], auth: "oauth", status: "Figma OAuth setup required" },
  { name: "Airtable", detail: "Search records in the first accessible base and tables your account can read.", category: "Databases", icon: Database, color: "green", provider: "Airtable", permissions: ["Read accessible records (read-only)"], auth: "oauth", status: "Connect Airtable" },
  { name: "Salesforce", detail: "Search accessible CRM accounts, contacts, leads and opportunities.", category: "Productivity", icon: Users, color: "blue", provider: "Salesforce", permissions: ["Search CRM records (read-only)"], auth: "oauth", status: "Connect Salesforce" },
  { name: "HubSpot", detail: "Search contacts in your connected HubSpot account.", category: "Productivity", icon: Users, color: "coral", provider: "HubSpot", permissions: ["Search contacts (read-only)"], auth: "oauth", status: "Connect HubSpot" },
  { name: "Google Docs", detail: "Find and work with documents through Google Drive permissions.", category: "Storage", icon: FileText, color: "blue", provider: "Google", permissions: ["Read selected documents", "Create or edit after approval"], auth: "oauth", status: "Google OAuth setup required" },
  { name: "Google Sheets", detail: "Read and update spreadsheet data through Google Drive permissions.", category: "Storage", icon: Database, color: "green", provider: "Google", permissions: ["Read selected spreadsheets", "Write after approval"], auth: "oauth", status: "Google OAuth setup required" },
];
// These entries have a real account connection and a read action wired into Chat.
// Other catalogue entries stay visible as Coming soon until their data path exists.
const activeIntegrationNames = new Set([
  "Gmail", "Google Calendar", "Google Drive", "Google Contacts", "Outlook Mail", "Outlook Calendar", "OneDrive",
  "GitHub", "GitLab", "Bitbucket", "Slack", "Notion", "Asana", "Dropbox", "Box", "Linear", "Jira",
  "Airtable", "Salesforce", "HubSpot"
]);
const integrationCategories = ["All", "Email", "Calendar", "Storage", "Contacts", "Communication", "Development", "Productivity", "Automation", "Databases", "Computer"];


const builtIns = [
  { name: "Calculator", detail: "Evaluate basic arithmetic expressions locally in this page.", icon: Calculator, state: "ready", action: "calculator" },
  { name: "File analysis", detail: "Analyse PDF, DOCX, CSV, text, images and code in Chat.", icon: FileText, state: "ready", action: "files" },
  { name: "Conversation workspace", detail: "Use your saved conversations and chat history.", icon: MessageSquare, state: "ready", action: "chat" },
  { name: "Live web search", detail: "Search current websites using Gemini Google Search grounding. Search results and source links are returned in Chat.", icon: Globe2, state: "ready", action: "web" },
  { name: "Deep research", detail: "Run source-grounded research with broader coverage, comparisons, findings and source links.", icon: Search, state: "ready", action: "deep" },
  { name: "Code Assistant", detail: "Build, debug, review, explain code and draft tests with optional user-selected source files.", icon: Code2, state: "ready", action: "code" },
  { name: "Image generation", detail: "Coming soon. Image generation is not available yet.", icon: FileText, state: "planned", action: "image" },
  { name: "Video generation", detail: "Coming soon. Video generation is not available yet.", icon: Presentation, state: "planned", action: "video" },
  { name: "Document analysis", detail: "Attach supported documents to Chat for AI analysis.", icon: FileText, state: "ready", action: "documents" },
  { name: "Browser automation", detail: "Interactive website control is not enabled in this version. Live web search and source-link navigation are available above.", icon: Compass, state: "planned", action: "" },
  { name: "Python sandbox", detail: "Isolated code execution is planned; no code runs on this page.", icon: Code2, state: "planned", action: "" },
  { name: "Local computer access", detail: "Requires a separately installed local companion and explicit folder permissions.", icon: FolderOpen, state: "planned", action: "" },
  { name: "Presentation creator", detail: "Plan slide structure, write slide content, speaker notes and presentation outlines in Chat.", icon: Presentation, state: "ready", action: "presentation" },
  { name: "Document studio", detail: "Dedicated document-generation workflows are planned.", icon: FileText, state: "planned", action: "" },
];

type GoogleStatus = { connected: boolean; email: string | null; connectedAt: string | null; gmailConnected: boolean; driveConnected: boolean; calendarConnected: boolean; contactsConnected: boolean };
type GmailMessage = { id: string; threadId?: string; from: string; subject: string; date: string; snippet: string };
type DriveFile = { id: string; name: string; mimeType: string; modifiedTime?: string; webViewLink?: string; size?: string };
type OAuthProviderStatus = { id: string; label: string; configured: boolean; tokenConnectAvailable?: boolean; connected: boolean; accountLabel: string | null; requiredEnv: string[] };

const integrationProviderIds: Record<string, string> = {
  "Outlook Mail": "microsoft", "Outlook Calendar": "microsoft", OneDrive: "microsoft", "Microsoft Teams": "microsoft",
  GitHub: "github", GitLab: "gitlab", Bitbucket: "bitbucket", Slack: "slack", Discord: "discord", Notion: "notion",
  Trello: "atlassian", Jira: "atlassian", Asana: "asana", Dropbox: "dropbox", Linear: "linear",
  Figma: "figma", Airtable: "airtable", Box: "box", Salesforce: "salesforce", HubSpot: "hubspot", Zapier: "zapier"
};

export default function Tools() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>("discover");
  const [servers, setServers] = useState<McpServer[]>([]);
  const [tools, setTools] = useState<Record<number, McpTool[]>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [serverName, setServerName] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [transport, setTransport] = useState<"streamable-http" | "sse">("streamable-http");
  const [token, setToken] = useState("");
  const [calculatorInput, setCalculatorInput] = useState("12 * (8 + 4)");
  const [calculatorResult, setCalculatorResult] = useState("");
  const [search, setSearch] = useState("");
  const [pendingExecution, setPendingExecution] = useState<PendingExecution | null>(null);
  const [executionArguments, setExecutionArguments] = useState("{}");
  const [executionBusy, setExecutionBusy] = useState(false);
  const [executionResult, setExecutionResult] = useState<string>("");
  const [category, setCategory] = useState("All");
  const [selectedIntegration, setSelectedIntegration] = useState<Integration | null>(null);
  const [googleStatus, setGoogleStatus] = useState<GoogleStatus>({ connected: false, email: null, connectedAt: null, gmailConnected: false, driveConnected: false, calendarConnected: false, contactsConnected: false });
  const [gmailMessages, setGmailMessages] = useState<GmailMessage[]>([]);
  const [gmailLoading, setGmailLoading] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [driveSearch, setDriveSearch] = useState("");
  const [driveLoading, setDriveLoading] = useState(false);
  const [providerConnections, setProviderConnections] = useState<Record<string, OAuthProviderStatus>>({});
  const [providerToken, setProviderToken] = useState("");

  const loadServers = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const result = await apiRequest<{ success: boolean; servers: McpServer[] }>("/api/mcp/servers");
      setServers(result.servers || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load MCP servers."); }
    finally { setBusy(false); }
  }, []);

  const loadGoogleStatus = useCallback(async () => {
    try {
      const result = await apiRequest<{ success: boolean } & GoogleStatus>("/api/integrations/google/status");
      setGoogleStatus({ connected: Boolean(result.connected), email: result.email, connectedAt: result.connectedAt, gmailConnected: Boolean(result.gmailConnected), driveConnected: Boolean(result.driveConnected), calendarConnected: Boolean(result.calendarConnected), contactsConnected: Boolean(result.contactsConnected) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not check Google connection.");
    }
  }, []);

  const loadProviderConnections = useCallback(async () => {
    try {
      const result = await apiRequest<{ success: boolean; providers: OAuthProviderStatus[] }>("/api/integrations/providers");
      setProviderConnections(Object.fromEntries((result.providers || []).map((provider) => [provider.id, provider])));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load app connections.");
    }
  }, []);

  const loadGmailMessages = useCallback(async () => {
    setGmailLoading(true);
    setError("");
    try {
      const result = await apiRequest<{ success: boolean; messages: GmailMessage[] }>("/api/integrations/gmail/messages?maxResults=10");
      setGmailMessages(result.messages || []);
    } catch (e) {
      setGmailMessages([]);
      setError(e instanceof Error ? e.message : "Could not load Gmail messages.");
    } finally {
      setGmailLoading(false);
    }
  }, []);

  const loadDriveFiles = useCallback(async () => {
    setDriveLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({ q: driveSearch.trim(), maxResults: "30" });
      const result = await apiRequest<{ success: boolean; files: DriveFile[] }>(`/api/integrations/drive/files?${query}`);
      setDriveFiles(result.files || []);
    } catch (e) {
      setDriveFiles([]);
      setError(e instanceof Error ? e.message : "Could not load Google Drive files.");
    } finally {
      setDriveLoading(false);
    }
  }, [driveSearch]);

  useEffect(() => {
    void loadServers();
    void loadGoogleStatus();
    void loadProviderConnections();
  }, [loadServers, loadGoogleStatus, loadProviderConnections]);

  useEffect(() => {
    const requestedTab = searchParams.get("tab");
    if (requestedTab === "custom") setTab("custom");
    const providerId = searchParams.get("connect");
    const providerName = searchParams.get("provider");
    const providerStatus = searchParams.get("status");
    if (providerId) {
      const matchingIntegration = integrations.find((item) => item.name.toLowerCase() === providerId.toLowerCase());
      if (matchingIntegration) setSelectedIntegration(matchingIntegration);
    }
    if (providerStatus === "connected") setNotice(`${providerName || "App"} connected successfully. You can now search supported data from Chat.`);
    else if (providerStatus === "cancelled") setNotice(`${providerName || "App"} sign-in was cancelled. No connection was added.`);
    else if (providerStatus === "error") setError("Provider sign-in could not finish. Check the backend logs and OAuth callback settings, then try again.");
    if (!providerId && !providerStatus && requestedTab !== "custom") return;
    setSearchParams((current) => {
      current.delete("connect");
      current.delete("provider");
      current.delete("status");
      current.delete("tab");
      return current;
    }, { replace: true });
  }, [searchParams, setSearchParams]);

  const visibleIntegrations = useMemo(() => integrations.filter((item) => (category === "All" || item.category === category) && `${item.name} ${item.detail} ${item.category} ${item.provider}`.toLowerCase().includes(search.toLowerCase())), [search, category]);
  const visibleBuiltIns = useMemo(() => builtIns.filter((item) => `${item.name} ${item.detail}`.toLowerCase().includes(search.toLowerCase())), [search]);
  const discoveredToolCount = Object.values(tools).reduce((total, serverTools) => total + serverTools.length, 0);

  const reviewToolExecution = (server: McpServer, tool: McpTool) => {
    setExecutionResult("");
    setExecutionArguments("{}");
    setPendingExecution({ server, tool });
  };

  const executeApprovedTool = async () => {
    if (!pendingExecution) return;
    let parsedArguments: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(executionArguments || "{}");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Arguments must be a JSON object.");
      }
      parsedArguments = parsed as Record<string, unknown>;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invalid JSON arguments.");
      return;
    }

    setExecutionBusy(true);
    setError("");
    setExecutionResult("");
    try {
      const response = await apiRequest<{ success: boolean; result: unknown }>(
        `/api/mcp/servers/${pendingExecution.server.id}/tools/${encodeURIComponent(pendingExecution.tool.name)}`,
        { method: "POST", body: JSON.stringify({ arguments: parsedArguments, approved: true }) }
      );
      setExecutionResult(JSON.stringify(response.result ?? response, null, 2));
      setNotice(`Tool “${pendingExecution.tool.name}” completed.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "MCP tool execution failed.");
    } finally {
      setExecutionBusy(false);
      setPendingExecution(null);
    }
  };

  const addServer = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await apiRequest("/api/mcp/servers", { method: "POST", body: JSON.stringify({ name: serverName, url: serverUrl, transport, token }) });
      setServerName(""); setServerUrl(""); setToken(""); setFormOpen(false); setNotice("MCP server configuration saved."); await loadServers();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save MCP server."); }
    finally { setBusy(false); }
  };

  const connectServer = async (server: McpServer) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await apiRequest<{ tools: McpTool[] }>(`/api/mcp/servers/${server.id}/connect`, { method: "POST", body: JSON.stringify({}) });
      setTools((current) => ({ ...current, [server.id]: result.tools || [] }));
      setNotice(`${server.name} connected for this check. Discovered ${result.tools?.length || 0} tool(s).`);
    } catch (e) { setError(e instanceof Error ? e.message : `Could not connect to ${server.name}.`); }
    finally { setBusy(false); }
  };

  const discoverTools = async (server: McpServer) => {
    setBusy(true); setError("");
    try {
      const result = await apiRequest<{ tools: McpTool[] }>(`/api/mcp/servers/${server.id}/tools`);
      setTools((current) => ({ ...current, [server.id]: result.tools || [] }));
      setNotice(`Found ${result.tools?.length || 0} tool(s) on ${server.name}.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Tool discovery failed."); }
    finally { setBusy(false); }
  };

  const removeServer = async (server: McpServer) => {
    if (!window.confirm(`Remove MCP server “${server.name}”?`)) return;
    setBusy(true); setError("");
    try { await apiRequest(`/api/mcp/servers/${server.id}`, { method: "DELETE" }); setTools((current) => { const next = { ...current }; delete next[server.id]; return next; }); await loadServers(); setNotice(`${server.name} removed.`); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not remove server."); }
    finally { setBusy(false); }
  };

  const evaluateCalculator = () => {
    if (!/^[\d\s()+\-*/%.]+$/.test(calculatorInput)) { setCalculatorResult("Only basic arithmetic is supported."); return; }
    try {
      const value = Function(`"use strict"; return (${calculatorInput})`)();
      setCalculatorResult(Number.isFinite(value) ? String(value) : "Result is not finite.");
    } catch { setCalculatorResult("Check the expression and try again."); }
  };

  const connectGoogle = () => {
    window.location.assign(`${API_BASE_URL}/api/integrations/google/connect`);
  };

  const connectIntegration = (integration: Integration) => {
    setSelectedIntegration(null);
    setError("");
    if (!activeIntegrationNames.has(integration.name) && integration.auth !== "mcp") {
      setNotice(`${integration.name} is coming soon. Its account and data connection will be added in a later release.`);
      return;
    }
    if (integration.name === "Gmail" || integration.name === "Google Drive" || integration.provider === "Google") {
      if (getIntegrationStatus(integration).connected) {
        void disconnectGoogle();
      } else {
        connectGoogle();
      }
      return;
    }
    if (integration.auth === "mcp") {
      setTab("custom");
      setFormOpen(true);
      return;
    }
    const providerId = integrationProviderIds[integration.name];
    const providerStatus = providerId ? providerConnections[providerId] : undefined;
    if (!providerId || !providerStatus) {
      setSelectedIntegration(integration);
      return;
    }
    if (!providerStatus.configured) {
      setSelectedIntegration(integration);
      return;
    }
    if (providerStatus.connected) {
      if (!window.confirm(`Disconnect ${integration.provider} from this IntelAura account?`)) return;
      void (async () => {
        try {
          await apiRequest(`/api/integrations/providers/${providerId}`, { method: "DELETE" });
          setNotice(`${integration.provider} account disconnected.`);
          await loadProviderConnections();
        } catch (e) {
          setError(e instanceof Error ? e.message : "Unable to disconnect provider.");
        }
      })();
      return;
    }
    window.location.assign(`${API_BASE_URL}/api/integrations/providers/${providerId}/connect`);
  };

  const connectWithProviderToken = async () => {
    if (!selectedIntegration) return;
    const providerId = integrationProviderIds[selectedIntegration.name];
    if (!providerId || !providerToken.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await apiRequest<{ success: boolean; accountLabel: string | null }>(`/api/integrations/providers/${providerId}/token`, {
        method: "POST", body: JSON.stringify({ token: providerToken.trim() })
      });
      setSelectedIntegration(null); setProviderToken("");
      setNotice(`${selectedIntegration.provider} connected${result.accountLabel ? ` as ${result.accountLabel}` : ""}. Search supported data in Chat.`);
      await loadProviderConnections();
    } catch (e) {
      setError(e instanceof Error ? e.message : `Unable to connect ${selectedIntegration.provider}.`);
    } finally { setBusy(false); }
  };

  const disconnectGoogle = async () => {
    if (!window.confirm("Disconnect your Google account from Jeev IntelAura?")) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest("/api/integrations/google", { method: "DELETE" });
      setGoogleStatus({ connected: false, email: null, connectedAt: null, gmailConnected: false, driveConnected: false, calendarConnected: false, contactsConnected: false });
      setGmailMessages([]);
      setDriveFiles([]);
      setNotice("Google account disconnected.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not disconnect Google account.");
    } finally {
      setBusy(false);
    }
  };

  const getIntegrationStatus = (item: Integration) => {
    if (item.name === "Gmail") return { connected: googleStatus.gmailConnected, configured: true, account: googleStatus.email, providerId: "google" };
    if (item.name === "Google Drive") return { connected: googleStatus.driveConnected, configured: true, account: googleStatus.email, providerId: "google" };
    if (item.name === "Google Calendar") return { connected: googleStatus.calendarConnected, configured: true, account: googleStatus.email, providerId: "google" };
    if (item.name === "Google Contacts") return { connected: googleStatus.contactsConnected, configured: true, account: googleStatus.email, providerId: "google" };
    if (item.name === "Google Docs" || item.name === "Google Sheets") return { connected: googleStatus.driveConnected, configured: true, account: googleStatus.email, providerId: "google" };
    if (item.provider === "Google") return { connected: false, configured: true, account: null, providerId: "google" };
    const providerId = integrationProviderIds[item.name];
    const status = providerId ? providerConnections[providerId] : undefined;
    return { connected: Boolean(status?.connected), configured: Boolean(status?.configured), tokenConnectAvailable: Boolean(status?.tokenConnectAvailable), account: status?.accountLabel || null, providerId };
  };

  return <div className="tool-marketplace">
    <header className="tm-topbar"><Link to="/chat" className="tm-back"><ArrowLeft size={17}/> Back to Chat</Link><div className="tm-brand"><span className="tm-brand-mark"><Zap size={19}/></span><div><b>Jeev Space IntelAura</b><small>Universal Tool Ecosystem</small></div></div><span className="tm-secure"><ShieldCheck size={15}/> Permission-first</span></header>
    <main className="tm-main">
      <section className="tm-hero"><div><span className="tm-eyebrow">INTELAURA TOOL MARKETPLACE</span><h1>Connect your world.<br/><em>Extend your intelligence.</em></h1><p>Bring built-in capabilities, connected apps, your computer and custom MCP servers into one permission-aware workspace.</p></div><div className="tm-hero-orb"><Blocks size={54}/><i/><i/></div></section>
      <div className="tm-stats"><div><strong>{builtIns.filter(x=>x.state==="ready").length}</strong><span>Built-in tools ready</span></div><div><strong>{servers.length}</strong><span>Saved MCP servers</span></div><div><strong>{integrations.length}</strong><span>App integrations catalogued</span></div><div><strong>Per action</strong><span>Permission model</span></div></div>
      <section className="tm-registry-panel">
        <div><span className="tm-eyebrow">UNIVERSAL TOOL REGISTRY</span><h2>One directory for every capability</h2><p>Registry snapshot · Native tools, app catalogue and discovered MCP tools are grouped in one workspace.</p></div>
        <div className="tm-registry-counts"><span><b>{builtIns.length}</b> Native entries</span><span><b>{integrations.length}</b> App entries</span><span><b>{discoveredToolCount}</b> MCP tools discovered</span></div>
      </section>
      <nav className="tm-tabs">{([ ["discover","Discover"],["built-in","Built-in tools"],["connected","Connected apps"],["custom","Custom MCP"] ] as [Tab,string][]).map(([id,label])=><button key={id} className={tab===id?"active":""} onClick={()=>setTab(id)}>{label}{id==="custom"&&servers.length>0?<span>{servers.length}</span>:null}</button>)}</nav>
      {(tab==="discover"||tab==="built-in"||tab==="connected")&&<div className="tm-toolbar"><div><h2>{tab==="discover"?"Explore tools":tab==="built-in"?"Native IntelAura tools":"External app connections"}</h2><p>{tab==="connected"?"Connected app accounts and token connections will appear here.":"Choose a capability and see exactly what is available today."}</p></div><label className="tm-search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search tools and apps"/></label></div>}
      {error&&<div className="tm-alert error">{error}<button onClick={()=>setError("")}><X size={15}/></button></div>}{notice&&<div className="tm-alert success">{notice}<button onClick={()=>setNotice("")}><X size={15}/></button></div>}
      {(tab==="discover"||tab==="built-in")&&<><div className="tm-section-heading"><span>BUILT FOR YOUR WORKFLOW</span><small>Native capabilities</small></div><div className="tm-grid">{visibleBuiltIns.map(item=>{const Icon=item.icon;return <article className="tm-card" key={item.name}><div className={`tm-card-icon ${item.state}`}><Icon size={21}/></div><div className="tm-card-title"><h3>{item.name}</h3><span className={`tm-badge ${item.state}`}>{item.state==="ready"?"Ready":item.state==="setup"?"Setup required":item.action==="image"||item.action==="video"?"Coming soon":"Planned"}</span></div><p>{item.detail}</p>{item.action==="calculator"?<div className="tm-calculator"><input value={calculatorInput} onChange={e=>setCalculatorInput(e.target.value)} aria-label="Calculator expression"/><button onClick={evaluateCalculator}>Calculate</button>{calculatorResult&&<strong>{calculatorResult}</strong>}</div>:item.action==="files"||item.action==="documents"?<Link className="tm-card-action" to="/chat?upload=1">Open file analysis <ChevronRight size={15}/></Link>:item.action==="chat"?<Link className="tm-card-action" to="/chat">Open workspace <ChevronRight size={15}/></Link>:item.action==="web"?<Link className="tm-card-action" to="/chat?mode=web">Start live web search <ChevronRight size={15}/></Link>:item.action==="deep"?<Link className="tm-card-action" to="/chat?mode=deep">Start deep research <ChevronRight size={15}/></Link>:item.action==="presentation"?<Link className="tm-card-action" to="/chat?tool=presentation">Create a presentation <ChevronRight size={15}/></Link>:item.action==="code"?<Link className="tm-card-action" to="/code">Open coding workspace <ChevronRight size={15}/></Link>:item.action==="image"||item.action==="video"?<Link className="tm-card-action" to={item.action==="image"?"/image":"/video"}>Coming soon <ChevronRight size={15}/></Link>:<span className="tm-card-muted">Not connected yet</span>}</article>})}</div></>}
      {(tab==="discover"||tab==="connected")&&<><div className="tm-section-heading tm-gap"><span>INTEGRATION DIRECTORY</span><small>{activeIntegrationNames.size} working connectors · {integrations.length-activeIntegrationNames.size} coming soon</small></div><div className="tm-category-strip">{integrationCategories.map(item=><button key={item} className={category===item?"active":""} onClick={()=>setCategory(item)}>{item}</button>)}</div><div className="tm-grid">{visibleIntegrations.filter((item)=>tab!=="connected"||getIntegrationStatus(item).connected).map(item=>{const Icon=item.icon;const connection=getIntegrationStatus(item);const supported=activeIntegrationNames.has(item.name)||item.auth==="mcp";const canConnect=supported&&(connection.configured||connection.tokenConnectAvailable||item.auth==="mcp");const comingSoon=!supported||(!connection.connected&&!canConnect);return <article className="tm-card tm-integration-card" key={item.name}><div className={`tm-card-icon ${item.color}`}>{<Icon size={21}/>}</div><div className="tm-card-title"><h3>{item.name}</h3><span className={`tm-badge ${connection.connected&&supported?"ready":canConnect?"setup":"planned"}`}>{connection.connected&&supported?"Connected":item.auth==="mcp"?"MCP setup":connection.tokenConnectAvailable?"Connect with token":canConnect?"Connect available":"Coming soon"}</span></div><p>{comingSoon?"This connector is not enabled in this release. We’ll add it after its account connection and data actions are ready.":item.detail}</p><span className="tm-card-muted">{item.provider} · {connection.connected&&supported?connection.account||"Connected":canConnect?"Ready to connect":item.auth==="mcp"?"Add a trusted MCP server":"Not available yet"}</span>{comingSoon?<button className="tm-card-action tm-disabled" disabled>Coming soon</button>:<button className="tm-card-action tm-connect-review" onClick={()=>setSelectedIntegration(item)}>{connection.connected?"Manage connection":item.auth==="mcp"?"Set up MCP server":"Connect account"} <ChevronRight size={15}/></button>}{canConnect&&!connection.connected&&<button type="button" className="tm-card-plus" aria-label={`Connect ${item.name}`} title={`Connect ${item.name}`} onClick={()=>connectIntegration(item)}><Plus size={15}/></button>}</article>})}</div>{visibleIntegrations.filter((item)=>tab!=="connected"||getIntegrationStatus(item).connected).length===0&&<div className="tm-empty">No connected apps yet. Connect a working provider from Discover.</div>}</>}
      {(tab==="discover"||tab==="custom")&&<section className="tm-mcp-section"><div className="tm-mcp-heading"><div><span className="tm-eyebrow">DEVELOPER EXTENSIONS</span><h2>Custom MCP servers</h2><p>Connect compatible MCP servers to discover and use their tools. Your server credentials are stored by your authenticated backend.</p></div><button className="tm-primary" onClick={()=>setFormOpen(v=>!v)}><Plus size={17}/> Add server</button></div>
        {formOpen&&<form className="tm-server-form" onSubmit={addServer}><label>Server name<input required minLength={2} maxLength={60} value={serverName} onChange={e=>setServerName(e.target.value)} placeholder="e.g. My Research MCP"/></label><label>Server endpoint URL<input required type="url" value={serverUrl} onChange={e=>setServerUrl(e.target.value)} placeholder="https://your-server.example/mcp"/></label><div className="tm-form-row"><label>Transport<select value={transport} onChange={e=>setTransport(e.target.value as typeof transport)}><option value="streamable-http">Streamable HTTP</option><option value="sse">Legacy SSE</option></select></label><label>Bearer token (optional)<input type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} placeholder="Paste server token"/></label></div><div className="tm-form-actions"><span>Only add endpoints you trust. Tool calls can access data or perform actions.</span><button type="button" className="tm-secondary" onClick={()=>setFormOpen(false)}>Cancel</button><button className="tm-primary" disabled={busy}>Save server</button></div></form>}
        <div className="tm-server-list"><div className="tm-list-head"><h3>Your server configurations</h3><button onClick={()=>void loadServers()} disabled={busy}><RefreshCw size={15}/> Refresh</button></div>{busy&&servers.length===0?<p className="tm-empty">Loading your saved MCP servers…</p>:servers.length===0?<div className="tm-empty"><Unplug size={27}/><b>No custom servers added</b><span>Add a trusted MCP endpoint to discover its tools. You can explore the built-in tools above without an MCP server.</span></div>:servers.map(server=><article className="tm-server" key={server.id}><div className="tm-server-symbol"><Database size={20}/></div><div className="tm-server-info"><b>{server.name}</b><span>{server.url}</span><small>{server.transport==="sse"?"Legacy SSE":"Streamable HTTP"} · {server.hasToken?"Bearer token saved":"No token"}</small><div className="tm-tools-list">{(tools[server.id]||[]).map(tool=><details key={tool.name}><summary>{tool.name}</summary><p>{tool.description||"No description provided by this MCP server."}</p><pre>{JSON.stringify(tool.inputSchema,null,2)}</pre><button className="tm-run-tool" onClick={()=>reviewToolExecution(server,tool)} disabled={busy || executionBusy}>Review &amp; run tool</button></details>)}</div></div><div className="tm-server-actions"><button onClick={()=>void connectServer(server)} disabled={busy}><Zap size={14}/> Connect & discover</button><button onClick={()=>void discoverTools(server)} disabled={busy}>Refresh tools</button><button className="danger" onClick={()=>void removeServer(server)} disabled={busy}><Trash2 size={14}/></button></div></article>)}</div>
      </section>}
      <section className="tm-google-panel">
        <div className="tm-google-heading">
          <div className="tm-card-icon coral"><Mail size={21}/></div>
          <div>
            <span className="tm-eyebrow">GOOGLE READ-ONLY INTEGRATION</span>
            <h2>Gmail</h2>
            <p>{googleStatus.gmailConnected ? `Connected as ${googleStatus.email || "your Google account"} · read-only` : "Grant Gmail read-only access to connect this integration."}</p>
          </div>
        </div>
        <div className="tm-google-actions">
          {googleStatus.gmailConnected ? (
            <>
              <button className="tm-primary" onClick={() => void loadGmailMessages()} disabled={gmailLoading}>{gmailLoading ? "Loading…" : "Load Gmail messages"}</button>
              <button className="tm-secondary" onClick={() => void disconnectGoogle()} disabled={busy}>Disconnect</button>
            </>
          ) : (
            <button className="tm-primary" onClick={connectGoogle}>Connect Google</button>
          )}
        </div>
        {gmailMessages.length > 0 && (
          <div className="tm-gmail-list">
            {gmailMessages.map((message) => (
              <article key={message.id}>
                <div><strong>{message.subject || "(No subject)"}</strong><small>{message.date}</small></div>
                <span>{message.from}</span>
                <p>{message.snippet}</p>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="tm-google-panel tm-drive-panel">
        <div className="tm-google-heading">
          <div className="tm-card-icon green"><HardDrive size={21}/></div>
          <div>
            <span className="tm-eyebrow">GOOGLE DRIVE · READ ONLY</span>
            <h2>Drive files</h2>
            <p>{googleStatus.driveConnected ? `Connected as ${googleStatus.email || "your Google account"}` : "Grant read-only Google Drive access to search file names and metadata."}</p>
          </div>
        </div>
        <div className="tm-google-actions">
          {googleStatus.driveConnected ? (
            <>
              <button className="tm-primary" onClick={() => void loadDriveFiles()} disabled={driveLoading}>{driveLoading ? "Loading…" : "Search Drive files"}</button>
              <button className="tm-secondary" onClick={() => void disconnectGoogle()} disabled={busy}>Disconnect Google</button>
            </>
          ) : (
            <button className="tm-primary" onClick={connectGoogle}>Connect Google Drive</button>
          )}
        </div>
        {googleStatus.driveConnected && <form className="tm-drive-search" onSubmit={(event) => { event.preventDefault(); void loadDriveFiles(); }}>
          <Search size={16}/><input value={driveSearch} onChange={(event) => setDriveSearch(event.target.value)} placeholder="Search file names" aria-label="Search Google Drive file names"/><button type="submit" disabled={driveLoading}>{driveLoading ? "Searching…" : "Search"}</button>
        </form>}
        {googleStatus.driveConnected && !driveLoading && driveFiles.length === 0 && <p className="tm-drive-empty">No files loaded yet. Search Drive to list your recent files.</p>}
        {driveFiles.length > 0 && <div className="tm-drive-list">
          {driveFiles.map((file) => <article key={file.id}>
            <div className="tm-drive-file-icon"><FileText size={17}/></div>
            <div className="tm-drive-file-copy"><strong>{file.name}</strong><small>{file.mimeType}{file.modifiedTime ? ` · Updated ${new Date(file.modifiedTime).toLocaleDateString()}` : ""}</small></div>
            {file.webViewLink && <a href={file.webViewLink} target="_blank" rel="noreferrer">Open in Drive <ChevronRight size={14}/></a>}
          </article>)}
        </div>}
      </section>
      {selectedIntegration && <div className="tm-modal-backdrop" role="presentation" onMouseDown={(event)=>{if(event.target===event.currentTarget)setSelectedIntegration(null);}}><section className="tm-approval-modal tm-integration-modal" role="dialog" aria-modal="true" aria-labelledby="tm-integration-title"><button className="tm-modal-close" onClick={()=>setSelectedIntegration(null)} aria-label="Close"><X size={18}/></button><span className="tm-eyebrow">INTEGRATION</span><h2 id="tm-integration-title">Connect {selectedIntegration.name}</h2><p>{selectedIntegration.detail}</p><div className="tm-integration-meta"><span>Provider <b>{selectedIntegration.provider}</b></span><span>Category <b>{selectedIntegration.category}</b></span><span>Status <b>{getIntegrationStatus(selectedIntegration).connected ? `Connected · ${getIntegrationStatus(selectedIntegration).account || selectedIntegration.provider}` : getIntegrationStatus(selectedIntegration).configured ? "Ready to connect" : getIntegrationStatus(selectedIntegration).tokenConnectAvailable ? "Connect with token" : "Setup required"}</b></span></div>{selectedIntegration.name !== "Gmail" && <><h3>Requested capabilities</h3><ul className="tm-permission-list">{selectedIntegration.permissions.map(permission=><li key={permission}><ShieldCheck size={15}/>{permission}</li>)}</ul></>}
        {getIntegrationStatus(selectedIntegration).connected ? (
          <div className="tm-setup-note"><b>{selectedIntegration.provider} authorization is connected</b><span>Connected. Search supported app data in Chat by naming the app and what you want to find. Some providers need an MCP server for actions beyond search.</span></div>
        ) : (
          <div className="tm-setup-note"><b>{getIntegrationStatus(selectedIntegration).tokenConnectAvailable ? "Connect with your personal access token" : getIntegrationStatus(selectedIntegration).configured ? "Provider connection available" : "Server administrator setup needed"}</b><span>{getIntegrationStatus(selectedIntegration).tokenConnectAvailable ? `Create a ${selectedIntegration.provider} token with read access to your projects and issues. IntelAura validates it and stores it encrypted for your account; it is never shared with other users.` : getIntegrationStatus(selectedIntegration).configured ? `Choose Connect ${selectedIntegration.provider} to sign in and grant the requested access.` : `${selectedIntegration.status}. A server administrator must configure ${getIntegrationStatus(selectedIntegration).providerId ? providerConnections[getIntegrationStatus(selectedIntegration).providerId!]?.requiredEnv.join(" and ") : "the provider OAuth app"} and register the callback ${API_BASE_URL}/api/integrations/providers/callback.`}</span></div>
        )}
        {getIntegrationStatus(selectedIntegration).tokenConnectAvailable && !getIntegrationStatus(selectedIntegration).connected && <><a className="tm-provider-token-link" href={selectedIntegration.name === "GitLab" ? "https://gitlab.com/-/user_settings/personal_access_tokens" : "https://github.com/settings/personal-access-tokens"} target="_blank" rel="noreferrer">Create a {selectedIntegration.provider} personal access token ↗</a><label className="tm-provider-token-field">Personal access token<input type="password" autoComplete="off" value={providerToken} onChange={(event)=>setProviderToken(event.target.value)} placeholder={`Paste your ${selectedIntegration.provider} token`} /></label></>}
        <div className="tm-approval-actions"><button className="tm-secondary" onClick={()=>setSelectedIntegration(null)}>Close</button>{getIntegrationStatus(selectedIntegration).connected || getIntegrationStatus(selectedIntegration).configured || selectedIntegration.auth === "mcp" || getIntegrationStatus(selectedIntegration).tokenConnectAvailable ? <button className="tm-primary" disabled={busy || (getIntegrationStatus(selectedIntegration).tokenConnectAvailable && !getIntegrationStatus(selectedIntegration).configured && !providerToken.trim())} onClick={()=>getIntegrationStatus(selectedIntegration).tokenConnectAvailable && !getIntegrationStatus(selectedIntegration).configured ? void connectWithProviderToken() : connectIntegration(selectedIntegration)}>{getIntegrationStatus(selectedIntegration).connected ? "Disconnect" : selectedIntegration.auth === "mcp" ? "Open MCP setup" : getIntegrationStatus(selectedIntegration).tokenConnectAvailable && !getIntegrationStatus(selectedIntegration).configured ? (busy ? "Connecting…" : "Connect account") : `Connect ${selectedIntegration.provider}`}</button> : null}</div></section></div>}
      {executionResult && <section className="tm-execution-result"><div><b>Latest MCP tool result</b><button onClick={()=>setExecutionResult("")}>Clear</button></div><pre>{executionResult}</pre></section>}
      {pendingExecution && <div className="tm-modal-backdrop" role="presentation"><section className="tm-approval-modal" role="dialog" aria-modal="true" aria-labelledby="tm-approval-title"><span className="tm-eyebrow">EXPLICIT ACTION APPROVAL</span><h2 id="tm-approval-title">Review tool execution</h2><p>You are about to run <b>{pendingExecution.tool.name}</b> on <b>{pendingExecution.server.name}</b>. The tool may read data or perform external actions depending on its server implementation.</p><label>Tool arguments (JSON object)<textarea rows={9} spellCheck={false} value={executionArguments} onChange={e=>setExecutionArguments(e.target.value)} /></label><div className="tm-approval-actions"><button className="tm-secondary" onClick={()=>setPendingExecution(null)} disabled={executionBusy}>Cancel</button><button className="tm-primary" onClick={()=>void executeApprovedTool()} disabled={executionBusy}>{executionBusy?"Running…":"I approve — run tool"}</button></div></section></div>}
      <footer className="tm-footer"><ShieldCheck size={16}/><span>Every MCP execution requires a separate confirmation. Gemini chat does not autonomously execute MCP tools in this batch. External OAuth apps and local computer access still require separate provider and permission setup.</span></footer>
    </main>
  </div>;
}

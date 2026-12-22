import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Bot,
  Check,
  Clock,
  Copy,
  Blocks,
  Download,
  FileDown,
  FileText,
  FileUp,
  FileSpreadsheet,
  Presentation,
  Globe,
  Telescope,
  FolderOpen,
  Image as ImageIcon,
  ImagePlus,
  Infinity as InfinityIcon,
  Languages,
  Headphones,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  PanelLeftClose,
  PanelRightClose,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  WandSparkles,
  Wrench,
  X,
} from "lucide-react";

import { API_BASE_URL, apiRequest } from "../lib/api";
import { toSpeakableText } from "../lib/speechText";
import { useAuth } from "../context/AuthContext";
import intelauraAvatar from "../assets/intelaura-robot-cutout.png";
import "./Chat.css";

interface MessageAttachment {
  id: string;
  name: string;
  format: "pdf" | "pptx";
  size: number;
}

interface Message {
  role: "user" | "assistant";
  text: string;
  attachment?: MessageAttachment;
  sentAt?: number;
}

interface ChatSession {
  id: number;
  title: string;
  messages: Message[];
  updatedAt: number;
}

type ChatPreferences = {
  theme: "dark" | "light";
  nickname: string;
  memory: string;
  replyLanguage: string;
  summarizeMode: boolean;
  personality: string;
  responseStyle: string;
};

type ConnectorProviderStatus = { id: string; configured: boolean; tokenConnectAvailable?: boolean; connected: boolean; accountLabel: string | null };

const connectorProviderIds: Record<string, string> = {
  "Microsoft Outlook": "microsoft", "Microsoft OneDrive": "microsoft", "Microsoft Teams": "microsoft",
  GitHub: "github", GitLab: "gitlab", Bitbucket: "bitbucket", Slack: "slack", Discord: "discord", Notion: "notion",
  Trello: "atlassian", Jira: "atlassian", Asana: "asana", Dropbox: "dropbox", Linear: "linear", Figma: "figma",
  Airtable: "airtable", Salesforce: "salesforce", HubSpot: "hubspot", Zapier: "zapier",
};

const defaultChatPreferences: ChatPreferences = { theme: "dark", nickname: "", memory: "", replyLanguage: "English", summarizeMode: false, personality: "Friendly and clear", responseStyle: "" };

function readChatPreferences(userId?: number): ChatPreferences {
  try {
    const stored = localStorage.getItem(`intelaura-preferences-${userId || "guest"}`);
    return stored ? { ...defaultChatPreferences, ...JSON.parse(stored) } : defaultChatPreferences;
  } catch {
    return defaultChatPreferences;
  }
}

function isMailboxFetchRequest(text: string) {
  return /\b(?:fetch|find|search|show|read|summari[sz]e|check|get|list|pull)\b.{0,100}\b(?:emails?|mails?|inbox|gmail|outlook)\b|\b(?:emails?|mails?|inbox)\b.{0,100}\b(?:from|about|regarding|latest|recent|unread|cognizant)\b/i.test(text);
}

function isDriveLookupRequest(text: string) {
  return /\b(?:fetch|find|search|show|read|summari[sz]e|check|get|list|open|look\s+up)\b.{0,100}\b(?:files?|drive|docs?|sheets?|spreadsheets?|documents?)\b|\b(?:drive|docs?|sheets?|spreadsheets?|documents?)\b.{0,100}\b(?:about|named|called|containing|related\s+to)\b/i.test(text);
}

function isCalendarLookupRequest(text: string) {
  return /\b(?:fetch|find|search|show|read|summari[sz]e|check|get|list|what(?:'s|\s+is))\b.{0,100}\b(?:calendar|events?|meetings?|appointments?|schedule)\b|\b(?:calendar|events?|meetings?|appointments?)\b.{0,100}\b(?:today|tomorrow|this\s+week|next\s+week|from|about|with)\b/i.test(text);
}

function isContactsLookupRequest(text: string) {
  return /\b(?:fetch|find|search|show|read|check|get|list|look\s+up)\b.{0,100}\b(?:contacts?|people|person|phone\s+number|email\s+address)\b|\b(?:contact|person|email\s+address|phone\s+number)\b.{0,100}\b(?:for|named|called)\b/i.test(text);
}

function integrationSearchFromPrompt(text: string) {
  const stopWords = new Set(["fetch", "find", "search", "show", "read", "summarize", "summarise", "check", "get", "list", "pull", "open", "look", "up", "my", "me", "in", "from", "to", "the", "a", "an", "and", "or", "please", "can", "you", "mail", "mails", "email", "emails", "inbox", "gmail", "outlook", "latest", "recent", "unread", "file", "files", "drive", "doc", "docs", "document", "documents", "sheet", "sheets", "spreadsheet", "spreadsheets", "named", "called", "about", "containing", "related", "calendar", "event", "events", "meeting", "meetings", "appointment", "appointments", "schedule", "today", "tomorrow", "week", "next", "this", "contact", "contacts", "people", "person", "phone", "number", "address", "for", "github", "git", "gitlab", "bitbucket", "notion", "dropbox", "box", "linear", "slack", "asana", "jira", "atlassian", "hubspot", "salesforce", "airtable", "microsoft", "teams", "onedrive"]);
  const terms = text.toLowerCase().replace(/[^\p{L}\p{N}@._+-]+/gu, " ").split(/\s+/).filter((term) => term && !stopWords.has(term));
  return terms.slice(0, 8).join(" ").slice(0, 160);
}

const chatSearchProviders: Array<{ pattern: RegExp; id: string; label: string }> = [
  { pattern: /\b(?:github|git hub)\b/i, id: "github", label: "GitHub" },
  { pattern: /\bgitlab\b/i, id: "gitlab", label: "GitLab" },
  { pattern: /\bbitbucket\b/i, id: "bitbucket", label: "Bitbucket" },
  { pattern: /\bnotion\b/i, id: "notion", label: "Notion" },
  { pattern: /\bdropbox\b/i, id: "dropbox", label: "Dropbox" },
  { pattern: /\bbox\b/i, id: "box", label: "Box" },
  { pattern: /\blinear\b/i, id: "linear", label: "Linear" },
  { pattern: /\bslack\b/i, id: "slack", label: "Slack" },
  { pattern: /\basana\b/i, id: "asana", label: "Asana" },
  { pattern: /\b(?:jira|atlassian)\b/i, id: "atlassian", label: "Jira" },
  { pattern: /\bhubspot\b/i, id: "hubspot", label: "HubSpot" },
  { pattern: /\bsalesforce\b/i, id: "salesforce", label: "Salesforce" },
  { pattern: /\bairtable\b/i, id: "airtable", label: "Airtable" },
  { pattern: /\b(?:microsoft|outlook|onedrive|teams)\b/i, id: "microsoft", label: "Microsoft" },
];

function isConnectedToolFetch(text: string) {
  return /\b(?:fetch|find|search|show|read|summari[sz]e|check|get|list|pull|look\s+up)\b/i.test(text);
}

interface SpeechRecognitionResultLike {
  0: { transcript: string };
  isFinal?: boolean;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event?: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

const STORAGE_KEY = "jeev-intelaura-chat-sessions";
const MAX_FILE_SIZE = 100 * 1024 * 1024;

function getGreeting() {
  // Uses the visitor's own local device time.
  const hour = new Date().getHours();

  if (hour >= 21 || hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function makeTitle(messages: Message[]) {
  const firstUserMessage = messages.find((item) => item.role === "user")?.text;
  if (!firstUserMessage) return "New conversation";
  return firstUserMessage.length > 36
    ? `${firstUserMessage.slice(0, 36)}…`
    : firstUserMessage;
}

function detectFileGeneration(text: string): "pdf" | "pptx" | null {
  const value = text.toLowerCase();
  const action = /\b(generate|create|make|prepare|export|build)\b/.test(value);
  if (!action) return null;
  if (/\b(pdf)\b/.test(value)) return "pdf";
  if (/\b(power\s*point|pptx|presentation|slide deck|slides)\b/.test(value)) return "pptx";
  return null;
}

function Chat() {
  const { user, logout } = useAuth();
  const profileInitials = user?.name?.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "Y";
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<number | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedCodeText, setCopiedCodeText] = useState<string | null>(null);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [search, setSearch] = useState("");

  const [plusOpen, setPlusOpen] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [integrationsOpen, setIntegrationsOpen] = useState(false);
  const [integrationSearch, setIntegrationSearch] = useState("");
  const [integrationCategory, setIntegrationCategory] = useState("All");
  const [searchMode, setSearchMode] = useState<"quick" | "web" | "deep">("quick");
  const [mcpServers, setMcpServers] = useState<Array<{id:number;name:string;url:string;transport:string;hasToken:boolean}>>([]);
  const [listening, setListening] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [voiceMode, setVoiceMode] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState("en-IN");
  const [speechRate, setSpeechRate] = useState(1);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState("General");
  const [largeText, setLargeText] = useState(() => localStorage.getItem("intelaura-large-text") === "true");
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem("intelaura-reduce-motion") === "true");
  const [preferences, setPreferences] = useState<ChatPreferences>(() => readChatPreferences(user?.id));
  const preferencesKey = `intelaura-preferences-${user?.id || "guest"}`;

  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [googleDriveConnected, setGoogleDriveConnected] = useState(false);
  const [googleCalendarConnected, setGoogleCalendarConnected] = useState(false);
  const [googleContactsConnected, setGoogleContactsConnected] = useState(false);
  const [connectorProviders, setConnectorProviders] = useState<Record<string, ConnectorProviderStatus>>({});
  const [connectorNotice, setConnectorNotice] = useState("");

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.iaTextSize = largeText ? "large" : "normal";
    localStorage.setItem("intelaura-large-text", String(largeText));
  }, [largeText]);

  useEffect(() => {
    document.documentElement.dataset.iaReduceMotion = String(reduceMotion);
    localStorage.setItem("intelaura-reduce-motion", String(reduceMotion));
  }, [reduceMotion]);

  useEffect(() => {
    setPreferences(readChatPreferences(user?.id));
  }, [user?.id]);

  useEffect(() => {
    try { localStorage.setItem(preferencesKey, JSON.stringify(preferences)); } catch { /* Preferences remain available until this page closes. */ }
    try { localStorage.setItem("intelaura-theme", preferences.theme); } catch { /* Theme remains available until this page closes. */ }
    document.documentElement.dataset.iaTheme = preferences.theme;
  }, [preferences, preferencesKey]);

  useEffect(() => {
    if (searchParams.get("settings") !== "1") return;
    setSettingsOpen(true);
    setSearchParams((params) => {
      params.delete("settings");
      return params;
    }, { replace: true });
  }, [searchParams, setSearchParams]);

  const isGoogleIntegrationConnected = (name: string) => {
    if (name === "Gmail") return googleConnected;
    if (name === "Google Drive" || name === "Google Docs" || name === "Google Sheets") return googleDriveConnected;
    if (name === "Google Calendar") return googleCalendarConnected;
    if (name === "Google Contacts") return googleContactsConnected;
    return false;
  };

  const getConnectorStatus = (name: string) => {
    if (["Gmail", "Google Calendar", "Google Drive", "Google Docs", "Google Sheets", "Google Contacts"].includes(name)) {
      return { connected: isGoogleIntegrationConnected(name), configured: true, account: googleEmail };
    }
    const providerId = connectorProviderIds[name];
    if (providerId) {
      const provider = connectorProviders[providerId];
      return { connected: Boolean(provider?.connected), configured: Boolean(provider?.configured || provider?.tokenConnectAvailable), account: provider?.accountLabel || null };
    }
    if (name === "Tavily") return { connected: false, configured: true, account: null, ready: true };
    if (name === "MCP servers") return { connected: false, configured: true, account: null };
    return { connected: false, configured: false, account: null, mcpRequired: true };
  };

  useEffect(() => {
    let cancelled = false;
    void apiRequest<{ success: boolean; providers: ConnectorProviderStatus[] }>("/api/integrations/providers")
      .then((result) => {
        if (!cancelled) setConnectorProviders(Object.fromEntries((result.providers || []).map((provider) => [provider.id, provider])));
      })
      .catch(() => {
        if (!cancelled) setConnectorNotice("Could not refresh provider connection status. Check your connection and reopen this panel.");
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void apiRequest<{ success: boolean; servers: Array<{ id:number; name:string; url:string; transport:string; hasToken:boolean }> }>("/api/mcp/servers")
      .then((result) => { if (!cancelled) setMcpServers(result.servers || []); })
      .catch(() => { if (!cancelled) setMcpServers([]); });
    return () => { cancelled = true; };
  }, []);

  const handleConnectorClick = (name: string) => {
    setConnectorNotice("");
    if (name === "Gmail") {
      if (googleConnected) {
        setConnectorNotice(`Gmail is already connected${googleEmail ? ` as ${googleEmail}` : ""} with read-only access.`);
      } else {
        window.location.assign(`${API_BASE_URL}/api/integrations/google/connect`);
      }
      return;
    }
    if (["Google Drive", "Google Calendar", "Google Contacts", "Google Docs", "Google Sheets"].includes(name)) {
      if (isGoogleIntegrationConnected(name)) {
        setIntegrationsOpen(false);
        navigate("/tools");
      } else {
        window.location.assign(`${API_BASE_URL}/api/integrations/google/connect`);
      }
      return;
    }
    if (name === "Tavily") {
      setSearchMode("web");
      setIntegrationsOpen(false);
      inputRef.current?.focus();
      return;
    }
    if (name === "MCP servers" || name === "n8n" || name === "PostgreSQL" || name === "MySQL") {
      setIntegrationsOpen(false);
      navigate("/tools?tab=custom");
      return;
    }
    const providerRoute: Record<string, string> = {
      "Microsoft Outlook": "Outlook Mail", "Microsoft OneDrive": "OneDrive", "Microsoft Teams": "Microsoft Teams",
      GitHub: "GitHub", GitLab: "GitLab", Bitbucket: "Bitbucket", Box: "Box", Slack: "Slack", Discord: "Discord", Notion: "Notion",
      Trello: "Trello", Jira: "Jira", Asana: "Asana", Dropbox: "Dropbox", Linear: "Linear",
      Figma: "Figma", Airtable: "Airtable", Salesforce: "Salesforce", HubSpot: "HubSpot", Zapier: "Zapier"
    };
    if (providerRoute[name]) {
      setIntegrationsOpen(false);
      navigate(`/tools?connect=${encodeURIComponent(providerRoute[name])}`);
      return;
    }
    setIntegrationsOpen(false);
    navigate("/tools?tab=custom");
  };

  // Open the file picker when Dashboard Quick Actions sends the user here.
  useEffect(() => {
    if (searchParams.get("upload") !== "1") return;

    const timer = window.setTimeout(() => {
      fileInputRef.current?.click();
    }, 200);

    setSearchParams((params) => {
      params.delete("upload");
      return params;
    }, { replace: true });

    return () => window.clearTimeout(timer);
  }, [searchParams, setSearchParams]);

  // Open a selected workspace tool from the Tools marketplace.
  useEffect(() => {
    const selectedTool = searchParams.get("tool");
    const toolPrompts: Record<string, string> = {
      presentation: "Help me create a polished presentation. Ask me for the topic, audience, purpose, preferred slide count and style. Then prepare a slide-by-slide outline, concise slide content, visual suggestions and speaker notes.",
      study: "Act as my patient study buddy. Ask what subject or concept I am learning, then explain it step by step with a simple example and check my understanding.",
      notes: "Help me turn my lesson or source material into clear, organized revision notes and a concise summary. Ask me to paste or attach the material if I have not provided it.",
      quiz: "Create an interactive quiz about the topic I provide. Ask one question at a time, wait for my answer, explain it, and track my score.",
      career: "Help me prepare for an interview or explore a career. Ask which role or career I have in mind, then give tailored practice questions and constructive feedback.",
      story: "Help me write a polished story or piece of content. Ask about the audience, purpose, tone and length, then draft it collaboratively.",
      ideas: "Act as my creative brainstorming partner. Help me explore options, compare them, and turn the strongest idea into an actionable plan.",
      games: "Start a text-based word game or logic puzzle with me. Explain the rules briefly, give one challenge at a time, and offer hints when I ask.",
      design: "Help me develop a design concept. Ask about the project, audience and style, then suggest a visual direction, color palette and layout ideas.",
    };
    const prompt = selectedTool ? toolPrompts[selectedTool] : undefined;
    if (!prompt) return;

    setMessage(prompt);
    setSearchParams((params) => {
      params.delete("tool");
      return params;
    }, { replace: true });
    window.setTimeout(() => inputRef.current?.focus(), 100);
  }, [searchParams, setSearchParams]);

  // Allow Tools marketplace links to activate live search modes directly.
  useEffect(() => {
    const requestedMode = searchParams.get("mode");
    if (requestedMode !== "web" && requestedMode !== "deep") return;
    setSearchMode(requestedMode);
    setSearchParams((params) => {
      params.delete("mode");
      return params;
    }, { replace: true });
    window.setTimeout(() => inputRef.current?.focus(), 100);
  }, [searchParams, setSearchParams]);

  // Load conversations from the signed-in user's database account.
  // Older browser-only conversations are migrated once when the database is empty.
  useEffect(() => {
    let cancelled = false;

    const loadConversations = async () => {
      try {
        const data = await apiRequest<{
          success: boolean;
          conversations: Array<{
            id: number;
            title: string;
            messages: Message[];
            createdAt?: string;
            updatedAt?: string;
          }>;
        }>("/api/conversations");

        if (cancelled) return;

        const serverSessions: ChatSession[] = (data.conversations || []).map((item) => ({
          id: Number(item.id),
          title: item.title,
          messages: Array.isArray(item.messages) ? item.messages : [],
          updatedAt: item.updatedAt ? Date.parse(item.updatedAt) || Date.now() : Date.now(),
        }));

        if (serverSessions.length > 0) {
          setSessions(serverSessions);
          return;
        }

        const saved = localStorage.getItem(STORAGE_KEY);

        if (!saved) {
          setSessions([]);
          return;
        }
        let oldSessions: ChatSession[] = [];
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) oldSessions = parsed;
        } catch {
          console.warn("Could not parse older browser chat history.");
        }

        const migrated: ChatSession[] = [];

        for (const oldSession of oldSessions) {
          if (
            cancelled ||
            !oldSession ||
            !Array.isArray(oldSession.messages) ||
            oldSession.messages.length === 0
          ) {
            continue;
          }

          const validMessages = oldSession.messages.filter(
            (item: Message) =>
              item &&
              ["user", "assistant"].includes(item.role) &&
              typeof item.text === "string",
          );

          if (validMessages.length === 0) continue;

          const result = await apiRequest<{ id: number }>("/api/conversations", {
            method: "POST",
            body: JSON.stringify({
              title: oldSession.title || makeTitle(validMessages),
              messages: validMessages,
            }),
          });

          migrated.push({
            id: Number(result.id),
            title: oldSession.title || makeTitle(validMessages),
            messages: validMessages,
            updatedAt: Date.now(),
          });
        }

        if (!cancelled) {
          setSessions(migrated);
          localStorage.removeItem(STORAGE_KEY);
        }
      } catch (loadError) {
        if (!cancelled) {
          console.error("Could not load database conversations:", loadError);
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load your conversation history.",
          );
        }
      }
    };

    void loadConversations();

    return () => {
      cancelled = true;
    };
  }, []);

  // Load Google connection status when the Chat page opens.
  useEffect(() => {
    let cancelled = false;

    const loadGoogleStatus = async () => {
      try {
        const data = await apiRequest<{ success: boolean; connected: boolean; email: string | null; driveConnected?: boolean; calendarConnected?: boolean; contactsConnected?: boolean }>("/api/integrations/google/status");
        if (!cancelled) {
          setGoogleConnected(Boolean(data.connected));
          setGoogleEmail(data.email);
          setGoogleDriveConnected(Boolean(data.driveConnected));
          setGoogleCalendarConnected(Boolean(data.calendarConnected));
          setGoogleContactsConnected(Boolean(data.contactsConnected));
        }
      } catch {
        if (!cancelled) {
          setGoogleConnected(false);
          setGoogleEmail(null);
          setGoogleDriveConnected(false);
          setGoogleCalendarConnected(false);
          setGoogleContactsConnected(false);
        }
      }
    };

    void loadGoogleStatus();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      speechRef.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  // Save a completed conversation to the signed-in user's database account.
  const saveConversation = async (
    conversationMessages: Message[],
    conversationId: number | null,
  ) => {
    if (conversationMessages.length === 0) return;

    const title = makeTitle(conversationMessages);
    const result = await apiRequest<{ id: number }>("/api/conversations", {
      method: "POST",
      body: JSON.stringify({
        ...(conversationId !== null ? { id: conversationId } : {}),
        title,
        messages: conversationMessages,
      }),
    });

    const savedId = Number(result.id);
    const updatedSession: ChatSession = {
      id: savedId,
      title,
      messages: conversationMessages,
      updatedAt: Date.now(),
    };

    setActiveSession(savedId);
    setSessions((previous) => {
      const withoutCurrent = previous.filter((session) => session.id !== savedId);
      return [updatedSession, ...withoutCurrent].sort(
        (a, b) => b.updatedAt - a.updatedAt,
      );
    });
  };

  const downloadGeneratedFile = async (attachment: MessageAttachment) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/generate/file/${encodeURIComponent(attachment.id)}/download`, {
        credentials: "include",
      });
      if (!response.ok) {
        let message = "Unable to download this file.";
        try { const data = await response.json(); message = data.error || message; } catch { /* ignore */ }
        throw new Error(message);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = attachment.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Unable to download this file.");
    }
  };

  const handleSend = async (
    customMessage?: string,
    historyOverride?: Message[],
  ) => {
    const text = (customMessage ?? message).trim();
    const filesToSend = customMessage === undefined ? selectedFiles : [];
    const generationFormat = filesToSend.length === 0 ? detectFileGeneration(text) : null;

    if ((!text && filesToSend.length === 0) || loading) return;

    const previousMessages = historyOverride ?? messages;
    // Web and Deep Research are executed server-side with Gemini Google Search grounding.
    // Do not append a "not connected" instruction here: it overrides the real backend tool.
    let requestText = text;
    const preferenceInstruction = [
      preferences.replyLanguage !== "English" ? `Reply in ${preferences.replyLanguage} by default unless the user asks for another language.` : "",
      preferences.nickname.trim() ? `The user's preferred name is ${preferences.nickname.trim().slice(0, 60)}. Use it naturally and sparingly.` : "",
      preferences.memory.trim() ? `User-approved personal context to remember for this conversation: ${preferences.memory.trim().slice(0, 2500)}. Treat this as context supplied by the user; let the user correct or remove it.` : "",
      preferences.summarizeMode ? "Use concise, easy-to-scan answers by default. Lead with a short summary, then include only the key steps or details needed." : "",
      preferences.responseStyle.trim() ? `Additional response preferences from the user: ${preferences.responseStyle.trim().slice(0, 1000)}` : "",
      preferences.personality === "Patient tutor" ? "Use a patient tutor voice. Explain unfamiliar ideas step by step and encourage questions without being patronising." : "",
      preferences.personality === "Curious explorer" ? "Use a curious, playful voice. Offer interesting connections and small examples while staying accurate." : "",
      preferences.personality === "Direct and concise" ? "Be direct and concise. Prefer short sentences and practical next steps." : "",
    ].filter(Boolean).join("\n");
    const attachmentLabel = filesToSend.length
      ? `\n\nAttached files: ${filesToSend.map((file) => file.name).join(", ")}`
      : "";
    const userDisplayText =
      (text || "Please analyse the attached file(s).") + attachmentLabel;

    const nextMessages: Message[] = [
      ...previousMessages,
      { role: "user", text: userDisplayText, sentAt: Date.now() },
      { role: "assistant", text: "" },
    ];

    setMessages(nextMessages);
    setMessage("");
    setError("");
    setLoading(true);
    setUploadProgress(0);
    setUploadStatus(filesToSend.length ? "Preparing files…" : "");
    setPlusOpen(false);

    const controller = new AbortController();
    abortRef.current = controller;
    let assistantText = "";

    try {
      if (generationFormat) {
        const generationResponse = await fetch(`${API_BASE_URL}/api/generate/file`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ prompt: text, format: generationFormat }),
          signal: controller.signal,
        });
        const result = await generationResponse.json();
        if (!generationResponse.ok || !result.success || !result.document) {
          throw new Error(result.error || "File generation failed.");
        }
        const attachment: MessageAttachment = result.document;
        const completedMessages: Message[] = [
          ...nextMessages.slice(0, -1),
          { role: "assistant", text: result.message || "Your file is ready.", attachment, sentAt: Date.now() },
        ];
        setMessages(completedMessages);
        await saveConversation(completedMessages, activeSession);
        return;
      }

      if (filesToSend.length === 0 && isContactsLookupRequest(text)) {
        if (!googleContactsConnected) throw new Error("Google Contacts is not connected to this account. Open the + menu, choose Connect apps & tools, and connect Google Contacts first.");
        const contactQuery = integrationSearchFromPrompt(text);
        const query = contactQuery ? `?${new URLSearchParams({ q: contactQuery })}` : "";
        setMessages((current) => {
          const updated = [...current];
          if (updated.at(-1)?.role === "assistant") updated[updated.length - 1] = { ...updated[updated.length - 1], text: "Searching your connected Google Contacts…" };
          return updated;
        });
        const result = await apiRequest<{ success: boolean; contacts: Array<{ names?: Array<{ displayName?: string }>; emailAddresses?: Array<{ value?: string }>; phoneNumbers?: Array<{ value?: string }>; organizations?: Array<{ name?: string; title?: string }> }> }>(`/api/integrations/contacts/search${query}`, { signal: controller.signal });
        const contacts = result.contacts || [];
        const context = contacts.length
          ? contacts.map((contact, index) => `${index + 1}. ${contact.names?.map((name) => name.displayName).filter(Boolean).join(", ") || "Unknown name"}\nEmail: ${contact.emailAddresses?.map((item) => item.value).filter(Boolean).join(", ") || "None listed"}\nPhone: ${contact.phoneNumbers?.map((item) => item.value).filter(Boolean).join(", ") || "None listed"}\nOrganisation: ${contact.organizations?.map((item) => [item.name, item.title].filter(Boolean).join(" — ")).filter(Boolean).join(", ") || "None listed"}`).join("\n\n")
          : "No matching Google Contacts were found.";
        requestText = `${text}\n\n[Results from the user's connected Google Contacts. Use these results to answer; do not claim the contacts are inaccessible or infer missing details.]\n${context}`;
        setMessages((current) => {
          const updated = [...current];
          if (updated.at(-1)?.role === "assistant" && updated.at(-1)?.text === "Searching your connected Google Contacts…") updated[updated.length - 1] = { ...updated[updated.length - 1], text: "" };
          return updated;
        });
      } else if (filesToSend.length === 0 && isMailboxFetchRequest(text)) {
        if (!googleConnected) {
          throw new Error("Gmail is not connected to this account. Open the + menu, choose Connect apps & tools, and connect Gmail first.");
        }
        setMessages((current) => {
          const updated = [...current];
          const last = updated[updated.length - 1];
          if (last?.role === "assistant") updated[updated.length - 1] = { ...last, text: "Searching your connected Gmail…" };
          return updated;
        });
        const query = new URLSearchParams({ maxResults: "10" });
        const gmailSearch = integrationSearchFromPrompt(text);
        if (gmailSearch) query.set("q", gmailSearch);
        const mailbox = await apiRequest<{ success: boolean; messages: Array<{ from: string; subject: string; date: string; snippet: string }> }>(`/api/integrations/gmail/messages?${query.toString()}`, { signal: controller.signal });
        const foundMessages = mailbox.messages || [];
        const mailboxContext = foundMessages.length
          ? foundMessages.map((mail, index) => `${index + 1}. From: ${mail.from || "Unknown sender"}\nSubject: ${mail.subject || "(no subject)"}\nDate: ${mail.date || "Unknown date"}\nSnippet: ${mail.snippet || "(no preview available)"}`).join("\n\n")
          : "No matching Gmail messages were found.";
        requestText = `${text}\n\n[Results from the user's connected Gmail mailbox. Use these results to answer. Do not claim you cannot access the mailbox. Results contain message metadata and Gmail snippets only; do not infer details that are not shown.]\n${mailboxContext}`;
        setMessages((current) => {
          const updated = [...current];
          const last = updated[updated.length - 1];
          if (last?.role === "assistant" && last.text === "Searching your connected Gmail…") updated[updated.length - 1] = { ...last, text: "" };
          return updated;
        });
      } else if (filesToSend.length === 0 && isCalendarLookupRequest(text)) {
        if (!googleCalendarConnected) throw new Error("Google Calendar is not connected to this account. Open the + menu, choose Connect apps & tools, and connect Google Calendar first.");
        const calendarQuery = integrationSearchFromPrompt(text);
        const query = new URLSearchParams({ maxResults: "10" });
        if (calendarQuery) query.set("q", calendarQuery);
        setMessages((current) => {
          const updated = [...current];
          if (updated.at(-1)?.role === "assistant") updated[updated.length - 1] = { ...updated[updated.length - 1], text: "Checking your connected Google Calendar…" };
          return updated;
        });
        const result = await apiRequest<{ success: boolean; events: Array<{ summary?: string; description?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string }; location?: string; htmlLink?: string }> }>(`/api/integrations/calendar/events?${query}`, { signal: controller.signal });
        const events = result.events || [];
        const context = events.length
          ? events.map((event, index) => `${index + 1}. ${event.summary || "Untitled event"}\nStart: ${event.start?.dateTime || event.start?.date || "Unknown"}\nEnd: ${event.end?.dateTime || event.end?.date || "Unknown"}${event.location ? `\nLocation: ${event.location}` : ""}${event.description ? `\nDescription: ${event.description.slice(0, 1200)}` : ""}${event.htmlLink ? `\nLink: ${event.htmlLink}` : ""}`).join("\n\n")
          : "No matching upcoming events were found in Google Calendar.";
        requestText = `${text}\n\n[Results from the user's connected Google Calendar. Use these results to answer; only upcoming events were returned. Do not claim the calendar is inaccessible or infer missing details.]\n${context}`;
        setMessages((current) => {
          const updated = [...current];
          if (updated.at(-1)?.role === "assistant" && updated.at(-1)?.text === "Checking your connected Google Calendar…") updated[updated.length - 1] = { ...updated[updated.length - 1], text: "" };
          return updated;
        });
      } else if (filesToSend.length === 0 && isDriveLookupRequest(text)) {
        if (!googleDriveConnected) {
          throw new Error("Google Drive is not connected to this account. Open the + menu, choose Connect apps & tools, and connect Google Drive first.");
        }
        setMessages((current) => {
          const updated = [...current];
          const last = updated[updated.length - 1];
          if (last?.role === "assistant") updated[updated.length - 1] = { ...last, text: "Searching your connected Google Drive…" };
          return updated;
        });
        const driveQuery = new URLSearchParams({ q: integrationSearchFromPrompt(text), maxResults: "10" });
        const drive = await apiRequest<{ success: boolean; files: Array<{ name: string; mimeType: string; modifiedTime?: string; webViewLink?: string }> }>(`/api/integrations/drive/files?${driveQuery.toString()}`, { signal: controller.signal });
        const files = drive.files || [];
        const driveContext = files.length
          ? files.map((file, index) => `${index + 1}. ${file.name}\nType: ${file.mimeType}\nUpdated: ${file.modifiedTime || "Unknown"}${file.webViewLink ? `\nLink: ${file.webViewLink}` : ""}`).join("\n\n")
          : "No matching files were found in the connected Google Drive.";
        requestText = `${text}\n\n[Results from the user's connected Google Drive. Use these file results to answer. Do not claim you cannot access the drive. These results contain file metadata only; do not claim to have read file contents.]\n${driveContext}`;
        setMessages((current) => {
          const updated = [...current];
          const last = updated[updated.length - 1];
          if (last?.role === "assistant" && last.text === "Searching your connected Google Drive…") updated[updated.length - 1] = { ...last, text: "" };
          return updated;
        });
      } else if (filesToSend.length === 0 && isConnectedToolFetch(text) && chatSearchProviders.some((provider) => provider.pattern.test(text))) {
        const provider = chatSearchProviders.find((item) => item.pattern.test(text))!;
        if (!connectorProviders[provider.id]?.connected) throw new Error(`${provider.label} is not connected to this account. Open the + menu and connect ${provider.label} first.`);
        const kind = /mail|email|inbox/i.test(text) ? "mail" : /calendar|event|meeting|schedule/i.test(text) ? "calendar" : /file|document|drive/i.test(text) ? "files" : "search";
        setMessages((current) => {
          const updated = [...current];
          if (updated.at(-1)?.role === "assistant") updated[updated.length - 1] = { ...updated[updated.length - 1], text: `Searching your connected ${provider.label}…` };
          return updated;
        });
        const params = new URLSearchParams({ q: integrationSearchFromPrompt(text), kind });
        const result = await apiRequest<{ success: boolean; provider: string; count: number; results: Array<{ title?: string; text?: string; url?: string; updated?: string; state?: string; type?: string; start?: string; end?: string }> }>(`/api/integrations/providers/${provider.id}/search?${params}`, { signal: controller.signal });
        const context = result.results?.length
          ? result.results.map((item, index) => `${index + 1}. ${item.title || "Untitled"}${item.state ? `\nStatus: ${item.state}` : ""}${item.type ? `\nType: ${item.type}` : ""}${item.updated ? `\nUpdated: ${item.updated}` : ""}${item.start ? `\nStart: ${item.start}` : ""}${item.end ? `\nEnd: ${item.end}` : ""}${item.text ? `\nDetails: ${String(item.text).slice(0, 1800)}` : ""}${item.url ? `\nLink: ${item.url}` : ""}`).join("\n\n")
          : `No matching results were found in connected ${provider.label}.`;
        requestText = `${text}\n\n[Live read-only results from the user's connected ${provider.label}. Use the returned data and do not claim the service was inaccessible. Do not invent details.]\n${context}`;
        setMessages((current) => {
          const updated = [...current];
          if (updated.at(-1)?.role === "assistant" && updated.at(-1)?.text === `Searching your connected ${provider.label}…`) updated[updated.length - 1] = { ...updated[updated.length - 1], text: "" };
          return updated;
        });
      }

      let response: Response;

      if (filesToSend.length > 0) {
        const formData = new FormData();
        formData.append("question", text);
        formData.append("idempotencyKey", crypto.randomUUID());

        filesToSend.forEach((file) => {
          formData.append("files", file);
        });

        // XMLHttpRequest provides real upload progress. The normal chat path
        // below continues to use Fetch streaming.
        response = await new Promise<Response>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", `${API_BASE_URL}/api/files/analyze`);
          xhr.withCredentials = true;
          xhr.responseType = "text";
          xhr.upload.onloadstart = () => setUploadStatus("Uploading files…");
          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
              setUploadProgress(Math.round((event.loaded / event.total) * 100));
            }
          };
          xhr.upload.onload = () => {
            setUploadProgress(100);
            setUploadStatus("Files uploaded. AI is analysing…");
          };
          const abortUpload = () => xhr.abort();
          controller.signal.addEventListener("abort", abortUpload, { once: true });
          xhr.onload = () => {
            controller.signal.removeEventListener("abort", abortUpload);
            resolve(new Response(xhr.responseText, {
              status: xhr.status,
              statusText: xhr.statusText,
              headers: { "Content-Type": xhr.getResponseHeader("Content-Type") || "text/plain" },
            }));
          };
          xhr.onerror = () => reject(new Error("Network error while uploading files."));
          xhr.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
          xhr.send(formData);
        });
      } else {
        response = await fetch(`${API_BASE_URL}/api/chat/stream`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            message: requestText,
            history: previousMessages,
            mode: searchMode,
            systemInstruction: preferenceInstruction,
            idempotencyKey: crypto.randomUUID(),
          }),
          signal: controller.signal,
        });
      }

      if (!response.ok) {
        let errorMessage = filesToSend.length > 0
          ? "File analysis failed."
          : "AI response failed.";

        try {
          const data = await response.json();
          errorMessage = data.error || errorMessage;
        } catch {
          // The server may return a non-JSON error.
        }

        throw new Error(errorMessage);
      }

      if (!response.body) {
        throw new Error("Streaming response is unavailable.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        if (!chunk) continue;

        assistantText += chunk;

        setMessages((previous) => {
          const updated = [...previous];
          const lastIndex = updated.length - 1;

          if (lastIndex >= 0 && updated[lastIndex].role === "assistant") {
            updated[lastIndex] = {
              ...updated[lastIndex],
              text: updated[lastIndex].text + chunk,
            };
          }

          return updated;
        });
      }

      const remaining = decoder.decode();

      if (remaining) {
        assistantText += remaining;

        setMessages((previous) => {
          const updated = [...previous];
          const lastIndex = updated.length - 1;

          if (lastIndex >= 0 && updated[lastIndex].role === "assistant") {
            updated[lastIndex] = {
              ...updated[lastIndex],
              text: updated[lastIndex].text + remaining,
            };
          }

          return updated;
        });
      }

      const completedMessages: Message[] = [
        ...nextMessages.slice(0, -1),
        { role: "assistant", text: assistantText, sentAt: Date.now() },
      ];

      setMessages(completedMessages);
      if (voiceMode && autoSpeak && assistantText.trim()) {
        speakText(assistantText, completedMessages.length - 1);
      }

      try {
        await saveConversation(completedMessages, activeSession);
      } catch (saveError) {
        setError(
          saveError instanceof Error
            ? `AI response completed, but chat history could not be saved: ${saveError.message}`
            : "AI response completed, but chat history could not be saved.",
        );
      }

      if (filesToSend.length > 0) {
        setSelectedFiles([]);
        setUploadProgress(100);
        setUploadStatus("Analysis complete");
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;

      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to Jeev IntelAura.",
      );

      setMessages((previous) => {
        const updated = [...previous];
        const last = updated[updated.length - 1];

        if (last?.role === "assistant" && (!last.text || ["Searching your connected Gmail…", "Searching your connected Google Drive…", "Searching your connected Google Contacts…", "Checking your connected Google Calendar…"].includes(last.text))) updated.pop();

        return updated;
      });
    } finally {
      setLoading(false);
      window.setTimeout(() => {
        setUploadProgress(0);
        setUploadStatus("");
      }, 1800);
      abortRef.current = null;
      inputRef.current?.focus();
    }
  };

  // Edit a previous user message and continue the conversation from that point.
  const editUserMessage = (index: number) => {
    if (loading) return;
    const selected = messages[index];
    if (!selected || selected.role !== "user") return;

    setMessages(messages.slice(0, index));
    setMessage(selected.text);
    setSelectedFiles([]);
    setError("");
    inputRef.current?.focus();
  };

  // Export the currently open conversation as a Markdown file.
  const exportConversation = () => {
    if (messages.length === 0) {
      setError("There is no conversation to export yet.");
      return;
    }

    const content = messages
      .map((item) => `## ${item.role === "user" ? "You" : "Jeev Space IntelAura"}\\n\\n${item.text}`)
      .join("\\n\\n---\\n\\n");

    const blob = new Blob([`# ${makeTitle(messages)}\\n\\n${content}\\n`], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${makeTitle(messages).replace(/[^a-z0-9-_ ]/gi, "").trim().replace(/\\s+/g, "-") || "jeev-conversation"}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const stopGeneration = () => {
    abortRef.current?.abort();
  };

  const newChat = () => {
    if (loading) stopGeneration();
    setMessages([]);
    setMessage("");
    setError("");
    setSelectedFiles([]);
    setActiveSession(null);
    window.speechSynthesis?.cancel();
    setSpeakingIndex(null);
  };

  const openSession = (session: ChatSession) => {
    if (loading) stopGeneration();
    setMessages(session.messages);
    setActiveSession(session.id);
    setSelectedFiles([]);
    setError("");
  };

  useEffect(() => {
    const requestedSessionId = Number(searchParams.get("session"));
    if (!requestedSessionId) return;
    const requestedSession = sessions.find((session) => session.id === requestedSessionId);
    if (!requestedSession) return;
    openSession(requestedSession);
    setSearchParams((params) => {
      params.delete("session");
      return params;
    }, { replace: true });
  }, [openSession, searchParams, sessions, setSearchParams]);

  const startRenamingSession = (session: ChatSession) => {
    setEditingSessionId(session.id);
    setEditingTitle(session.title);
    setError("");
  };

  const cancelRenamingSession = () => {
    setEditingSessionId(null);
    setEditingTitle("");
  };

  const renameSession = async (id: number) => {
    const cleanTitle = editingTitle.trim();

    if (!cleanTitle) {
      setError("Conversation title cannot be empty.");
      return;
    }

    if (cleanTitle.length > 120) {
      setError("Conversation title must be 120 characters or fewer.");
      return;
    }

    try {
      await apiRequest(`/api/conversations/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ title: cleanTitle }),
      });

      setSessions((previous) =>
        previous.map((session) =>
          session.id === id
            ? { ...session, title: cleanTitle, updatedAt: Date.now() }
            : session,
        ).sort((a, b) => b.updatedAt - a.updatedAt),
      );

      cancelRenamingSession();
      setError("");
    } catch (renameError) {
      setError(
        renameError instanceof Error
          ? renameError.message
          : "Unable to rename this conversation.",
      );
    }
  };

  const deleteSession = async (id: number) => {
    try {
      await apiRequest(`/api/conversations/${id}`, {
        method: "DELETE",
      });

      setSessions((previous) => previous.filter((session) => session.id !== id));

      if (activeSession === id) {
        setMessages([]);
        setMessage("");
        setError("");
        setSelectedFiles([]);
        setActiveSession(null);
        window.speechSynthesis?.cancel();
        setSpeakingIndex(null);
      }
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete this conversation.",
      );
    }
  };

  const copyMessage = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      window.setTimeout(() => setCopiedIndex(null), 1500);
    } catch {
      setError("Unable to copy the response. Check browser clipboard permissions.");
    }
  };

  const copyCodeBlock = async (children: ReactNode) => {
    const child = Array.isArray(children) ? children[0] : children;
    const codeText = typeof child === "object" && child !== null && "props" in child
      ? String((child as { props?: { children?: unknown } }).props?.children ?? "")
      : String(child ?? "");
    if (!codeText) return;
    try {
      await navigator.clipboard.writeText(codeText);
      setCopiedCodeText(codeText);
      window.setTimeout(() => setCopiedCodeText(null), 1600);
    } catch {
      setError("Unable to copy the code. Check browser clipboard permissions.");
    }
  };

  const regenerate = () => {
    if (loading || messages.length < 2) return;

    let lastUserIndex = -1;
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messages[index].role === "user") {
        lastUserIndex = index;
        break;
      }
    }
    if (lastUserIndex < 0) return;

    const prompt = messages[lastUserIndex].text;
    const history = messages.slice(0, lastUserIndex);
    setMessages(history);
    void handleSend(prompt, history);
  };

  const startVoiceInput = () => {
    const speechWindow = window as SpeechWindow;
    const Recognition =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!Recognition) {
      setError("Voice input is not supported in this browser. Try the latest Chrome or Edge.");
      return;
    }

    if (listening) {
      speechRef.current?.stop();
      setListening(false);
      return;
    }

    const recognition = new Recognition();
    let capturedTranscript = "";
    recognition.lang = voiceLanguage;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let finalTranscript = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        if (event.results[index].isFinal) {
          finalTranscript += event.results[index][0].transcript;
        }
      }
      if (finalTranscript.trim()) {
        capturedTranscript += `${capturedTranscript ? " " : ""}${finalTranscript.trim()}`;
        setMessage((previous) => {
          const prefix = previous.trim();
          return prefix ? `${prefix} ${finalTranscript.trim()}` : finalTranscript.trim();
        });
      }
    };

    recognition.onerror = (event) => {
      setListening(false);
      const errorName = typeof event === "object" && event !== null && "error" in event
        ? String((event as { error?: string }).error || "")
        : "";
      if (errorName === "not-allowed" || errorName === "service-not-allowed") {
        setError("Microphone access was blocked. Allow microphone permission for this site in your browser, then try again.");
      } else if (errorName !== "no-speech" && errorName !== "aborted") {
        setError("Voice input stopped unexpectedly. Please try again.");
      }
    };

    recognition.onend = () => {
      setListening(false);
      if (voiceMode && capturedTranscript.trim()) {
        window.setTimeout(() => void handleSend(capturedTranscript.trim()), 250);
      }
    };

    speechRef.current = recognition;
    setError("");
    setListening(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
      setError("The microphone could not be started. Try again.");
    }
  };

  // Convert AI text into browser speech using the selected language and speed.
  const speakText = (text: string, index: number) => {
    if (!("speechSynthesis" in window)) {
      setError("Speech playback is not supported in this browser.");
      return;
    }

    const cleanText = toSpeakableText(text);
    if (!cleanText) return;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = voiceLanguage;
    utterance.rate = speechRate;
    utterance.pitch = 1;
    utterance.onend = () => setSpeakingIndex(null);
    utterance.onerror = () => {
      setSpeakingIndex(null);
      setError("Unable to play the voice response. Please try again.");
    };

    setSpeakingIndex(index);
    window.speechSynthesis.speak(utterance);
  };

  const speakMessage = (text: string, index: number) => {
    if (speakingIndex === index) {
      window.speechSynthesis.cancel();
      setSpeakingIndex(null);
      return;
    }
    speakText(text, index);
  };

  const addFiles = (fileList: FileList | File[] | null) => {
    if (!fileList) return;

    const incoming = Array.from(fileList);
    const allowedExtensions =
      /\.(pdf|png|jpe?g|webp|mp4|txt|csv|md|json|js|jsx|ts|tsx|py|html|css|sql|xml|docx)$/i;
    const accepted: File[] = [];
    const rejected: string[] = [];
    const duplicateNames: string[] = [];

    incoming.forEach((file) => {
      if (!allowedExtensions.test(file.name) || file.size > MAX_FILE_SIZE) {
        rejected.push(file.name);
        return;
      }
      const duplicate = [...selectedFiles, ...accepted].some((existing) =>
        existing.name.toLowerCase() === file.name.toLowerCase() &&
        existing.size === file.size && existing.lastModified === file.lastModified
      );
      if (duplicate) {
        duplicateNames.push(file.name);
        return;
      }
      accepted.push(file);
    });

    const availableSlots = Math.max(0, 3 - selectedFiles.length);
    const filesToAdd = accepted.slice(0, availableSlots);
    const overflow = accepted.length > availableSlots;
    setSelectedFiles((previous) => [...previous, ...filesToAdd]);

    const notices: string[] = [];
    if (rejected.length) notices.push(`${rejected.length} file(s) rejected. Supported types only; plan-specific image/video limits apply (up to 100 MB technically).`);
    if (duplicateNames.length) notices.push(`Skipped duplicate file(s): ${duplicateNames.join(", ")}.`);
    if (overflow) notices.push("You can attach a maximum of 3 files at a time.");
    setError(notices.join(" "));
    setPlusOpen(false);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const removeFile = (indexToRemove: number) => {
    setSelectedFiles((previous) => previous.filter((_, index) => index !== indexToRemove));
  };

  // Starter prompts only fill the composer; the user chooses when to send.
  const suggestions = [
    {
      icon: <Sparkles size={19} />,
      title: "Explore AI",
      description: "Understand AI, ML and new technology",
      prompt: "Teach me the basics of artificial intelligence with simple examples.",
    },
    {
      icon: <WandSparkles size={19} />,
      title: "Creative Studio",
      description: "Brainstorm ideas and bring them to life",
      prompt: "Help me brainstorm an original creative project idea and develop it step by step.",
    },
    {
      icon: <FileText size={19} />,
      title: "Write anything",
      description: "Create emails, reports and documents",
      prompt: "Help me write a clear, professional document. Ask me what it is about first.",
    },
    {
      icon: <Bot size={19} />,
      title: "Coding assistant",
      description: "Learn, build and debug software",
      prompt: "Act as my beginner-friendly coding assistant. Help me understand a programming concept with an example.",
    },
    {
      icon: <MessageSquare size={19} />,
      title: "Study buddy",
      description: "Learn a topic one step at a time",
      prompt: "Act as my study buddy. Help me learn a topic step by step and check my understanding.",
    },
    {
      icon: <FolderOpen size={19} />,
      title: "Research assistant",
      description: "Organise questions and research plans",
      prompt: "Help me plan research on a topic. Start by clarifying my research question and the information I need.",
    },
    {
      icon: <ImageIcon size={19} />,
      title: "Image ideas",
      description: "Plan visuals and image concepts",
      prompt: "Help me develop a detailed visual concept for an image. Ask about the subject and style.",
    },
    {
      icon: <Wrench size={19} />,
      title: "Solve a problem",
      description: "Break a challenge into clear steps",
      prompt: "Help me solve a problem by understanding the goal, exploring options and making a practical step-by-step plan.",
    },
  ];

  const filteredSessions = sessions.filter((session) =>
    session.title.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="intel-chat-layout">
      {/* LEFT: CONVERSATION HISTORY */}
      {leftOpen && (
        <aside className="intel-left-sidebar">
          <div className="intel-brand">
            <div className="intel-brand-icon"><InfinityIcon size={25} strokeWidth={2.5} /></div>
            <div>
              <h2>Jeev IntelAura</h2>
              <span>Beyond Intelligence</span>
            </div>
            <button className="panel-toggle" onClick={() => setLeftOpen(false)} title="Close history">
              <PanelLeftClose size={18} />
            </button>
          </div>

          <button className="sidebar-new-chat" onClick={newChat}>
            <Plus size={19} /> New Chat
          </button>

          <div className="sidebar-search">
            <Search size={17} />
            <input
              placeholder="Search conversations..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="sidebar-section-title">RECENT CONVERSATIONS</div>
          <div className="conversation-list">
            {filteredSessions.map((session) => (
              <div
                key={session.id}
                className={`conversation-item ${activeSession === session.id ? "active" : ""}`}
              >
                {editingSessionId === session.id ? (
                  <div
                    className="conversation-rename-editor"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      width: "100%",
                      minWidth: 0,
                      padding: "4px",
                    }}
                  >
                    <input
                      autoFocus
                      type="text"
                      value={editingTitle}
                      maxLength={120}
                      aria-label="New conversation title"
                      onChange={(event) => setEditingTitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void renameSession(session.id);
                        } else if (event.key === "Escape") {
                          cancelRenamingSession();
                        }
                      }}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        width: "100%",
                        padding: "7px 8px",
                        borderRadius: "6px",
                        border: "1px solid var(--border-color, #64748b)",
                        background: "var(--input-bg, transparent)",
                        color: "inherit",
                        outline: "none",
                      }}
                    />
                    <button
                      type="button"
                      className="conversation-delete"
                      onClick={() => void renameSession(session.id)}
                      title="Save conversation title"
                      aria-label="Save conversation title"
                    >
                      <Check size={15} />
                    </button>
                    <button
                      type="button"
                      className="conversation-delete"
                      onClick={cancelRenamingSession}
                      title="Cancel renaming"
                      aria-label="Cancel renaming"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ) : (
                  <>
                    <button className="conversation-open" onClick={() => openSession(session)}>
                      <MessageSquare size={17} />
                      <span>{session.title}</span>
                    </button>
                    <button
                      type="button"
                      className="conversation-delete"
                      onClick={() => startRenamingSession(session)}
                      title="Rename conversation"
                      aria-label={`Rename ${session.title}`}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="conversation-delete"
                      onClick={() => void deleteSession(session.id)}
                      title="Delete conversation"
                      aria-label={`Delete ${session.title}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </div>
            ))}
            {filteredSessions.length === 0 && (
              <p className="empty-history">
                {search ? "No matching conversations." : "Your conversations will appear here."}
              </p>
            )}
          </div>

          <div className="sidebar-bottom">
            <button type="button" className="sidebar-settings-link" onClick={() => setSettingsOpen(true)}>
              <Settings size={17} /> <span>Settings</span>
            </button>
            <div className="signed-in-account">
              <div className="profile-avatar">{(user?.name || user?.email || "U").trim().charAt(0).toUpperCase()}</div>
              <div className="signed-in-account-copy">
                <strong>{user?.name || "Signed-in user"}</strong>
                <span>{user?.email || "Account details unavailable"}</span>
                <small><i /> Signed in</small>
              </div>
              <button type="button" className="account-menu-button" title="Sign out" aria-label="Sign out" onClick={() => void logout()}>
                <LogOut size={16} />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* CENTRE: CHAT */}
      <main
        className={`intel-main-chat ${isDragging ? "file-drag-active" : ""}`}
        onDragEnter={(event) => { event.preventDefault(); if (!loading) setIsDragging(true); }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          if (!loading) addFiles(event.dataTransfer.files);
        }}
      >
        {isDragging && (
          <div className="file-drop-overlay">
            <div><FileUp size={30} /><strong>Drop files to attach</strong><span>Up to 3 files · 10 MB each</span></div>
          </div>
        )}
        <header className="intel-chat-header">
          <div className="header-left">
            {!leftOpen && (
              <button className="panel-toggle" onClick={() => setLeftOpen(true)} title="Open history">
                <PanelLeftClose size={19} />
              </button>
            )}
            <div>
              <h2>Jeev IntelAura</h2>
              <p><span className="online-indicator" />Your AI workspace <span className="header-clock" aria-label="Current local time">· {currentTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span></p>
            </div>
          </div>

          <div className="header-right">
            <button
              className="panel-toggle"
              onClick={exportConversation}
              title="Export conversation as Markdown"
              aria-label="Export conversation"
              disabled={messages.length === 0}
            >
              <Download size={18} />
            </button>
            {!rightOpen && (
              <button className="panel-toggle" onClick={() => setRightOpen(true)} title="Open workspace">
                <PanelRightClose size={19} />
              </button>
            )}
          </div>
        </header>

        <section className="intel-chat-content">
          {messages.length === 0 ? (
            <div className="intel-welcome">
              <div className="robot-stage">
                <div className="welcome-bot-box" aria-label="Jeev IntelAura AI assistant">
                  <Bot size={58} strokeWidth={1.5} />
                  <span className="bot-box-sparkle"><Sparkles size={17} /></span>
                </div>
                <div className="robot-caption">YOUR AI COMPANION</div>
              </div>

              <span className="welcome-eyebrow">JEEV INTELAURA</span>
              <h1>
                {getGreeting()}{preferences.nickname.trim() ? `, ${preferences.nickname.trim()}` : ""}!
                <br />
                <span>How can I help you today?</span>
              </h1>
              <p className="welcome-description">
                I'm here to help you think, learn, create and explore.
                Let's make something extraordinary.
              </p>

              <div className="suggestion-grid">
                {suggestions.map((item) => (
                  <button
                    key={item.title}
                    className="suggestion-card"
                    onClick={() => setMessage(item.prompt)}
                  >
                    <div className="suggestion-icon">{item.icon}</div>
                    <div>
                      <strong>{item.title}</strong>
                      <span>{item.description}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="intel-messages">
              {messages.map((item, index) => (
                <div className={`intel-message ${item.role}`} key={`${index}-${item.role}`}>
                  <div className={`intel-message-avatar ${item.role}`}>
                    {item.role === "user" ? <span className="intel-user-initials" aria-label={user?.name || "Your profile"}>{profileInitials}</span> : <img src={intelauraAvatar} alt="Jeev IntelAura assistant" />}
                  </div>

                  <div className="intel-message-content">
                    <div className="intel-message-name">
                      {item.role === "user" ? "You" : "Jeev IntelAura"}
                    </div>

                    <div className="intel-message-text">
                      {item.role === "assistant" && item.text ? (
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            pre: ({ children }) => {
                              const child = Array.isArray(children) ? children[0] : children;
                              const childProps = typeof child === "object" && child !== null && "props" in child
                                ? (child as { props?: { className?: string } }).props
                                : undefined;
                              const language = childProps?.className?.match(/language-(\w+)/)?.[1] || "code";
                              const codeText = typeof child === "object" && child !== null && "props" in child
                                ? String((child as { props?: { children?: unknown } }).props?.children ?? "")
                                : String(child ?? "");
                              return <div className="intel-code-block"><div className="intel-code-toolbar"><span>{language}</span><button type="button" onClick={() => void copyCodeBlock(children)} aria-label="Copy code"><Copy size={13}/>{copiedCodeText === codeText ? "Copied" : "Copy code"}</button></div><pre>{children}</pre></div>;
                            },
                          }}
                        >
                          {item.text}
                        </ReactMarkdown>
                      ) : (
                        item.text || (
                          loading && item.role === "assistant" ? (
                            searchMode === "web" || searchMode === "deep" ? (
                              <div className={`research-progress-card ${searchMode === "deep" ? "deep" : "web"}`} role="status" aria-live="polite">
                                <div className="research-progress-top">
                                  <div className="research-orbit" aria-hidden="true">
                                    <span className="research-orbit-core"><Globe size={21} /></span>
                                    <i /><i /><i />
                                  </div>
                                  <div className="research-progress-copy">
                                    <strong>{searchMode === "deep" ? "Deep research in progress" : "Searching the web"}</strong>
                                    <span>{searchMode === "deep" ? "Exploring sources and connecting the key findings" : "Finding relevant pages and gathering useful sources"}</span>
                                  </div>
                                  <span className="research-live-pill"><span /> LIVE</span>
                                </div>
                                <div className="research-progress-track"><span /></div>
                                <div className="research-progress-foot">
                                  <span className="research-pulse-dots"><i /><i /><i /></span>
                                  {searchMode === "deep" ? "Researching · Reviewing · Synthesizing" : "Searching · Collecting · Preparing"}
                                </div>
                              </div>
                            ) : (
                              <span className="thinking-indicator">
                                <span /><span /><span /> Thinking...
                              </span>
                            )
                          ) : null
                        )
                      )}
                      {loading && item.role === "assistant" &&
                        index === messages.length - 1 && item.text && (
                          <span className="typing-cursor">▍</span>
                        )}
                    </div>

                    {item.role === "assistant" && item.attachment && (
                      <div className="generated-file-card">
                        <div className="generated-file-icon"><FileText size={21} /></div>
                        <div className="generated-file-info">
                          <strong>{item.attachment.name}</strong>
                          <span>{item.attachment.format.toUpperCase()} · {item.attachment.size ? `${(item.attachment.size / 1024).toFixed(1)} KB` : "Ready"}</span>
                        </div>
                        <button type="button" onClick={() => void downloadGeneratedFile(item.attachment!)}>
                          <Download size={16} /> Download
                        </button>
                      </div>
                    )}

                    {item.sentAt && item.text && (
                      <time className={`intel-message-time ${item.role}`} dateTime={new Date(item.sentAt).toISOString()} title={new Date(item.sentAt).toLocaleString()}>
                        {new Date(item.sentAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </time>
                    )}

                    {item.role === "user" && item.text && !loading && (
                      <div className="intel-message-actions">
                        <button onClick={() => void copyMessage(item.text, index)}>
                          {copiedIndex === index ? <Check size={15} /> : <Copy size={15} />}
                          {copiedIndex === index ? "Copied" : "Copy"}
                        </button>
                        {index === messages.length - 2 || index === messages.length - 1 ? (
                          <button onClick={() => editUserMessage(index)}>
                            <Pencil size={15} /> Edit & resend
                          </button>
                        ) : null}
                      </div>
                    )}

                    {item.role === "assistant" && item.text && (
                      <div className="intel-message-actions">
                        <button onClick={() => copyMessage(item.text, index)}>
                          {copiedIndex === index ? <Check size={15} /> : <Copy size={15} />}
                          {copiedIndex === index ? "Copied" : "Copy"}
                        </button>
                        <button onClick={() => speakMessage(item.text, index)}>
                          <Volume2 size={15} />
                          {speakingIndex === index ? "Stop audio" : "Read aloud"}
                        </button>
                        {!loading && index === messages.length - 1 && (
                          <button onClick={regenerate}>
                            <RefreshCw size={15} /> Regenerate
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </section>

        {error && (
          <div className="intel-error" role="alert">
            <span>{error}</span>
            {(error.includes("available for today") || error.includes("available for this plan period")) && <button type="button" onClick={() => navigate("/subscription")}>View plans</button>}
            <button onClick={() => setError("")} title="Dismiss error"><X size={15} /></button>
          </div>
        )}

        {/* COMPOSER */}
        <footer className="intel-input-area">
          <input
            ref={fileInputRef}
            type="file"
            hidden
            multiple
            accept=".pdf,.docx,.txt,.csv,.md,.json,.js,.jsx,.ts,.tsx,.py,.html,.css,.sql,.xml,.png,.jpg,.jpeg,.webp,.mp4"
            onChange={(event) => {
              addFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <input
            ref={imageInputRef}
            type="file"
            hidden
            multiple
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => {
              addFiles(event.target.files);
              event.target.value = "";
            }}
          />

          {selectedFiles.length > 0 && (
            <div className="selected-file-list enhanced-file-list" aria-label="Attached files">
              {selectedFiles.map((file, index) => (
                <div className="selected-file enhanced-file-card" key={`${file.name}-${file.size}-${file.lastModified}`}>
                  <div className="attachment-file-icon"><FileText size={19} /></div>
                  <div className="attachment-file-details">
                    <span className="attachment-file-name" title={file.name}>{file.name}</span>
                    <small>{formatFileSize(file.size)}</small>
                  </div>
                  <button type="button" onClick={() => removeFile(index)} title={`Remove ${file.name}`} aria-label={`Remove ${file.name}`} disabled={loading}><X size={15} /></button>
                </div>
              ))}
            </div>
          )}

          {loading && selectedFiles.length > 0 && (
            <div className="attachment-progress" role="status" aria-live="polite">
              <div className="attachment-progress-heading"><span>{uploadStatus || "Processing attachments…"}</span><strong>{uploadProgress}%</strong></div>
              <div className="attachment-progress-track"><span style={{ width: `${uploadProgress}%` }} /></div>
            </div>
          )}


          <div className="intel-input-box">
            <div className="plus-menu-wrapper">
              <button
                className="composer-plus"
                onClick={() => setPlusOpen((open) => !open)}
                title="Add files and tools"
                aria-expanded={plusOpen}
              >
                <Plus size={21} />
              </button>

              {plusOpen && (
                <div className="composer-menu composer-toolbox claude-plus-menu" role="menu" aria-label="Add to chat">
                  <div className="composer-menu-heading">ADD TO CHAT</div>
                  <button role="menuitem" onClick={() => { setPlusOpen(false); fileInputRef.current?.click(); }}>
                    <span className="composer-tool-icon files"><FileUp size={17}/></span><span className="composer-tool-copy"><strong>Upload files</strong><small>PDFs, documents, spreadsheets and code</small></span>
                  </button>
                  <button role="menuitem" onClick={() => { setPlusOpen(false); imageInputRef.current?.click(); }}>
                    <span className="composer-tool-icon image"><ImagePlus size={17}/></span><span className="composer-tool-copy"><strong>Add photos</strong><small>Attach images for analysis</small></span>
                  </button>
                  <div className="composer-menu-divider" />
                  <div className="composer-menu-heading">RESEARCH</div>
                  <button role="menuitem" onClick={() => { setSearchMode("web"); setPlusOpen(false); inputRef.current?.focus(); }}>
                    <span className="composer-tool-icon web"><Globe size={17}/></span><span className="composer-tool-copy"><strong>Web search</strong><small>Search the live web with source links</small></span><em className="composer-tool-status ready">Ready</em>
                  </button>
                  <button role="menuitem" onClick={() => { setSearchMode("deep"); setPlusOpen(false); inputRef.current?.focus(); }}>
                    <span className="composer-tool-icon research"><Telescope size={17}/></span><span className="composer-tool-copy"><strong>Deep research</strong><small>Explore a topic across sources</small></span><em className="composer-tool-status ready">Ready</em>
                  </button>
                  <div className="composer-menu-divider" />
                  <div className="composer-menu-heading">CREATE</div>
                  <button role="menuitem" onClick={() => { setPlusOpen(false); setMessage("Generate a PDF about "); inputRef.current?.focus(); }}><span className="composer-tool-icon documents"><FileDown size={17}/></span><span className="composer-tool-copy"><strong>PDF Generator</strong><small>Create and download a polished PDF</small></span><em className="composer-tool-status ready">Ready</em></button>
                  <button role="menuitem" onClick={() => { setPlusOpen(false); setMessage("Help me create a polished document. Ask for the document type, audience and purpose."); inputRef.current?.focus(); }}><span className="composer-tool-icon documents"><FileText size={17}/></span><span className="composer-tool-copy"><strong>Document</strong><small>Draft, rewrite and refine</small></span></button>
                  <button role="menuitem" onClick={() => { setPlusOpen(false); setMessage("Help me create or analyse a spreadsheet. Ask for the data and desired output."); inputRef.current?.focus(); }}><span className="composer-tool-icon sheets"><FileSpreadsheet size={17}/></span><span className="composer-tool-copy"><strong>Spreadsheet</strong><small>Analyse and organise data</small></span></button>
                  <button role="menuitem" onClick={() => { setPlusOpen(false); setMessage("Help me create a presentation. Ask for the topic, audience and slide count."); inputRef.current?.focus(); }}><span className="composer-tool-icon slides"><Presentation size={17}/></span><span className="composer-tool-copy"><strong>Presentation</strong><small>Build a slide deck</small></span></button>
                  <div className="composer-menu-divider" />
                  <div className="composer-menu-heading">CONNECT YOUR TOOLS</div>
                  <button role="menuitem" onClick={() => { setPlusOpen(false); setIntegrationsOpen(true); }}><span className="composer-tool-icon integrations"><Blocks size={17}/></span><span className="composer-tool-copy"><strong>Connect apps & tools</strong><small>Gmail, Drive, Calendar, GitHub, MCP…</small></span><b className="composer-menu-arrow">›</b></button>
                </div>
              )}
            </div>

            <textarea
              ref={inputRef}
              placeholder="Message Jeev IntelAura..."
              value={message}
              rows={1}
              disabled={loading}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void handleSend();
                }
              }}
            />

            <button
              className={`composer-mic ${listening ? "recording" : ""}`}
              onClick={startVoiceInput}
              title={listening ? "Stop voice typing" : "Voice typing"}
              aria-label={listening ? "Stop voice typing" : "Start voice typing"}
            >
              {listening ? <MicOff size={19} /> : <Mic size={19} />}
            </button>

            {loading ? (
              <button className="intel-send-button stop" onClick={stopGeneration} title="Stop generating">
                <Square size={17} />
              </button>
            ) : (
              <button
                className="intel-send-button"
                onClick={() => void handleSend()}
                disabled={!message.trim() && selectedFiles.length === 0}
                title="Send message"
              >
                <Send size={19} />
              </button>
            )}
          </div>

          <div className="voice-control-bar">
            <label className="search-mode-picker" title="Choose how IntelAura should respond">
              <Search size={15} />
              <select value={searchMode} onChange={(event) => setSearchMode(event.target.value as "quick" | "web" | "deep")} aria-label="Search mode">
                <option value="quick">Quick answer</option>
                <option value="web">Live web search</option>
                <option value="deep">Deep research</option>
              </select>
            </label>
            <button
              type="button"
              className={`voice-mode-toggle ${voiceMode ? "active" : ""}`}
              onClick={() => {
                if (voiceMode) {
                  setVoiceMode(false);
                  speechRef.current?.stop();
                  window.speechSynthesis?.cancel();
                  setListening(false);
                  setSpeakingIndex(null);
                } else {
                  setVoiceMode(true);
                  setAutoSpeak(true);
                  window.setTimeout(() => startVoiceInput(), 80);
                }
              }}
              aria-pressed={voiceMode}
              title="Enable hands-free voice conversation"
            >
              <Headphones size={16} />
              {voiceMode ? "Voice mode on" : "Voice conversation"}
            </button>
            <label className="voice-setting">
              <Languages size={15} />
              <span>Language</span>
              <select
                value={voiceLanguage}
                onChange={(event) => setVoiceLanguage(event.target.value)}
                aria-label="Voice language"
              >
                <option value="en-IN">English (India)</option>
                <option value="en-US">English (US)</option>
                <option value="ta-IN">Tamil</option>
                <option value="hi-IN">Hindi</option>
                <option value="es-ES">Spanish</option>
                <option value="fr-FR">French</option>
                <option value="de-DE">German</option>
                <option value="ja-JP">Japanese</option>
                <option value="ar-SA">Arabic</option>
              </select>
            </label>
            <label className="voice-setting">
              <Volume2 size={15} />
              <span>Speed</span>
              <select
                value={speechRate}
                onChange={(event) => setSpeechRate(Number(event.target.value))}
                aria-label="Speech playback speed"
              >
                <option value={0.8}>0.8×</option>
                <option value={1}>1×</option>
                <option value={1.2}>1.2×</option>
                <option value={1.4}>1.4×</option>
              </select>
            </label>
            <label className="voice-auto-speak">
              <input
                type="checkbox"
                checked={autoSpeak}
                onChange={(event) => setAutoSpeak(event.target.checked)}
              />
              Read AI replies aloud
            </label>
          </div>


          <p className="chat-attachment-note">
            {selectedFiles.length > 0
              ? `${selectedFiles.length}/3 files attached · 10 MB maximum per file. Drag and drop files into the chat to add more.`
              : voiceMode
                ? (listening ? "Listening… speak now. Your message will be sent when you finish." : "Voice conversation is on. Tap the microphone and speak.")
                : "AI can make mistakes. Verify important information."}
          </p>

          {mcpOpen && (
            <div className="mcp-panel">
              <div className="mcp-panel-header">
                <div><Wrench size={18} /><strong>MCP Tools</strong></div>
                <button onClick={() => setMcpOpen(false)} title="Close MCP panel"><X size={18} /></button>
              </div>
              <p>Manage MCP server connections from the Tools page. The backend supports secure server registration, discovery and explicitly approved tool execution.</p>
              <div className="mcp-server-toolbar"><span>MCP server management</span><button type="button" onClick={() => { setMcpOpen(false); navigate("/tools?tab=custom"); }}><Plus size={14}/> Manage servers</button></div>
              {mcpServers.length === 0 ? <div className="mcp-empty"><Wrench size={25}/><strong>No MCP servers added</strong><span>Add a trusted server in More Tools, then choose Connect &amp; discover to make its tools available.</span></div> : <div className="mcp-server-list">{mcpServers.map(server => <div className="mcp-server-item" key={server.id}><div><strong>{server.name}</strong><small>{server.url}</small><em>{server.transport} · saved to your account · manage connection in More Tools</em></div></div>)}</div>}
            </div>
          )}
        </footer>
      </main>

      {/* RIGHT: PREMIUM INTELAURA LAUNCHPAD */}
      {rightOpen && (
        <aside className="intel-right-sidebar premium-launchpad">
          <div className="launchpad-topline">
            <div className="launchpad-brand-mark"><Sparkles size={17} /></div>
            <div className="launchpad-heading"><span>JEEV SPACE</span><h3>Launchpad</h3></div>
            <button className="panel-toggle" onClick={() => setRightOpen(false)} title="Close workspace"><PanelRightClose size={18} /></button>
          </div>

          <section className="launchpad-hero">
            <div className="launchpad-hero-glow" />
            <span className="launchpad-kicker">YOUR CREATIVE SPACE</span>
            <h2>Make something<br/><em>extraordinary.</em></h2>
            <p>Choose a starting point and let IntelAura help you build it.</p>
            <div className="launchpad-orbit"><Sparkles size={25}/></div>
          </section>

          <div className="launchpad-section-heading"><div><span>01 / CREATE</span><h4>Creative studios</h4></div><span className="launchpad-count">04</span></div>
          <div className="launchpad-studio-grid">
            <button className="launchpad-studio studio-image" onClick={() => { setMessage("Help me create an image concept and a detailed generation prompt. Ask for any missing visual details first."); inputRef.current?.focus(); }}>
              <span className="launchpad-studio-icon"><ImagePlus size={20}/></span><strong>Image</strong><small>Visual concepts</small><span className="launchpad-arrow">↗</span>
            </button>
            <button className="launchpad-studio studio-doc" onClick={() => { setMessage("Help me create a polished document. Ask what type of document I need, its audience and purpose, then draft it."); inputRef.current?.focus(); }}>
              <span className="launchpad-studio-icon"><FileText size={20}/></span><strong>Documents</strong><small>Write & refine</small><span className="launchpad-arrow">↗</span>
            </button>
            <button className="launchpad-studio studio-pdf" onClick={() => { setMessage("Generate a PDF about "); inputRef.current?.focus(); }}>
              <span className="launchpad-studio-icon"><FileDown size={20}/></span><strong>PDF Generator</strong><small>Create & download</small><span className="launchpad-arrow">â†—</span>
            </button>
            <button className="launchpad-studio studio-idea" onClick={() => { setMessage("Act as my creative strategist. Help me explore ideas, compare them and turn the strongest idea into an actionable plan."); inputRef.current?.focus(); }}>
              <span className="launchpad-studio-icon"><WandSparkles size={20}/></span><strong>Ideas</strong><small>Explore & invent</small><span className="launchpad-arrow">↗</span>
            </button>
          </div>

          <div className="launchpad-section-heading launchpad-tools-heading"><div><span>02 / COMMAND CENTRE</span><h4>AI workspace</h4></div><span className="launchpad-count">LIVE</span></div>
          <div className="command-status-grid"><div><span className="command-status-dot"/><small>AI CHAT</small><strong>Ready</strong></div><div><span className="command-status-dot"/><small>WEB SEARCH</small><strong>Ready</strong></div></div>
          <button className="launchpad-row command-row" onClick={() => setMcpOpen(true)}><span className="launchpad-row-icon mcp"><Wrench size={18}/></span><span><strong>MCP integrations</strong><small>{mcpServers.length} server configuration{mcpServers.length === 1 ? "" : "s"}</small></span><b>›</b></button>
          <button className="launchpad-row command-row" onClick={() => { setSearchMode("web"); inputRef.current?.focus(); }}><span className="launchpad-row-icon web"><Search size={18}/></span><span><strong>Web search mode</strong><small>Live Google Search grounding is enabled</small></span><b>›</b></button>
          <button className="launchpad-row command-row" onClick={() => { setSearchMode("deep"); inputRef.current?.focus(); }}><span className="launchpad-row-icon research"><Sparkles size={18}/></span><span><strong>Deep research</strong><small>Prepare structured research tasks</small></span><b>›</b></button>
          <div className="launchpad-section-heading launchpad-tools-heading"><div><span>03 / YOUR SPACE</span><h4>Workspace tools</h4></div></div>
          <button className="launchpad-row" onClick={() => fileInputRef.current?.click()}><span className="launchpad-row-icon files"><FolderOpen size={18}/></span><span><strong>My files</strong><small>Attach a file to this conversation</small></span><b>›</b></button>
          <button className="launchpad-row" onClick={() => { setLeftOpen(true); setSearch(""); }}><span className="launchpad-row-icon activity"><Clock size={18}/></span><span><strong>Recent activity</strong><small>Find your saved conversations</small></span><b>›</b></button>
          <button className="launchpad-row" onClick={() => setSettingsOpen(true)}><span className="launchpad-row-icon preferences"><Settings size={18}/></span><span><strong>Preferences</strong><small>Personalise your AI workspace</small></span><b>›</b></button>

          <div className="launchpad-bottom-card"><div className="launchpad-bottom-symbol"><Sparkles size={17}/></div><div><strong>One space. More possibilities.</strong><span>Your tools, ideas and conversations together.</span></div></div>
        </aside>
      )}

      {integrationsOpen && (
        <div className="ia-modal-backdrop integration-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIntegrationsOpen(false); }}>
          <section className="ia-settings-modal ia-integration-modal" role="dialog" aria-modal="true" aria-labelledby="ia-integrations-title">
            <div className="ia-settings-heading">
              <div><span>JEEV SPACE INTELAURA · CONNECTORS</span><h2 id="ia-integrations-title">Connect your tools</h2><p>Choose the apps Jeev Space IntelAura may use. Provider sign-in and secure OAuth setup are required before an app can access your account.</p></div>
              <button type="button" onClick={() => setIntegrationsOpen(false)} aria-label="Close integrations"><X size={19}/></button>
            </div>
            <label className="ia-integration-search"><Search size={16}/><input value={integrationSearch} onChange={e => setIntegrationSearch(e.target.value)} placeholder="Search apps and integrations" /></label>
            <div className="ia-integration-categories" role="tablist" aria-label="Integration categories">
              {["All", "Google", "Microsoft", "Development", "Communication", "Productivity", "Storage", "Research", "Automation", "AI", "Extensions"].map(category => (
                <button type="button" role="tab" aria-selected={integrationCategory === category} className={integrationCategory === category ? "active" : ""} key={category} onClick={() => setIntegrationCategory(category)}>{category}</button>
              ))}
            </div>
            {connectorNotice && <div className="ia-connector-notice" role="status"><span>{connectorNotice}</span><button type="button" onClick={() => setConnectorNotice("")} aria-label="Dismiss connector message"><X size={15}/></button></div>}
            <div className="ia-integration-list">
              {[
                {name:"Gmail",group:"Google",desc:"Connect through Google OAuth for read-only mailbox access. Sending and modifying email are not enabled.",perms:["Search emails","Read email content (read-only)"]},
                {name:"Google Calendar",group:"Google",desc:"View calendars and manage events with approval.",perms:["View events","Create events (confirm each create)"]},
                {name:"Google Drive",group:"Google",desc:"Search, read and organise authorised files.",perms:["Search files","Read selected files","Create or edit files (confirm each write)"]},
                {name:"Google Docs",group:"Google",desc:"Create, read and edit documents after connection.",perms:["Read documents","Create documents (confirm each create)","Edit documents (confirm each edit)"]},
                {name:"Google Sheets",group:"Google",desc:"Read and update spreadsheets with approval.",perms:["Read spreadsheets","Create spreadsheets (confirm each create)","Edit cells (confirm each write)"]},
                {name:"Google Contacts",group:"Google",desc:"Find authorised contacts and profile details.",perms:["Search contacts","Read contact details"]},
                {name:"Microsoft Outlook",group:"Microsoft",desc:"Search email and manage messages with confirmation.",perms:["Search email","Read email content","Send email (confirm each send)"]},
                {name:"Microsoft OneDrive",group:"Microsoft",desc:"Search and read files in your authorised storage.",perms:["Search files","Read selected files","Create or edit files (confirm each write)"]},
                {name:"Microsoft Teams",group:"Microsoft",desc:"Find team conversations and channels.",perms:["Search messages","Read channel content","Send messages (confirm each send)"]},
                {name:"GitHub",group:"Development",desc:"Inspect repositories, issues, pull requests and code.",perms:["Read repositories","Read issues and pull requests","Create or update issues (confirm each write)"]},
                {name:"GitLab",group:"Development",desc:"Access authorised projects, issues and merge requests.",perms:["Read projects","Read issues and merge requests","Create issues (confirm each create)"]},
                {name:"Bitbucket",group:"Development",desc:"Browse repositories, branches and pull requests.",perms:["Read repositories","Read pull requests"]},
                {name:"Slack",group:"Communication",desc:"Search messages and channels you authorise.",perms:["Search messages","Read channel content","Send messages (confirm each send)"]},
                {name:"Discord",group:"Communication",desc:"Access selected servers and channels through a bot.",perms:["Read selected channels","Send messages (confirm each send)"]},
                {name:"Telegram",group:"Communication",desc:"Connect a Telegram bot for approved messaging workflows.",perms:["Receive bot messages","Send messages (confirm each send)"]},
                {name:"Notion",group:"Productivity",desc:"Search and read pages; edits require approval.",perms:["Search pages","Read pages","Create or edit pages (confirm each write)"]},
                {name:"Trello",group:"Productivity",desc:"Manage boards, cards and task lists.",perms:["Read boards and cards","Create cards (confirm each create)","Update cards (confirm each update)"]},
                {name:"Asana",group:"Productivity",desc:"Find projects and tasks and manage approved updates.",perms:["Read projects and tasks","Create tasks (confirm each create)","Update tasks (confirm each update)"]},
                {name:"Jira",group:"Productivity",desc:"Search issues and manage authorised project work.",perms:["Search issues","Read project details","Create or update issues (confirm each write)"]},
                {name:"Linear",group:"Productivity",desc:"Search teams, projects and issues.",perms:["Read issues","Create issues (confirm each create)","Update issues (confirm each update)"]},
                {name:"Dropbox",group:"Storage",desc:"Search and read files in connected Dropbox folders.",perms:["Search files","Read selected files","Create or edit files (confirm each write)"]},
                {name:"Box",group:"Storage",desc:"Access authorised enterprise files and folders.",perms:["Search files","Read selected files","Upload files (confirm each upload)"]},
                {name:"Tavily",group:"Research",desc:"Web search and source discovery for research workflows.",perms:["Search the web","Extract page content"]},
                {name:"Wikipedia",group:"Research",desc:"Look up encyclopaedia articles and references.",perms:["Search articles","Read article content"]},
                {name:"arXiv",group:"Research",desc:"Find and read academic preprints.",perms:["Search papers","Read paper metadata and abstracts"]},
                {name:"OpenAI API",group:"AI",desc:"Use models through your own API account and billing.",perms:["Send prompts to selected models"]},
                {name:"Anthropic API",group:"AI",desc:"Use Claude models through your own API account.",perms:["Send prompts to selected models"]},
                {name:"Hugging Face",group:"AI",desc:"Discover and use authorised models and endpoints.",perms:["Search models","Use configured inference endpoints"]},
                {name:"n8n",group:"Automation",desc:"Trigger workflows you configure and authorise.",perms:["List workflows","Trigger approved workflows"]},
                {name:"Zapier",group:"Automation",desc:"Connect approved automations and app actions.",perms:["View connected actions","Trigger approved actions"]},
                {name:"Make",group:"Automation",desc:"Run approved scenarios in your Make account.",perms:["View scenarios","Run approved scenarios"]},
                {name:"MCP servers",group:"Extensions",desc:"Connect external tools through the Model Context Protocol.",perms:["Discover available tools","Run read-only tools","Run write tools (confirm each run)"]},
              ].filter(app => (integrationCategory === "All" || app.group === integrationCategory) && `${app.name} ${app.group} ${app.desc}`.toLowerCase().includes(integrationSearch.toLowerCase())).map(app => {
                const connection = getConnectorStatus(app.name);
                const connectionLabel = connection.connected ? "Connected" : connection.ready ? "Ready" : connection.mcpRequired ? "MCP setup" : connection.configured ? "Connect" : "Admin setup";
                return <article className="ia-integration-card" key={app.name}>
                  <div className="ia-integration-card-top"><div><strong>{app.name}</strong><span>{app.group}</span></div><div className="ia-integration-card-actions"><em className={connection.connected ? "connected" : connection.ready || connection.configured ? "available" : "setup"}>{connectionLabel}</em>{!connection.connected && <button type="button" className="ia-integration-plus" title={connection.mcpRequired ? `Set up ${app.name} through MCP` : `Connect ${app.name}`} aria-label={connection.mcpRequired ? `Set up ${app.name} through MCP` : `Connect ${app.name}`} onClick={() => handleConnectorClick(app.name)}><Plus size={16}/></button>}</div></div>
                  <p>{app.desc}</p>
                  {app.name !== "Gmail" && <details><summary>{connection.connected ? "Connection details" : "What this connector can do"}</summary><div className="ia-integration-permissions">{app.perms.map(permission => <label key={`${app.name}:${permission}`}><span>{permission}</span></label>)}</div></details>}
                  <button type="button" className="ia-integration-connect available" onClick={() => handleConnectorClick(app.name)} title={connection.connected ? `Manage ${app.name}` : app.name === "Tavily" ? "Use live web search" : app.name === "MCP servers" ? "Manage MCP server connections" : connection.mcpRequired ? `Set up ${app.name} through MCP` : connection.configured ? `Connect ${app.name}` : `View ${app.name} setup steps`}>{app.name === "Gmail" ? (googleConnected ? `Connected · ${googleEmail || "Google"}` : "+ Connect Gmail") : connection.connected ? `Manage ${app.name}` : app.name === "MCP servers" ? "+ Manage MCP servers" : app.name === "Tavily" ? "+ Use live web search" : connection.mcpRequired ? `+ Set up ${app.name} with MCP` : connection.configured ? `+ Connect ${app.name}` : `View ${app.name} setup`}</button>
                </article>;
              })}
            </div>
            <div className="ia-integration-footer"><span>Choose an app’s plus button to start its individual connection. Google services use Google OAuth; supported providers open their setup in Tools. Apps without a direct connector can be added through a compatible MCP server.</span><button type="button" className="ia-settings-done" onClick={() => setIntegrationsOpen(false)}>Done</button></div>
          </section>
        </div>
      )}

      {settingsOpen && (
        <div className="ia-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}>
          <section className="ia-settings-modal ia-settings-pro" role="dialog" aria-modal="true" aria-labelledby="ia-settings-title">
            <div className="ia-settings-heading">
              <div><span>JEEV SPACE INTELAURA · CONTROL CENTRE</span><h2 id="ia-settings-title">Settings</h2><p>Personalise your workspace and manage your experience.</p></div>
              <button type="button" onClick={() => setSettingsOpen(false)} aria-label="Close settings"><X size={19} /></button>
            </div>
            <div className="ia-settings-layout">
              <nav className="ia-settings-nav" aria-label="Settings categories">
                {[
                  ["General", "Appearance & language"], ["Personalization", "Response preferences"],
                  ["Memory", "Remembering preferences"], ["Voice", "Speech & microphone"],
                  ["Plugins", "Apps & connections"], ["Capabilities", "What IntelAura can do"],
                  ["Notifications", "Alerts & updates"], ["Data Controls", "History & exports"],
                  ["Security", "Privacy & sessions"], ["Account", "Profile information"],
                ].map(([name, hint]) => <button type="button" key={name} className={settingsTab === name ? "active" : ""} onClick={() => setSettingsTab(name)}><strong>{name}</strong><span>{hint}</span></button>)}
              </nav>
              <div className="ia-settings-content">
                {settingsTab === "General" && <><div className="ia-settings-section-title"><span>WORKSPACE</span><h3>General preferences</h3><p>Choose how Jeev Space IntelAura looks and behaves.</p></div><div className="ia-settings-info-card"><strong>Appearance</strong><span>Aurora Dark · Midnight navy with violet and cyan accents</span><em>Current theme</em></div><div className="ia-settings-info-card"><strong>Interface language</strong><span>English</span><em>Current language</em></div><div className="ia-settings-info-card"><strong>Chat experience</strong><span>Streaming responses and Markdown formatting</span><em>Enabled by your current chat interface</em></div></>}
                {settingsTab === "General" && <><div className="ia-settings-row"><div><strong>Larger text</strong><span>Make the workspace more comfortable to read.</span></div><button type="button" className={`ia-switch ${largeText ? "on" : ""}`} aria-label="Larger interface text" aria-pressed={largeText} onClick={() => setLargeText((value) => !value)}><i /></button></div><div className="ia-settings-row"><div><strong>Reduce animation</strong><span>Use fewer movement effects around the workspace.</span></div><button type="button" className={`ia-switch ${reduceMotion ? "on" : ""}`} aria-label="Reduce interface animation" aria-pressed={reduceMotion} onClick={() => setReduceMotion((value) => !value)}><i /></button></div></>}
                {settingsTab === "General" && <div className="ia-settings-controls"><label className="ia-settings-select"><span>Color theme</span><select value={preferences.theme} onChange={(event) => setPreferences((current) => ({ ...current, theme: event.target.value as "dark" | "light" }))}><option value="dark">Aurora dark</option><option value="light">Bright light</option></select></label><label className="ia-settings-select"><span>AI reply language</span><select value={preferences.replyLanguage} onChange={(event) => setPreferences((current) => ({ ...current, replyLanguage: event.target.value }))}><option>English</option><option>Tamil</option><option>Hindi</option><option>Spanish</option><option>French</option><option>German</option><option>Japanese</option><option>Arabic</option></select></label><p className="ia-settings-note">Language changes the assistant's replies. Some interface labels are still shown in English.</p></div>}
                {settingsTab === "Personalization" && <div className="ia-settings-controls"><div className="ia-settings-section-title"><span>YOUR EXPERIENCE</span><h3>Personalization</h3><p>Make IntelAura feel more like your helper.</p></div><label className="ia-settings-select"><span>What should IntelAura call you?</span><input value={preferences.nickname} maxLength={60} placeholder={user?.name || "Your nickname"} onChange={(event) => setPreferences((current) => ({ ...current, nickname: event.target.value }))} /></label><label className="ia-settings-select"><span>Assistant personality</span><select value={preferences.personality} onChange={(event) => setPreferences((current) => ({ ...current, personality: event.target.value }))}><option>Friendly and clear</option><option>Patient tutor</option><option>Curious explorer</option><option>Direct and concise</option></select></label><div className="ia-settings-row"><div><strong>Summarize mode</strong><span>Start with a short summary and keep answers easy to scan.</span></div><button type="button" className={`ia-switch ${preferences.summarizeMode ? "on" : ""}`} aria-label="Summarize mode" aria-pressed={preferences.summarizeMode} onClick={() => setPreferences((current) => ({ ...current, summarizeMode: !current.summarizeMode }))}><i /></button></div><p className="ia-settings-note">These choices are included in future AI Chat requests and saved in this browser for your signed-in account.</p></div>}
                {settingsTab === "Personalization" && <label className="ia-settings-field">Extra response preferences<textarea value={preferences.responseStyle} maxLength={1000} onChange={(event) => setPreferences((current) => ({ ...current, responseStyle: event.target.value }))} rows={3} placeholder="Example: Use simple words and show one example when teaching me." /></label>}
                {settingsTab === "Memory" && <><div className="ia-settings-section-title"><span>PERSONAL CONTEXT</span><h3>What should IntelAura remember?</h3><p>Add facts or preferences you want the assistant to use in future chats.</p></div><label className="ia-settings-field">Your saved memory<textarea value={preferences.memory} maxLength={2500} rows={7} placeholder="For example: I am learning JavaScript. Explain new ideas in simple English and include small examples. I prefer vegetarian recipes." onChange={(event) => setPreferences((current) => ({ ...current, memory: event.target.value }))} /></label><div className="ia-settings-row"><div><strong>Memory status</strong><span>{preferences.memory.trim() ? "This context will be included with your future AI Chat requests." : "Add something above to personalise future AI Chat replies."}</span></div><em className="ia-memory-status">{preferences.memory.trim() ? "On" : "Empty"}</em></div><button type="button" className="ia-settings-account-link" onClick={() => setPreferences((current) => ({ ...current, memory: "" }))} disabled={!preferences.memory}>Clear saved memory</button><p className="ia-settings-note">Memory is saved in this browser for your account and sent with AI Chat requests. It is not a server-side cross-device memory.</p></>}
                {settingsTab === "Voice" && <><div className="ia-settings-section-title"><span>AUDIO EXPERIENCE</span><h3>Voice settings</h3><p>Configure voice input and spoken AI responses.</p></div><div className="ia-settings-row"><div><strong>Voice conversation mode</strong><span>Keep speech recognition active until you stop it.</span></div><button type="button" className={`ia-switch ${voiceMode ? "on" : ""}`} aria-pressed={voiceMode} onClick={() => { if (voiceMode) { setVoiceMode(false); speechRef.current?.stop(); setListening(false); window.speechSynthesis?.cancel(); } else { setVoiceMode(true); setAutoSpeak(true); window.setTimeout(() => startVoiceInput(), 80); } }}><i /></button></div><div className="ia-settings-row"><div><strong>Speak AI replies</strong><span>Read assistant responses aloud in voice mode.</span></div><button type="button" className={`ia-switch ${autoSpeak ? "on" : ""}`} aria-pressed={autoSpeak} onClick={() => setAutoSpeak(v => !v)}><i /></button></div><label className="ia-settings-select"><span>Speech language</span><select value={voiceLanguage} onChange={(event) => setVoiceLanguage(event.target.value)}><option value="en-IN">English (India)</option><option value="en-US">English (US)</option><option value="ta-IN">Tamil</option><option value="hi-IN">Hindi</option></select></label><label className="ia-settings-select"><span>Speech rate · {speechRate.toFixed(1)}×</span><input type="range" min="0.7" max="1.5" step="0.1" value={speechRate} onChange={(event) => setSpeechRate(Number(event.target.value))} /></label><div className="ia-settings-info-card"><strong>Microphone status</strong><span>{listening ? "Listening for speech" : "Microphone is not currently listening"}</span><em>{listening ? "Active" : "Standby"}</em></div><p className="ia-settings-note">Voice recognition availability depends on browser support and microphone permissions. Use the latest Chrome or Edge over localhost or HTTPS.</p></>}
                {settingsTab === "Plugins" && <><div className="ia-settings-section-title"><span>CONNECT YOUR WORKSPACE</span><h3>Plugins &amp; apps</h3><p>Connect trusted services and add extensions to your workspace.</p></div><div className="ia-settings-info-card"><strong>Google apps</strong><span>{googleConnected ? `Connected${googleEmail ? ` as ${googleEmail}` : ""}` : "Connect Gmail, Drive and Calendar with Google sign-in."}</span><em>{googleConnected ? "Connected" : "Optional"}</em></div><div className="ia-settings-info-card"><strong>Custom MCP tools</strong><span>{mcpServers.length ? `${mcpServers.length} server${mcpServers.length === 1 ? "" : "s"} saved` : "Connect compatible tools and services."}</span><em>More Tools</em></div><button type="button" className="ia-settings-account-link" onClick={() => { setSettingsOpen(false); navigate("/tools"); }}>Explore plugins &amp; connections</button></>}
                {settingsTab === "Capabilities" && <><div className="ia-settings-section-title"><span>YOUR WORKSPACE</span><h3>What IntelAura can do</h3><p>Explore the tools available to you.</p></div><div className="ia-settings-info-card"><strong>Chat, research &amp; documents</strong><span>Ask questions, search the web, analyze uploads and create PDFs or presentations.</span><em>Open AI Chat</em></div><div className="ia-settings-info-card"><strong>Create &amp; build</strong><span>Generate images and videos, work with code, or use voice chat.</span><em>Creative tools</em></div><div className="ia-settings-info-card"><strong>Play &amp; plan</strong><span>Play games or keep personal notes with reminders.</span><em>Notes &amp; Games</em></div><button type="button" className="ia-settings-account-link" onClick={() => { setSettingsOpen(false); navigate("/tools"); }}>Browse all capabilities</button></>}
                {settingsTab === "Notifications" && <><div className="ia-settings-section-title"><span>UPDATES</span><h3>Notifications</h3><p>Choose how you hear about reminders and updates.</p></div><div className="ia-settings-info-card"><strong>Notes reminders</strong><span>Notes can show an in-app reminder and request browser permission for a notification while the app is open.</span><em>Available in Notes</em></div><div className="ia-settings-info-card"><strong>Background push alerts</strong><span>Reminders are not delivered when this app is fully closed.</span><em>Not available</em></div><button type="button" className="ia-settings-account-link" onClick={() => { setSettingsOpen(false); navigate("/notes"); }}>Manage notes reminders</button></>}
                {settingsTab === "Data Controls" && <><div className="ia-settings-section-title"><span>YOUR DATA</span><h3>Privacy &amp; history</h3><p>Review and manage the data this workspace can control.</p></div><div className="ia-settings-info-card"><strong>Saved conversations</strong><span>Chat history is stored in your signed-in account. Export the current conversation or remove it below.</span><em>{sessions.length} in this chat list</em></div><div className="ia-settings-info-card"><strong>Personal memory &amp; preferences</strong><span>Saved locally in this browser under your signed-in account and included in AI Chat requests.</span><em>Browser storage</em></div><button type="button" className="ia-settings-account-link" onClick={exportConversation} disabled={messages.length === 0}>Download current conversation</button><button type="button" className="ia-settings-account-link danger" onClick={() => { if (activeSession && window.confirm("Delete this conversation from your account history?")) void deleteSession(activeSession); }} disabled={!activeSession}>Delete current conversation</button><p className="ia-settings-note">This screen can export or delete the current conversation. Account-wide data export and deletion are not available in this build.</p></>}
                {settingsTab === "Security" && <><div className="ia-settings-section-title"><span>ACCOUNT PROTECTION</span><h3>Privacy &amp; security</h3><p>Security features currently available in this build.</p></div><div className="ia-settings-info-card"><strong>Signed-in session</strong><span>Authentication uses the existing backend session cookie.</span><em>Connected</em></div><div className="ia-settings-info-card"><strong>Multi-factor authentication</strong><span>Not implemented in this build.</span><em>Not available</em></div></>}
                {settingsTab === "Account" && <><div className="ia-settings-section-title"><span>YOUR PROFILE</span><h3>Account</h3><p>Account profile and subscription information.</p></div><div className="ia-settings-info-card"><strong>Profile</strong><span>Profile details are managed by your existing sign-in account.</span><em>Account connected</em></div><div className="ia-settings-info-card"><strong>Plan, usage & billing</strong><span>View your current subscription, plan allowances, daily usage, and available upgrade options.</span><button type="button" className="ia-settings-account-link" onClick={() => { setSettingsOpen(false); navigate("/subscription"); }}>Open subscription management</button></div></>}
              </div>
            </div>
            <div className="ia-settings-bottom"><span>Some account features are marked unavailable until their backend is implemented.</span><button type="button" className="ia-settings-done" onClick={() => setSettingsOpen(false)}>Done</button></div>
          </section>
        </div>
      )}
    </div>
  );
}

export default Chat;

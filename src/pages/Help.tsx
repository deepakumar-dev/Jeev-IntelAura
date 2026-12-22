import { Link } from "react-router-dom";
import { ArrowLeft, BookOpen, Code2, FileText, Gamepad2, Gauge, MessageSquare, Mic, Search, Settings, ShieldCheck, Sparkles, StickyNote } from "lucide-react";
import "./Help.css";

const helpTopics = [
  { icon: MessageSquare, title: "AI Chat", text: "Ask questions, keep conversations, attach files for analysis, or choose live web and deep-research modes.", to: "/chat", action: "Open Chat" },
  { icon: Code2, title: "Code Assistant", text: "Build, debug, review, explain code, or draft tests. Paste relevant snippets; the assistant cannot currently inspect or edit your project files.", to: "/code", action: "Open coding workspace" },
  { icon: Mic, title: "Voice Assistant", text: "Use browser speech recognition and speech playback where supported. The page asks for microphone consent first.", to: "/voice", action: "Open Voice" },
  { icon: Search, title: "Research & Web", text: "Use source-oriented live web or deep research modes from Chat. Results and capabilities depend on the configured backend.", to: "/chat?mode=deep", action: "Start research" },
  { icon: FileText, title: "Documents", text: "Open Chat’s file picker to attach a supported document for analysis. Generated PDFs and presentations are available through Chat prompts.", to: "/chat?upload=1", action: "Analyze a document" },
  { icon: ShieldCheck, title: "Apps and integrations", text: "Manage provider connections and trusted MCP servers in More Tools. Provider OAuth credentials and provider-specific API support may be required.", to: "/tools", action: "Open More Tools" },
  { icon: Gamepad2, title: "Games & Puzzles", text: "Try quick, friendly games while you take a break, from Snake to memory matching.", to: "/games", action: "Choose a game" },
  { icon: Gauge, title: "Plan & usage", text: "See your current plan, feature allowances, usage counters and available upgrade options.", to: "/subscription", action: "View plan & usage" },
  { icon: Settings, title: "Workspace settings", text: "Adjust voice preferences, text size, animation and other workspace settings.", to: "/chat?settings=1", action: "Open settings" },
  { icon: StickyNote, title: "Notes & Reminders", text: "Keep a personal task list and get an in-app or browser nudge when a reminder is due.", to: "/notes", action: "Open your planner" },
];

export default function Help() {
  return <main className="help-page"><header className="help-topbar"><Link to="/" className="help-back"><ArrowLeft size={17}/> Dashboard</Link><span><BookOpen size={17}/> INTELAURA · HELP CENTER</span><Link to="/chat">Ask AI Chat <MessageSquare size={15}/></Link></header><div className="help-content"><section className="help-hero"><div className="help-hero-icon"><Sparkles size={24}/></div><span>HELP &amp; SUPPORT</span><h1>Find your next step.</h1><p>Quick guides to the tools available in your Jeev IntelAura workspace.</p></section><section className="help-grid">{helpTopics.map(({icon:Icon,title,text,to,action})=><article className="help-card" key={title}><span className="help-card-icon"><Icon size={20}/></span><h2>{title}</h2><p>{text}</p><Link to={to}>{action}<ArrowLeft size={14}/></Link></article>)}</section><footer className="help-footer">Some capabilities depend on external providers and server-side configuration. The workspace shows setup requirements when a provider is not configured.</footer></div></main>;
}

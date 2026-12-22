import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight, ArrowUpRight, BookOpen, Bot, Brain, CheckCircle2,
  Code2, FileText, Gamepad2, GraduationCap, Image as ImageIcon,
  Lightbulb, MessageCircle, Mic, Palette, Search, Sparkles,
  Video, WandSparkles, Globe2, Zap, Crown, Clock3, BellRing,
  Heart, Compass, Rocket,
} from "lucide-react";
import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/api";
import robotImage from "../assets/intelaura-robot-cutout.png";
import "./DashBoard.css";

type Tool = {
  title: string;
  description: string;
  icon: typeof MessageCircle;
  tone: string;
  tag?: string;
  available?: boolean;
};

type RecentChat = { id: number; title: string; updatedAt: number };
type DashboardUsage = {
  plan: { name: string };
  usage: Record<string, { tracked: boolean; limit: number | null; used: number; remaining: number | null }>;
};
type LocalReminder = { id: string; title: string; reminderAt: string; done: boolean; remindedAt: number | null };
type DashboardReminder = { due: LocalReminder[]; next: LocalReminder | null };

function formatRecentTime(timestamp: number) {
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `Updated ${minutes}m ago`;
  if (minutes < 24 * 60) return `Updated ${Math.floor(minutes / 60)}h ago`;
  return `Updated ${Math.floor(minutes / (24 * 60))}d ago`;
}

const mainTools: Tool[] = [
  { title: "AI Chat", description: "Ask questions, explore ideas and get help.", icon: MessageCircle, tone: "violet", tag: "POPULAR", available: true },
  { title: "Voice Assistant", description: "Talk naturally and think out loud.", icon: Mic, tone: "blue", tag: "VOICE" },
  { title: "Image Studio", description: "Turn your imagination into visuals.", icon: ImageIcon, tone: "pink", tag: "CREATE" },
  { title: "Video Studio", description: "Bring your stories and ideas to life.", icon: Video, tone: "coral", tag: "CREATE" },
  { title: "Research & Web", description: "Explore topics and understand information.", icon: Globe2, tone: "cyan", tag: "DISCOVER" },
  { title: "Code Assistant", description: "Learn, write and understand code.", icon: Code2, tone: "green", tag: "BUILD" },
  { title: "Document Studio", description: "Work with notes, PDFs and documents.", icon: FileText, tone: "orange", tag: "PRODUCTIVITY" },
  { title: "Notes & Reminders", description: "Save tasks and get a nudge when they are due.", icon: Clock3, tone: "pink", tag: "PLAN" },
  { title: "AI Agents", description: "Explore assistants for multi-step tasks.", icon: Bot, tone: "indigo", tag: "AUTOMATE", available: true },
];

const studentTools: Tool[] = [
  { title: "Study Buddy", description: "Understand difficult topics step by step.", icon: GraduationCap, tone: "blue", available: true },
  { title: "Notes & Summaries", description: "Make long lessons easier to revise.", icon: BookOpen, tone: "violet", available: true },
  { title: "Quiz Practice", description: "Test what you know and keep improving.", icon: Brain, tone: "pink", available: true },
  { title: "Career Prep", description: "Practise interviews and explore careers.", icon: Rocket, tone: "green", available: true },
];

const creativeTools: Tool[] = [
  { title: "Story & Writing", description: "Create stories, captions and fresh ideas.", icon: WandSparkles, tone: "pink", available: true },
  { title: "Creative Ideas", description: "Get inspiration for your next project.", icon: Lightbulb, tone: "orange", available: true },
  { title: "Games & Puzzles", description: "Take a playful break and challenge yourself.", icon: Gamepad2, tone: "cyan" },
  { title: "Design Inspiration", description: "Explore concepts for your next creation.", icon: Palette, tone: "violet" },
];

function readFavoriteTools() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem("intelaura-favorite-tools") || "[]");
    return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function ToolCard({ tool, onOpen, isFavorite, onToggleFavorite }: {
  tool: Tool;
  onOpen: (tool: Tool) => void;
  isFavorite: boolean;
  onToggleFavorite: (title: string) => void;
}) {
  const Icon = tool.icon;
  return (
    <div className="ia-tool-card-wrap">
      <button className="ia-tool-card" type="button" onClick={() => onOpen(tool)}>
        <span className={`ia-tool-icon ${tool.tone}`}><Icon size={22} strokeWidth={1.9} /></span>
        <span className="ia-tool-copy">
          {tool.tag && <span className="ia-tool-tag">{tool.tag}</span>}
          <strong>{tool.title}</strong>
          <small>{tool.description}</small>
        </span>
        <ArrowUpRight className="ia-tool-arrow" size={17} />
      </button>
      <button className={`ia-tool-favorite ${isFavorite ? "is-favorite" : ""}`} type="button" aria-label={`${isFavorite ? "Remove" : "Add"} ${tool.title} ${isFavorite ? "from" : "to"} favorites`} aria-pressed={isFavorite} title={isFavorite ? "Remove from favorites" : "Add to favorites"} onClick={() => onToggleFavorite(tool.title)}>
        <Heart size={16} fill={isFavorite ? "currentColor" : "none"} />
      </button>
    </div>
  );
}

function ToolSection({ id, eyebrow, title, subtitle, tools, onOpen, favorites, onToggleFavorite }: {
  id: string; eyebrow: string; title: string; subtitle: string; tools: Tool[]; onOpen: (tool: Tool) => void;
  favorites: string[]; onToggleFavorite: (title: string) => void;
}) {
  return (
    <section className="ia-section" id={id}>
      <div className="ia-section-heading">
        <div><span className="ia-eyebrow">{eyebrow}</span><h2>{title}</h2><p>{subtitle}</p></div>
        <a href="#all-tools" className="ia-text-link">Explore <ArrowRight size={16} /></a>
      </div>
      <div className="ia-tool-grid">{tools.map((tool) => <ToolCard key={tool.title} tool={tool} onOpen={onOpen} isFavorite={favorites.includes(tool.title)} onToggleFavorite={onToggleFavorite} />)}</div>
    </section>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [recentChats, setRecentChats] = useState<RecentChat[]>([]);
  const [favoriteTools, setFavoriteTools] = useState<string[]>(readFavoriteTools);
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [dashboardReminder, setDashboardReminder] = useState<DashboardReminder>({ due: [], next: null });
  const [dashboardUsage, setDashboardUsage] = useState<DashboardUsage | null>(null);
  const auraPointFeatures = [
    { key: "chat_messages", label: "Chat" },
    { key: "image_uploads", label: "Image uploads" },
    { key: "video_analyses", label: "Video analysis" },
  ];
  const auraPointsUsed = auraPointFeatures.reduce((total, feature) => {
    const item = dashboardUsage?.usage[feature.key];
    return total + (item?.tracked ? item.used : 0);
  }, 0);
  const searchTerm = query.trim().toLowerCase();
  const filterTools = (tools: Tool[]) => tools.filter((tool) =>
    !searchTerm || `${tool.title} ${tool.description} ${tool.tag || ""}`.toLowerCase().includes(searchTerm),
  );
  const filteredMainTools = filterTools(mainTools);
  const filteredStudentTools = filterTools(studentTools);
  const filteredCreativeTools = filterTools(creativeTools);
  const matchCount = filteredMainTools.length + filteredStudentTools.length + filteredCreativeTools.length;
  const allTools = [...mainTools, ...studentTools, ...creativeTools];
  const favoriteToolCards = allTools.filter((tool) => favoriteTools.includes(tool.title));

  function toggleFavorite(title: string) {
    setFavoriteTools((current) => {
      const next = current.includes(title) ? current.filter((item) => item !== title) : [...current, title];
      try { localStorage.setItem("intelaura-favorite-tools", JSON.stringify(next)); } catch { /* favorites remain usable for this session */ }
      return next;
    });
  }

  useEffect(() => {
    let active = true;
    apiRequest<{ conversations: Array<{ id: number; title: string; updatedAt?: string }> }>("/api/conversations")
      .then((data) => {
        if (!active) return;
        setRecentChats((data.conversations || []).map((item) => ({
          id: Number(item.id),
          title: item.title,
          updatedAt: item.updatedAt ? Date.parse(item.updatedAt) || Date.now() : Date.now(),
        })).sort((left, right) => right.updatedAt - left.updatedAt).slice(0, 3));
      })
      .catch(() => { if (active) setRecentChats([]); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<DashboardUsage>("/api/usage")
      .then((data) => { if (active) setDashboardUsage(data); })
      .catch(() => { if (active) setDashboardUsage(null); });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    const tick = () => setCurrentTime(new Date());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const storageKey = `intelaura-notes-${user?.id || "guest"}`;
    const checkReminders = () => {
      let notes: LocalReminder[] = [];
      try {
        const stored: unknown = JSON.parse(localStorage.getItem(storageKey) || "[]");
        if (Array.isArray(stored)) notes = stored.filter((item): item is LocalReminder => item && typeof item.id === "string" && typeof item.title === "string" && typeof item.reminderAt === "string");
      } catch { notes = []; }
      const now = Date.now();
      const due = notes.filter((note) => !note.done && new Date(note.reminderAt).getTime() <= now);
      const next = notes.filter((note) => !note.done && new Date(note.reminderAt).getTime() > now).sort((left, right) => left.reminderAt.localeCompare(right.reminderAt))[0] || null;
      const unseen = due.filter((note) => !note.remindedAt);
      if (unseen.length) {
        const firedAt = now;
        notes = notes.map((note) => unseen.some((item) => item.id === note.id) ? { ...note, remindedAt: firedAt } : note);
        try { localStorage.setItem(storageKey, JSON.stringify(notes)); } catch { /* The dashboard alert still appears. */ }
        if ("Notification" in window && Notification.permission === "granted") {
          try { unseen.forEach((note) => new Notification("Jeev IntelAura reminder", { body: `It's time to: ${note.title}` })); } catch { /* Keep the in-dashboard reminder visible. */ }
        }
      }
      setDashboardReminder({ due, next });
    };
    checkReminders();
    const timer = window.setInterval(checkReminders, 5000);
    return () => window.clearInterval(timer);
  }, [user?.id]);

  function markDashboardReminderDone(id: string) {
    const storageKey = `intelaura-notes-${user?.id || "guest"}`;
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(stored)) localStorage.setItem(storageKey, JSON.stringify(stored.map((note) => note && note.id === id ? { ...note, done: true } : note)));
      setDashboardReminder((current) => ({ ...current, due: current.due.filter((note) => note.id !== id) }));
    } catch { /* The Notes page remains available if storage cannot be updated. */ }
  }

  function openTool(tool: Tool) {
    const routes: Record<string, string> = {
      "AI Chat": "/chat",
      "Voice Assistant": "/voice",
      "Image Studio": "/image",
      "Video Studio": "/video",
      "Research & Web": "/chat?mode=web",
      "Code Assistant": "/code",
      "Document Studio": "/chat?upload=1",
      "Notes & Reminders": "/notes",
      "AI Agents": "/agents",
      "Study Buddy": "/chat?tool=study",
      "Notes & Summaries": "/chat?tool=notes",
      "Quiz Practice": "/chat?tool=quiz",
      "Career Prep": "/chat?tool=career",
      "Story & Writing": "/chat?tool=story",
      "Creative Ideas": "/chat?tool=ideas",
      "Games & Puzzles": "/games",
      "Design Inspiration": "/chat?tool=design",
    };
    const route = routes[tool.title];
    if (route) {
      setNotice("");
      navigate(route);
      return;
    }
    setNotice(`${tool.title} is not available in this workspace yet.`);
  }

  function startChat() {
    navigate("/chat");
  }


  return (
    <div className="app-layout ia-dashboard-shell">
      <Sidebar />
      <main className="main-area ia-dashboard-main">
        <Topbar />
        <div className="ia-dashboard-content">
          <div className="ia-dashboard-center">
          <div className="ia-welcome-row">
            <div className="ia-welcome-copy">
              <span className="ia-welcome-kicker"><Sparkles size={15} /> A HAPPY PLACE TO ASK, CREATE & LEARN</span>
              <h1 className="ia-brand-headline"><span>Jeev</span> IntelAura</h1>
              <p className="ia-brand-greeting">{user?.name ? `Hi ${user.name.trim().split(/\s+/)[0]}! ` : "Hi there! "}Bring your big questions and bright ideas. We can learn, make, and explore together.</p>
              <div className="ia-hero-actions">
                <button className="ia-primary-btn" onClick={startChat}><MessageCircle size={18} /> Let’s chat <ArrowRight size={17} /></button>
                <button className="ia-secondary-btn" onClick={() => document.getElementById("all-tools")?.scrollIntoView({ behavior: "smooth" })}><Compass size={18} /> Explore tools</button>
                <button className="ia-games-btn" onClick={() => navigate("/games")}><Gamepad2 size={18} /> Play games</button>
              </div>
              <div className="ia-trust-row"><span><CheckCircle2 size={14} /> Questions welcome</span><span><Heart size={14} /> Make it your way</span><span><Zap size={14} /> Learn at your pace</span></div>
            </div>
            <div className="ia-mascot-stage" aria-label="Friendly Jeev IntelAura robot">
              <div className="ia-robot-halo" />
              <img className="ia-dashboard-robot" src={robotImage} alt="Jeev IntelAura's friendly AI robot" />
              <div className="ia-robot-caption"><span className="ia-online-dot" /><span><strong>Here to help</strong><small>Ask, create, discover</small></span></div>
            </div>
            <div className="ia-hero-glow" />
          </div>

          <div className="ia-dashboard-planner">
            <div className="ia-dashboard-clock"><span><Clock3 size={14}/> LOCAL TIME</span><strong>{currentTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</strong><small>{currentTime.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })} · {Intl.DateTimeFormat().resolvedOptions().timeZone}</small></div>
            <div className={`ia-dashboard-reminder ${dashboardReminder.due.length ? "due" : ""}`} role={dashboardReminder.due.length ? "alert" : undefined}>
              <span className="ia-dashboard-reminder-icon">{dashboardReminder.due.length ? <BellRing size={18}/> : <Clock3 size={18}/>}</span>
              <div className="ia-dashboard-reminder-copy"><strong>{dashboardReminder.due.length ? "It's time to do this" : "Notes & reminders"}</strong><span>{dashboardReminder.due.length ? dashboardReminder.due[0].title : dashboardReminder.next ? `Next: ${dashboardReminder.next.title} · ${new Date(dashboardReminder.next.reminderAt).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}` : "Nothing due right now. Add a note or plan a task."}</span>{dashboardReminder.due.length > 1 && <small>{dashboardReminder.due.length - 1} more reminder{dashboardReminder.due.length === 2 ? "" : "s"} due</small>}</div>
              {dashboardReminder.due[0] ? <button className="ia-reminder-done" type="button" onClick={() => markDashboardReminderDone(dashboardReminder.due[0].id)}><CheckCircle2 size={14}/> Done</button> : null}
              <button className="ia-reminder-open" type="button" onClick={() => navigate("/notes")}>{dashboardReminder.due.length ? "All notes" : "Open notes"}<ArrowRight size={14}/></button>
            </div>
          </div>

          <div className="ia-search-strip">
            <div className="ia-search-label"><Search size={18} /><span>Find the right tool</span></div>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try chat, research, study, writing..." aria-label="Search all AI tools" />
            {query && <span className="ia-search-count" aria-live="polite">{matchCount} {matchCount === 1 ? "tool" : "tools"}</span>}
            {query && <button className="ia-clear-search" onClick={() => setQuery("")}>Clear</button>}
            {!query && <button onClick={() => document.getElementById("all-tools")?.scrollIntoView({ behavior: "smooth" })}>Browse tools <ArrowRight size={16} /></button>}
          </div>

          {!searchTerm && <section className="ia-quick-start" aria-label="Quick start options">
            <div className="ia-quick-heading"><span className="ia-eyebrow">PICK YOUR ADVENTURE</span><p>Choose what sounds fun today.</p></div>
            <div className="ia-quick-grid">
              <button type="button" className="ia-quick-card violet" onClick={() => openTool(mainTools[0])}>
                <span className="ia-quick-icon"><MessageCircle size={20} /></span><span className="ia-quick-copy"><strong>Ask away</strong><small>Questions, ideas, or a little help with anything.</small></span><ArrowUpRight size={17} />
              </button>
              <button type="button" className="ia-quick-card pink" onClick={() => openTool(mainTools[2])}>
                <span className="ia-quick-icon"><ImageIcon size={20} /></span><span className="ia-quick-copy"><strong>Make something</strong><small>Bring a story or picture idea to life.</small></span><ArrowUpRight size={17} />
              </button>
              <button type="button" className="ia-quick-card cyan" onClick={() => openTool(mainTools[4])}>
                <span className="ia-quick-icon"><Globe2 size={20} /></span><span className="ia-quick-copy"><strong>Discover something</strong><small>Explore a new topic, one step at a time.</small></span><ArrowUpRight size={17} />
              </button>
            </div>
          </section>}

          {!searchTerm && <section className="ia-recent-section">
            <div className="ia-recent-heading"><div><h2>Continue where you left off</h2><p>Your recent conversations, ready to pick up.</p></div><button onClick={startChat}>See all <ArrowRight size={14}/></button></div>
            {recentChats.length > 0 ? <div className="ia-recent-grid">{recentChats.map((chat, index) => <button type="button" className="ia-recent-card" key={chat.id} onClick={() => navigate(`/chat?session=${chat.id}`)}>
              <span className={`ia-recent-thumb thumb-${index}`}><MessageCircle size={19}/></span><span className="ia-recent-copy"><strong>{chat.title}</strong><small>{formatRecentTime(chat.updatedAt)}</small></span><ArrowUpRight size={15}/>
            </button>)}</div> : <div className="ia-recent-empty"><span><MessageCircle size={17}/></span><p>Your conversations will appear here after you start a chat.</p><button onClick={startChat}>Start your first chat <ArrowRight size={14}/></button></div>}
          </section>}

          {!searchTerm && favoriteToolCards.length > 0 && <ToolSection id="favorite-tools" eyebrow="SAVED FOR YOU" title="Your quick picks" subtitle="Your favorite tools, ready whenever you need them." tools={favoriteToolCards} onOpen={openTool} favorites={favoriteTools} onToggleFavorite={toggleFavorite} />}

          {notice && <div className="ia-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notice">×</button></div>}

          <div id="all-tools">
            {filteredMainTools.length > 0 && <ToolSection id="main-tools" eyebrow="YOUR AI PLAYGROUND" title={searchTerm ? "AI tools" : "What can we create today?"} subtitle={searchTerm ? "Tools matching your search." : "A little help, a big idea, or something completely new — start anywhere."} tools={filteredMainTools} onOpen={openTool} favorites={favoriteTools} onToggleFavorite={toggleFavorite} />}
            {searchTerm && matchCount === 0 && <p className="ia-empty-search">No tools match “{query.trim()}”. Try chat, image, code or research.</p>}
          </div>

          {filteredStudentTools.length > 0 && <ToolSection id="student-zone" eyebrow="LEARN AT YOUR OWN PACE" title="The student corner" subtitle="Friendly support for learning, practice and planning." tools={filteredStudentTools} onOpen={openTool} favorites={favoriteTools} onToggleFavorite={toggleFavorite} />}
          {filteredCreativeTools.length > 0 && <ToolSection id="creative-zone" eyebrow="IMAGINATION UNLIMITED" title="Make room for creativity" subtitle="Play with ideas, express yourself and explore new possibilities." tools={filteredCreativeTools} onOpen={openTool} favorites={favoriteTools} onToggleFavorite={toggleFavorite} />}

          <section className="ia-bottom-grid">
            <div className="ia-premium-card">
              <div className="ia-premium-orb"><Crown size={25} /></div>
              <div className="ia-premium-content"><span className="ia-eyebrow">WHEN YOU'RE READY FOR MORE</span><h2>A little more room<br />for big possibilities.</h2><p>Compare Free and Premium plans and see your current usage allowances.</p><button className="ia-premium-link" onClick={() => navigate("/subscription")}>View plans & usage <ArrowRight size={15} /></button></div>
              <div className="ia-premium-decoration">✦</div>
            </div>
            <div className="ia-side-card">
              <span className="ia-side-card-icon"><Clock3 size={20} /></span><h3>Your space, your pace.</h3><p>Your conversations are saved to your account. Open Chat to continue a conversation or browse your saved history.</p><button onClick={startChat}>Open Chat history <ArrowRight size={15} /></button>
            </div>
          </section>
          <footer className="ia-dashboard-footer">Jeev IntelAura <span>·</span> Beyond Intelligence. Beyond Imagination.</footer>
          </div>
          <aside className="ia-dashboard-rail" aria-label="Quick links and inspiration">
            <section className="ia-rail-card ia-usage-card" aria-label="Aura points and usage">
              <div className="ia-aura-total">
                <span><Sparkles size={13} /> AURA POINTS</span>
                <strong>{dashboardUsage ? auraPointsUsed.toLocaleString() : "—"}</strong>
                <small>used today · 1 point per tracked action</small>
              </div>
              <div className="ia-aura-breakdown">
                {auraPointFeatures.map((feature) => {
                  const item = dashboardUsage?.usage[feature.key];
                  return <div key={feature.key}><span>{feature.label}</span><strong>{item?.tracked ? `${item.used}${item.limit === null ? "" : ` / ${item.limit}`}` : "—"}</strong></div>;
                })}
              </div>
              <button className="ia-aura-link" type="button" onClick={() => navigate("/subscription")}>View full usage <ArrowRight size={13} /></button>
            </section>
            <section className="ia-rail-card ia-insight-card">
              <div className="ia-rail-heading"><span><Sparkles size={14} /> TODAY’S INSIGHT</span><span className="ia-rail-pill"><i /> A thought</span></div>
              <div className="ia-insight-art" aria-hidden="true"><svg viewBox="0 0 260 74" preserveAspectRatio="none"><defs><linearGradient id="ia-insight-line" x1="0" x2="1"><stop offset="0" stopColor="#70aaff"/><stop offset=".55" stopColor="#a88aff"/><stop offset="1" stopColor="#f07bd0"/></linearGradient></defs><path d="M0 58 C24 52, 27 43, 44 46 S65 60, 82 38 S110 50, 129 29 S149 39, 166 26 S186 44, 202 21 S227 33, 260 8" fill="none" stroke="url(#ia-insight-line)" strokeWidth="3" strokeLinecap="round"/><path d="M0 58 C24 52, 27 43, 44 46 S65 60, 82 38 S110 50, 129 29 S149 39, 166 26 S186 44, 202 21 S227 33, 260 8 V74 H0Z" fill="url(#ia-insight-line)" opacity=".1"/></svg></div>
              <h3>A question can open a new door.</h3><p>Wondering about something? Ask it, explore it, or turn it into your next idea.</p>
            </section>
            <section className="ia-rail-card ia-launch-card">
              <div className="ia-rail-section-title"><h3>Quick launch</h3><span>Your tools, one tap away</span></div>
              <button onClick={startChat}><span className="ia-rail-icon violet"><MessageCircle size={16}/></span><span><strong>Start a chat</strong><small>Ask anything</small></span><ArrowRight size={15}/></button>
              <button onClick={() => navigate("/image")}><span className="ia-rail-icon pink"><ImageIcon size={16}/></span><span><strong>Create an image</strong><small>Make your idea visual</small></span><ArrowRight size={15}/></button>
              <button onClick={() => navigate("/games")}><span className="ia-rail-icon cyan"><Gamepad2 size={16}/></span><span><strong>Play a game</strong><small>Take a fun break</small></span><ArrowRight size={15}/></button>
            </section>
            <section className="ia-rail-card ia-suggest-card">
              <div className="ia-rail-section-title"><h3>Suggested for you</h3><span>A few good places to start</span></div>
              <button onClick={() => navigate("/chat?tool=notes")}><span className="ia-rail-icon violet"><BookOpen size={16}/></span><span><strong>Summarize your notes</strong><small>Documents · Study</small></span><ArrowRight size={15}/></button>
              <button onClick={() => navigate("/chat?mode=deep")}><span className="ia-rail-icon blue"><Globe2 size={16}/></span><span><strong>Explore a new topic</strong><small>Research &amp; Web</small></span><ArrowRight size={15}/></button>
              <button onClick={() => navigate("/image")}><span className="ia-rail-icon pink"><Palette size={16}/></span><span><strong>Create a picture</strong><small>Image Studio</small></span><ArrowRight size={15}/></button>
            </section>
            <section className="ia-rail-card ia-inspiration-card">
              <span className="ia-inspiration-light"><Lightbulb size={18}/></span><span className="ia-eyebrow">A LITTLE INSPIRATION</span><blockquote>“Curiosity is the spark of every great idea.”</blockquote><button onClick={startChat}>Find a new idea <ArrowRight size={14}/></button>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}

import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
  Home,
  MessageSquare,
  Mic,
  Image,
  Video,
  Globe,
  Code2,
  FileText,
  Layers,
  Grid2X2,
  Settings,
  CircleHelp,
  ChevronRight,
  Infinity as InfinityIcon,
  CreditCard,
  Gamepad2,
  StickyNote,
} from "lucide-react";

const navigation = [
  { name: "Dashboard", icon: Home, path: "/" },
  { name: "AI Chat", icon: MessageSquare, path: "/chat" },
  { name: "Voice Assistant", icon: Mic, path: "/voice" },
  { name: "Image Generation", icon: Image, path: "/image" },
  { name: "Video Generation", icon: Video, path: "/video" },
  { name: "Research & Web", icon: Globe, path: "/chat?mode=deep" },
  { name: "Code Assistant", icon: Code2, path: "/code" },
  { name: "Documents", icon: FileText, path: "/chat?upload=1" },
  { name: "AI Agents", icon: Layers, path: "/agents" },
  { name: "Games & Puzzles", icon: Gamepad2, path: "/games" },
  { name: "Notes & Reminders", icon: StickyNote, path: "/notes" },
  { name: "More Tools", icon: Grid2X2, path: "/tools" },
];

export default function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();

  const [notice, setNotice] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const toggleSidebar = () => setMobileOpen((open) => !open);
    window.addEventListener("inteloura:toggle-sidebar", toggleSidebar);
    return () =>
      window.removeEventListener("inteloura:toggle-sidebar", toggleSidebar);
  }, []);

  function handleNavigation(item: (typeof navigation)[number]) {
    if (item.path) {
      setNotice("");
      setMobileOpen(false);
      navigate(item.path);
    } else {
      setNotice(`${item.name} is coming soon.`);
    }
  }

  const isActive = (path?: string) => {
    if (path === "/") return location.pathname === "/";
    if (path === "/chat") return location.pathname === "/chat";
    if (path === "/agents") return location.pathname === "/agents";
    if (path === "/tools") return location.pathname === "/tools";
    if (path === "/voice") return location.pathname === "/voice";
    if (path === "/code") return location.pathname === "/code";
    if (path === "/games") return location.pathname === "/games";
    if (path === "/notes") return location.pathname === "/notes";
    if (path === "/image" || path === "/video") return location.pathname === path;
    if (path?.startsWith("/chat?mode=")) return location.pathname === "/chat" && location.search.includes("mode=");
    if (path?.startsWith("/chat?upload=")) return location.pathname === "/chat" && location.search.includes("upload=");
    return false;
  };

  return (
    <aside className={`sidebar${mobileOpen ? " mobile-open" : ""}`}>

      {/* BRAND */}
      <div className="brand">
        <div className="brand-logo">
          <span>🤖</span>
          <InfinityIcon size={40} strokeWidth={2.3} />
        </div>

        <h1>
          Jeev <span>IntelAura</span>
        </h1>

        <p>Your AI workspace</p>
      </div>

      {/* NAVIGATION */}
      <nav className="navigation">

        {navigation.map((item) => {
          const Icon = item.icon;

          return (
            <button
              className={`nav-item ${
                isActive(item.path) ? "active" : ""
              }`}
              key={item.name}
              type="button"
              onClick={() => handleNavigation(item)}
              aria-current={
                isActive(item.path) ? "page" : undefined
              }
            >
              <Icon size={21} />

              <span>{item.name}</span>

              {item.name === "More Tools" && (
                <ChevronRight size={17} />
              )}
            </button>
          );
        })}

      </nav>

      {/* COMING SOON MESSAGE */}
      {notice && (
        <div className="sidebar-notice">
          {notice}
        </div>
      )}

      {/* BOTTOM NAVIGATION */}
      <div className="sidebar-bottom">

        <button
          className="nav-item"
          type="button"
          onClick={() => { setNotice(""); setMobileOpen(false); navigate("/subscription"); }}
        >
          <CreditCard size={21} />
          <span>Plans &amp; Usage</span>
        </button>

        <button
          className="nav-item"
          type="button"
          onClick={() => { setNotice(""); setMobileOpen(false); navigate("/chat?settings=1"); }}
        >
          <Settings size={21} />
          <span>Settings</span>
        </button>

        <button
          className="nav-item"
          type="button"
          onClick={() => { setNotice(""); setMobileOpen(false); navigate("/help"); }}
        >
          <CircleHelp size={21} />
          <span>Help & Support</span>
        </button>

      </div>

    </aside>
  );
}

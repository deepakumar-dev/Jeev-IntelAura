import { useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  MessageSquare,
  Mic,
  Image,
  Video,
  Globe,
  Code2,
  FileText,
  Layers,
  ArrowRight,
  X,
  Sparkles,
} from "lucide-react";

const tools = [
  { name: "AI Chat", description: "Ask, learn and get things done", icon: MessageSquare, color: "purple" },
  { name: "Voice Assistant", description: "Talk with AI naturally", icon: Mic, color: "blue" },
  { name: "Image Generation", description: "Coming soon", icon: Image, color: "pink" },
  { name: "Video Generation", description: "Coming soon", icon: Video, color: "rose" },
  { name: "Research & Web", description: "Get real-time information", icon: Globe, color: "cyan" },
  { name: "Code Assistant", description: "Write, explain and debug code", icon: Code2, color: "green" },
  { name: "Documents", description: "Summarize, rewrite and analyze files", icon: FileText, color: "orange" },
  { name: "AI Agents", description: "Automate multi-step tasks with AI", icon: Layers, color: "violet" },
];

export default function ToolGrid() {
  const navigate = useNavigate();
  const [notice, setNotice] = useState("");

  function handleToolClick(toolName: string) {
    const routes: Record<string, string> = {
      "AI Chat": "/chat",
      "Voice Assistant": "/voice",
      "Image Generation": "/image",
      "Video Generation": "/video",
      "Research & Web": "/chat?mode=web",
      "Code Assistant": "/code",
      Documents: "/chat?upload=1",
      "AI Agents": "/agents",
    };
    const route = routes[toolName];
    if (route) {
      setNotice("");
      navigate(route);
      return;
    }

    setNotice(`${toolName} is coming soon.`);
  }

  return (
    <section className="tools-section" id="ai-tools">

      <div className="section-heading">
        <h2>Explore AI Tools</h2>

        <button
          type="button"
          onClick={() => {
            setNotice("");
            document.getElementById("ai-tools")?.scrollIntoView({
              behavior: "smooth",
            });
          }}
        >
          View All Tools <ArrowRight size={17} />
        </button>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            margin: "18px 0",
            padding: "15px 18px",
            background: "linear-gradient(100deg, rgba(139,92,246,0.2), rgba(59,130,246,0.12))",
            border: "1px solid rgba(167,139,250,0.45)",
            borderRadius: "12px",
            color: "#ffffff",
            fontSize: "14px",
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Sparkles size={19} />
            {notice}
          </span>

          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
            style={{
              background: "transparent",
              border: "none",
              color: "#ffffff",
              cursor: "pointer",
            }}
          >
            <X size={18} />
          </button>
        </div>
      )}

      <div className="tools-grid">
        {tools.map((tool) => {
          const Icon = tool.icon;

          return (
            <button
              className="tool-card"
              key={tool.name}
              type="button"
              onClick={() => handleToolClick(tool.name)}
            >
              <div className={`tool-icon ${tool.color}`}>
                <Icon size={25} />
              </div>

              <div className="tool-information">
                <h3>{tool.name}</h3>
                <p>{tool.description}</p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

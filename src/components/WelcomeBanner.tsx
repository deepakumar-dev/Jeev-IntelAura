import { useNavigate } from "react-router-dom";
import { MessageSquare, Sparkles, Infinity } from "lucide-react";

export default function WelcomeBanner() {
  const navigate = useNavigate();

  function exploreTools() {
    document.getElementById("ai-tools")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  return (
    <section className="welcome-banner">

      <div className="welcome-text">

        <p className="welcome-label">Welcome to</p>

        <h2>
          Jeev <span>IntelAura</span>
        </h2>

        <p className="welcome-description">
          Your Unified AI Platform for Chat, Create,
          Research, Code, Learn and More.
        </p>

        <div className="welcome-buttons">

          <button
            className="primary-button"
            onClick={() => navigate("/chat")}
          >
            <MessageSquare size={19} />
            Start a New Chat
          </button>

          <button
            className="secondary-button"
            onClick={exploreTools}
          >
            <Sparkles size={19} />
            Explore Tools
          </button>

        </div>
      </div>

      <div className="mascot-area">

        <div className="mascot-glow"></div>

        <div className="mascot">🤖</div>

        <div className="mascot-infinity">
          <Infinity />
        </div>

        <Sparkles className="mascot-sparkle" size={38} />

      </div>

    </section>
  );
}
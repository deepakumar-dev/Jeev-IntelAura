import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Image, Sparkles, Video } from "lucide-react";
import "./ComingSoon.css";

export default function ComingSoon() {
  const isVideo = useLocation().pathname === "/video";
  const Icon = isVideo ? Video : Image;
  const feature = isVideo ? "Video generation" : "Image generation";

  return (
    <main className="coming-soon-page">
      <header className="coming-soon-header">
        <Link to="/" className="coming-soon-back"><ArrowLeft size={16} /> Dashboard</Link>
        <span>INTELAURA · CREATIVE STUDIO</span>
        <Link to="/subscription" className="coming-soon-plans">Plans &amp; usage</Link>
      </header>
      <section className="coming-soon-content" aria-labelledby="coming-soon-title">
        <div className="coming-soon-icon"><Icon size={30} /><Sparkles size={15} /></div>
        <span className="coming-soon-eyebrow">CREATIVE TOOLS</span>
        <h1 id="coming-soon-title">{feature} is coming soon</h1>
        <p>We’re getting this feature ready. It will appear here when it’s available.</p>
        <Link to="/chat" className="coming-soon-chat">Back to AI Chat</Link>
      </section>
    </main>
  );
}

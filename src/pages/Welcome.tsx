import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Infinity as InfinityIcon, Sparkles, Volume2, VolumeX } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import robotImage from "../assets/intelaura-robot-cutout.png";
import "./Welcome.css";
import "./WelcomeVoice.css";

export default function Welcome() {
  const { user } = useAuth();
  const firstName = user?.name?.trim().split(/\s+/)[0] || "there";
  const [speaking, setSpeaking] = useState(false);
  const welcomeText = `Hello, ${firstName}. Welcome to Jeev IntelAura. Your workspace is ready. Open your dashboard whenever you're ready.`;

  const speakWelcome = useCallback(() => {
    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    setSpeaking(false);

    const start = () => {
      const utterance = new SpeechSynthesisUtterance(welcomeText);
      utterance.lang = "en-IN";
      utterance.rate = 0.96;
      const voice = synth.getVoices().find((item) => item.lang.toLowerCase() === "en-in");
      if (voice) utterance.voice = voice;
      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      synth.resume();
      synth.speak(utterance);
    };

    // Chrome can drop speech queued in the same tick as cancel().
    window.setTimeout(start, 80);
  }, [welcomeText]);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const timer = window.setTimeout(speakWelcome, 500);
    return () => {
      window.clearTimeout(timer);
      window.speechSynthesis.cancel();
    };
  }, [speakWelcome]);

  return (
    <main className="ia-welcome-page">
      <div className="ia-welcome-stars" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <header className="ia-welcome-brand">
        <span><InfinityIcon size={27} strokeWidth={2.5} /></span>
        <div><strong>Jeev IntelAura</strong><small>Beyond Intelligence</small></div>
      </header>
      <section className="ia-welcome-card">
        <div className="ia-welcome-copy">
          <span className="ia-welcome-kicker"><Sparkles size={14} /> YOUR CREATIVE UNIVERSE IS READY</span>
          <h1>Hello, {firstName}!<br /><em>Welcome to Jeev IntelAura.</em></h1>
          <p>Your ideas, learning, and next big project all have a place here. Ready to see what you can make?</p>
          <div className="ia-welcome-actions">
            <Link to="/" className="ia-welcome-continue" onClick={() => window.speechSynthesis?.cancel()}>Open my dashboard <ArrowRight size={17} /></Link>
            <button type="button" className="ia-welcome-voice" onClick={() => speaking ? (window.speechSynthesis.cancel(), setSpeaking(false)) : speakWelcome()}>
              {speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}{speaking ? "Stop welcome" : "Replay welcome"}
            </button>
          </div>
          <span className="ia-welcome-note">A little curiosity can take you anywhere.</span>
        </div>
        <div className="ia-welcome-mascot" aria-hidden="true">
          <div className="ia-welcome-orbit orbit-one" /><div className="ia-welcome-orbit orbit-two" />
          <div className="ia-welcome-robot-glow" />
          <img src={robotImage} alt="" />
          <span className="ia-welcome-infinity"><InfinityIcon size={24} /></span>
          <span className="ia-welcome-sparkle sparkle-one">✦</span><span className="ia-welcome-sparkle sparkle-two">✧</span>
        </div>
      </section>
      <footer className="ia-welcome-footer">A brighter space to learn, create, and explore.</footer>
    </main>
  );
}

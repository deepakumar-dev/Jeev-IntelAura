import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Infinity as InfinityIcon, Mic, MicOff, Volume2, VolumeX, StopCircle, ShieldCheck } from "lucide-react";
import { API_BASE_URL } from "../lib/api";
import { toSpeakableText } from "../lib/speechText";
import FeatureHistory, { useFeatureHistory, type FeatureHistoryEntry } from "../components/FeatureHistory";
import "./Voice.css";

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

interface VoiceMessage {
  role: "user" | "assistant";
  text: string;
}

export default function Voice() {
  const [consented, setConsented] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [language, setLanguage] = useState("en-IN");
  const [speechRate, setSpeechRate] = useState(1);
  const [voiceMode, setVoiceMode] = useState<"device" | "sarvam">("device");
  const [sarvamAvailable, setSarvamAvailable] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [messages, setMessages] = useState<VoiceMessage[]>([]);
  const [currentHistoryId, setCurrentHistoryId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const history = useFeatureHistory("voice");

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    recognitionRef.current?.abort();
    abortRef.current?.abort();
    window.speechSynthesis?.cancel();
    audioRef.current?.pause();
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/api/voice/sarvam/status`, { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Voice status unavailable");
        return response.json();
      })
      .then((data: { configured?: boolean }) => { if (active) setSarvamAvailable(data.configured === true); })
      .catch(() => { if (active) setSarvamAvailable(false); });
    return () => { active = false; };
  }, []);

  const stopListening = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setSpeaking(false);
  };

  const speak = async (text: string) => {
    const cleanText = toSpeakableText(text);
    if (!cleanText) return;
    if (voiceMode === "sarvam") {
      if (!sarvamAvailable) {
        setError("My Voice is not configured on the server. Check SARVAM_API_KEY and SARVAM_VOICE_ID in .env, then restart the backend.");
        return;
      }
      try {
        setSpeaking(true);
        const response = await fetch(`${API_BASE_URL}/api/voice/sarvam`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ text: cleanText.slice(0, 1000), language }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Sarvam speech generation failed.");
        if (typeof data.audioBase64 !== "string" || !data.audioBase64) throw new Error("Sarvam returned an empty audio response.");
        const binary = atob(data.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
        if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => { setSpeaking(false); audioRef.current = null; };
        audio.onerror = () => { setSpeaking(false); setError("The generated voice audio could not be played."); };
        await audio.play();
      } catch (speakError) {
        setSpeaking(false);
        setError(speakError instanceof Error ? speakError.message : "Unable to generate your cloned voice.");
      }
      return;
    }
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = language;
    utterance.rate = speechRate;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const sendVoiceMessage = async (text: string) => {
    const cleanText = text.trim();
    if (!cleanText || busy) return;

    stopListening();
    stopSpeaking();
    setError("");
    setBusy(true);

    const recentMessages = messages.slice(-10).map((message) => ({ role: message.role, text: message.text }));
    const nextMessages: VoiceMessage[] = [...messages, { role: "user", text: cleanText }, { role: "assistant", text: "" }];
    setMessages(nextMessages);
    setTranscript("");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch(`${API_BASE_URL}/api/voice/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        signal: controller.signal,
        body: JSON.stringify({ message: cleanText, history: recentMessages, mode: "quick" }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "The voice assistant could not answer.");
      }
      if (!response.body) throw new Error("The server did not return a response.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let assistantText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        assistantText += decoder.decode(value, { stream: true });
        setMessages((current) => {
          const updated = [...current];
          updated[updated.length - 1] = { role: "assistant", text: assistantText };
          return updated;
        });
      }

      const tail = decoder.decode();
      if (tail) {
        assistantText += tail;
        setMessages((current) => {
          const updated = [...current];
          updated[updated.length - 1] = { role: "assistant", text: assistantText };
          return updated;
        });
      }

      const completedMessages: VoiceMessage[] = [...messages, { role: "user", text: cleanText }, { role: "assistant", text: assistantText.trim() }];
      const sessionTitle = messages.find((item) => item.role === "user")?.text || cleanText;
      const saved = await history.save(sessionTitle, completedMessages.map((item) => item.role === "user"
        ? { ...item, metadata: { language } }
        : item), currentHistoryId);
      if (saved) setCurrentHistoryId(saved.id);

      speak(assistantText.trim());
    } catch (sendError) {
      if (sendError instanceof DOMException && sendError.name === "AbortError") return;
      setError(sendError instanceof Error ? sendError.message : "Unable to complete the voice response.");
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const startListening = () => {
    if (!consented) return;
    const speechWindow = window as SpeechWindow;
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!Recognition) {
      setError("Speech recognition is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    stopSpeaking();
    const recognition = new Recognition();
    recognition.lang = language;
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let interim = "";
      let finalText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const text = result[0]?.transcript || "";
        if (result.isFinal) finalText += text;
        else interim += text;
      }
      setTranscript(finalText || interim);
      if (finalText.trim()) void sendVoiceMessage(finalText);
    };

    recognition.onerror = (event) => {
      setListening(false);
      const eventRecord = event as { error?: string } | undefined;
      if (eventRecord?.error === "not-allowed" || eventRecord?.error === "service-not-allowed") {
        setError("Microphone access was not granted. Allow microphone permission and try again.");
      } else if (eventRecord?.error !== "aborted") {
        setError("I could not hear that clearly. Please try again.");
      }
    };

    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setTranscript("");
    setListening(true);
    recognition.start();
  };

  const stopResponse = () => {
    abortRef.current?.abort();
    stopListening();
    stopSpeaking();
    setBusy(false);
  };

  function resetVoice() {
    stopResponse();
    setMessages([]);
    setTranscript("");
    setError("");
    setCurrentHistoryId(null);
  }

  function loadHistory(entry: FeatureHistoryEntry) {
    const restored = entry.messages.filter((item) => item.role === "user" || item.role === "assistant").map(({ role, text }) => ({ role, text } as VoiceMessage));
    const userMessage = entry.messages.find((item) => item.role === "user");
    if (typeof userMessage?.metadata?.language === "string") setLanguage(userMessage.metadata.language);
    setMessages(restored);
    setCurrentHistoryId(entry.id);
    setError("");
    setTranscript("");
  }

  return (
    <div className="voice-page">
      <header className="voice-topbar">
        <Link className="voice-back" to="/chat"><ArrowLeft size={17}/> Back to Chat</Link>
        <div className="voice-brand"><span className="voice-brand-mark"><InfinityIcon size={24} strokeWidth={2.5}/></span><span className="voice-brand-copy"><strong>Jeev IntelAura</strong><small>Voice Assistant</small></span></div>
      </header>

      <main className="voice-main">
        {!consented ? (
          <section className="voice-consent">
            <div className="voice-consent-icon"><ShieldCheck size={34}/></div>
            <span className="voice-eyebrow">PRIVATE VOICE SESSION</span>
            <h1>Talk naturally with IntelAura</h1>
            <p>Speak your question and hear IntelAura’s answer. Your browser will ask for microphone access only after you choose to begin.</p>
            <ul>
              <li>Your browser converts speech to text locally or through its configured recognition service.</li>
              <li>Voice text is sent to the authenticated Jeev IntelAura chat API.</li>
              <li>Your selected playback voice can be your device voice or your own consented Sarvam clone.</li>
            </ul>
            <button className="voice-primary" onClick={() => setConsented(true)}><Mic size={18}/> Allow microphone and continue</button>
            <Link className="voice-secondary-link" to="/chat">Continue with text instead</Link>
          </section>
        ) : (
          <section className="voice-workspace">
            <div className="voice-orb-wrap">
              <span className={`voice-status ${listening ? "is-listening" : speaking ? "is-speaking" : busy ? "is-thinking" : ""}`}><i />{busy ? "PREPARING RESPONSE" : speaking ? "SPEAKING" : listening ? "RECORDING · LIVE" : "VOICE READY"}</span>
              <div className={`voice-orb ${listening ? "listening" : ""} ${speaking ? "speaking" : ""} ${busy ? "thinking" : ""}`} aria-label={listening ? "Microphone is listening" : speaking ? "Assistant is speaking" : busy ? "Assistant is thinking" : "Voice assistant ready"}>
                <span className="voice-wave-bars" aria-hidden="true"><i/><i/><i/><i/><i/></span>
                {speaking ? <Volume2 size={42}/> : listening ? <Mic size={42}/> : <MicOff size={42}/>}
              </div>
              <h1>{busy ? "Thinking…" : speaking ? "IntelAura is speaking" : listening ? "I'm listening to you" : "Ready when you are"}</h1>
              <p>{transcript || "Tap the microphone and begin speaking."}</p>
            </div>

            {error && <div className="voice-error" role="alert">{error}</div>}

            <div className="voice-controls">
              {listening ? (
                <button className="voice-control voice-stop" onClick={stopListening}><MicOff size={20}/> Stop listening</button>
              ) : (
                <button className="voice-control voice-primary-control" onClick={startListening} disabled={busy}><Mic size={20}/> Start speaking</button>
              )}
              {speaking ? (
                <button className="voice-control" onClick={stopSpeaking}><VolumeX size={20}/> Stop speech</button>
              ) : null}
              {busy ? (
                <button className="voice-control" onClick={stopResponse}><StopCircle size={20}/> Stop response</button>
              ) : null}
            </div>

            <div className="voice-settings">
              <label>Voice
                <select value={voiceMode} onChange={(event) => {
                  const nextMode = event.target.value as "device" | "sarvam";
                  setVoiceMode(nextMode);
                  if (nextMode === "sarvam") setLanguage("ta-IN");
                }} >
                  <option value="device">Device Voice</option>
                  <option value="sarvam" disabled={!sarvamAvailable}>Jeev IntelAura · Tamil{sarvamAvailable ? "" : " (not configured)"}</option>
                </select>
              </label>
              <label>Language
                <select value={voiceMode === "sarvam" ? "ta-IN" : language} onChange={(event) => setLanguage(event.target.value)} disabled={voiceMode === "sarvam"}>
                  {voiceMode === "sarvam" ? <option value="ta-IN">Tamil (India) · Jeev IntelAura</option> : <>
                    <option value="ta-IN">Tamil (India)</option>
                    <option value="en-IN">English (India)</option>
                    <option value="hi-IN">Hindi (India)</option>
                    <option value="en-US">English (US)</option>
                  </>}
                </select>
              </label>
              <label>Speech rate
                <input type="range" min="0.7" max="1.3" step="0.1" value={speechRate} onChange={(event) => setSpeechRate(Number(event.target.value))}/>
                <span>{speechRate.toFixed(1)}×</span>
              </label>
            </div>

            {messages.length > 0 && (
              <section className="voice-transcript-panel" aria-label="Voice conversation">
                <div className="voice-transcript-heading"><div><span className="voice-eyebrow">SESSION TRANSCRIPT</span><h2>Conversation</h2></div><span>{messages.length} messages</span></div>
              <div className="voice-transcript">
                {messages.map((message, index) => (
                  <article className={message.role} key={`${message.role}-${index}`}>
                    <strong>{message.role === "user" ? "You" : "IntelAura"}</strong>
                    <p>{message.text}</p>
                  </article>
                ))}
              </div>
              </section>
            )}
            <div className="voice-history-bar"><span className="voice-history-label">VOICE HISTORY</span><FeatureHistory currentId={currentHistoryId} entries={history.entries} historyError={history.historyError} remove={history.remove} onNew={resetVoice} onSelect={loadHistory} /></div>
          </section>
        )}
      </main>
    </div>
  );
}

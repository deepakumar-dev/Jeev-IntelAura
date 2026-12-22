import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { API_BASE_URL } from "../lib/api";
import FeatureHistory, { useFeatureHistory, type FeatureHistoryEntry } from "../components/FeatureHistory";
import {
  ArrowLeft, ArrowRight, Bot, Brain, BriefcaseBusiness, CheckCircle2,
  Code2, Compass, FileText, GraduationCap, LoaderCircle, Play, RotateCcw,
  Search, Sparkles, Square, WandSparkles,
} from "lucide-react";
import "./Agents.css";

type AgentId = "research" | "developer" | "writer" | "study" | "planner" | "analyst";
type Agent = {
  id: AgentId;
  name: string;
  role: string;
  description: string;
  icon: typeof Bot;
  tone: string;
  instruction: string;
  mode?: "quick" | "deep";
};

const agents: Agent[] = [
  { id: "research", name: "Research Agent", role: "Explore & explain", description: "Search current sources, compare viewpoints and organise findings.", icon: Search, tone: "cyan", mode: "deep", instruction: "You are Jeev IntelAura's Research Agent. Use the supplied current web research results, cite only the source links and numbers included in the context, compare viewpoints, explain limitations and give useful next steps. Never invent citations or claim that a source says something not present in the search material." },
  { id: "developer", name: "Developer Agent", role: "Build & debug", description: "Plan code, explain errors and guide software development.", icon: Code2, tone: "blue", instruction: "You are Jeev IntelAura's Developer Agent. Help with software engineering. First understand the goal and constraints, then provide a practical implementation, explain important decisions, include complete code where appropriate, and mention how to test it. Never claim to have run code unless you actually have." },
  { id: "writer", name: "Writing Agent", role: "Create & communicate", description: "Draft, improve and structure clear written content.", icon: FileText, tone: "pink", instruction: "You are Jeev IntelAura's Writing Agent. Produce clear, audience-appropriate writing. Preserve the user's meaning and requested format. If the user asks for a finished message or document, provide polished copy that can be used directly." },
  { id: "study", name: "Study Agent", role: "Learn & practise", description: "Teach concepts step by step and create practice questions.", icon: GraduationCap, tone: "violet", instruction: "You are Jeev IntelAura's Study Agent. Teach in a beginner-friendly way, explain concepts step by step with examples, identify common misunderstandings, and finish with a short recap or practice activity when useful. Do not assume the learner already knows advanced terminology." },
  { id: "planner", name: "Planning Agent", role: "Organise & execute", description: "Turn a goal into milestones, tasks and realistic priorities.", icon: Compass, tone: "green", instruction: "You are Jeev IntelAura's Planning Agent. Convert the user's goal into a realistic plan. Identify the outcome, break work into ordered steps, estimate effort only when enough information exists, highlight dependencies and risks, and define a clear first action." },
  { id: "analyst", name: "Analysis Agent", role: "Reason & decide", description: "Evaluate options, identify trade-offs and summarise decisions.", icon: Brain, tone: "gold", instruction: "You are Jeev IntelAura's Analysis Agent. Analyse the user's question carefully. Separate facts, assumptions and unknowns; compare options using relevant criteria; explain trade-offs; and give a balanced conclusion without pretending certainty." },
];

async function readAgentResponse(prompt: string, signal: AbortSignal, onChunk: (chunk: string) => void, mode: "quick" | "deep" = "quick") {
  const response = await fetch(`${API_BASE_URL}/api/agents/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    signal,
    body: JSON.stringify({ message: prompt, history: [], mode }),
  });

  if (!response.ok) {
    let message = "The agent could not complete this task.";
    try {
      const data = await response.json();
      message = data.error || message;
    } catch { /* Keep fallback message. */ }
    throw new Error(message);
  }
  if (!response.body) throw new Error("The server did not return a streaming response.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let complete = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    if (chunk) {
      complete += chunk;
      onChunk(chunk);
    }
  }
  const tail = decoder.decode();
  if (tail) {
    complete += tail;
    onChunk(tail);
  }
  return complete;
}

export default function Agents() {
  const [selected, setSelected] = useState<AgentId>("planner");
  const [task, setTask] = useState("");
  const [result, setResult] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [workflow, setWorkflow] = useState(true);
  const [researchUnavailable, setResearchUnavailable] = useState(false);
  const [currentHistoryId, setCurrentHistoryId] = useState<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const activeAgent = useMemo(() => agents.find((agent) => agent.id === selected) || agents[0], [selected]);
  const history = useFeatureHistory(`agent-${selected}`);

  useEffect(() => { setCurrentHistoryId(null); }, [selected]);

  async function runAgent() {
    const cleanTask = task.trim();
    if (!cleanTask || busy) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setBusy(true);
    setError("");
    setResult("");
    setResearchUnavailable(false);
    let finalResult = "";

    try {
      if (workflow) {
        setStatus("Step 1 of 2 · Creating a task plan…");
        let plan = "";
        await readAgentResponse(
          `Act as a task-planning coordinator. Create a concise, ordered plan for this task. Do not perform the task yet. Identify the goal, key steps, dependencies and risks.\n\nTask:\n${cleanTask}`,
          controller.signal,
          (chunk) => { plan += chunk; setResult(`## Step 1 · Task plan\n\n${plan}`); },
        );
        if (activeAgent.mode === "deep" && /web search is not configured|TAVILY_API_KEY/i.test(plan)) {
          setResearchUnavailable(true);
          setResult(plan);
          setStatus("Research setup required");
          return;
        }
        setStatus("Step 2 of 2 · Specialist agent is working…");
        let execution = "";
        const specialistPrompt = `${activeAgent.instruction}\n\nA planning agent prepared this plan:\n${plan}\n\nNow carry out the user's task as far as possible. Be transparent about any step that requires external tools, live data, or user action.\n\nUser's task:\n${cleanTask}`;
        await readAgentResponse(specialistPrompt, controller.signal, (chunk) => {
          execution += chunk;
          setResult(`## Step 1 · Task plan\n\n${plan}\n\n## Step 2 · ${activeAgent.name}\n\n${execution}`);
        }, activeAgent.mode || "quick");
        finalResult = `## Step 1 · Task plan\n\n${plan}\n\n## Step 2 · ${activeAgent.name}\n\n${execution}`;
      } else {
        setStatus(`${activeAgent.name} is working…`);
        let responseText = "";
        await readAgentResponse(`${activeAgent.instruction}\n\nUser's task:\n${cleanTask}`, controller.signal, (chunk) => {
          responseText += chunk;
          setResult((previous) => previous + chunk);
        }, activeAgent.mode || "quick");
        finalResult = responseText;
        if (activeAgent.mode === "deep" && /web search is not configured|TAVILY_API_KEY/i.test(responseText)) {
          setResearchUnavailable(true);
          setStatus("Research setup required");
        }
      }
      const saved = await history.save(cleanTask, [
        { role: "user", text: cleanTask, metadata: { agent: selected, workflow } },
        { role: "assistant", text: finalResult },
      ], null);
      if (saved) setCurrentHistoryId(saved.id);
      setStatus(saved ? "Completed · saved to this agent's history" : "Completed · history could not be saved");
    } catch (runError) {
      if (runError instanceof Error && runError.name === "AbortError") {
        setStatus("Stopped");
      } else {
        setError(runError instanceof Error ? runError.message : "Something went wrong.");
        setStatus("Could not complete");
      }
    } finally {
      setBusy(false);
      controllerRef.current = null;
    }
  }

  function stopAgent() {
    controllerRef.current?.abort();
  }

  function resetAgent() {
    if (busy) stopAgent();
    setTask("");
    setResult("");
    setError("");
    setStatus("");
    setCurrentHistoryId(null);
  }

  function loadHistory(entry: FeatureHistoryEntry) {
    const userMessage = entry.messages.find((item) => item.role === "user");
    const assistantMessage = [...entry.messages].reverse().find((item) => item.role === "assistant");
    if (typeof userMessage?.metadata?.agent === "string" && agents.some((agent) => agent.id === userMessage.metadata?.agent)) setSelected(userMessage.metadata.agent as AgentId);
    if (typeof userMessage?.metadata?.workflow === "boolean") setWorkflow(userMessage.metadata.workflow);
    setTask(userMessage?.text || entry.title);
    setResult(assistantMessage?.text || "");
    setError("");
    setStatus("Loaded saved agent task");
    setCurrentHistoryId(entry.id);
  }

  const Icon = activeAgent.icon;

  return (
    <main className="agents-page">
      <header className="agents-topbar">
        <Link to="/" className="agents-back"><ArrowLeft size={17} /> Dashboard</Link>
        <div className="agents-brand"><span><Sparkles size={17} /></span> JEEV SPACE INTELAURA</div>
        <div className="agents-header-actions" style={{ display: "flex", alignItems: "center", gap: 8 }}><FeatureHistory currentId={currentHistoryId} entries={history.entries} historyError={history.historyError} remove={history.remove} onNew={resetAgent} onSelect={loadHistory} /><Link to="/chat" className="agents-chat-link">Open Chat <ArrowRight size={16} /></Link></div>
      </header>

      <section className="agents-hero">
        <div className="agents-hero-orb"><Bot size={35} /></div>
        <span className="agents-eyebrow">YOUR AI TEAM</span>
        <h1>Meet your <span>AI Agents.</span></h1>
        <p>Choose a specialist or let a two-step workflow plan your task before a specialist works on it.</p>
        <div className="agents-status-pill"><span /> {activeAgent.mode === "deep" ? "Live research mode · requires Tavily" : "Connected AI specialist"}</div>
      </section>

      <section className="agents-layout">
        <div className="agents-library">
          <div className="agents-section-heading"><div><span>THE TEAM</span><h2>Choose an agent</h2></div><small>{agents.length} specialists</small></div>
          <div className="agents-grid">
            {agents.map((agent) => {
              const AgentIcon = agent.icon;
              return (
                <button key={agent.id} type="button" className={`agent-card ${selected === agent.id ? "selected" : ""}`} onClick={() => setSelected(agent.id)}>
                  <span className={`agent-card-icon ${agent.tone}`}><AgentIcon size={22} /></span>
                  <span className="agent-card-copy"><strong>{agent.name}</strong><small>{agent.role}</small><em>{agent.description}</em></span>
                  {selected === agent.id && <CheckCircle2 className="agent-selected-check" size={18} />}
                </button>
              );
            })}
          </div>
          <div className="agents-capability-note"><BriefcaseBusiness size={18} /><p><strong>What agents can do today</strong><br />All specialists reason and generate outputs; Research uses live web search when Tavily is configured. Agents cannot independently edit files, execute code, or perform background actions.</p></div>
        </div>

        <div className="agent-workbench">
          <div className="workbench-heading"><div className={`agent-card-icon ${activeAgent.tone}`}><Icon size={22} /></div><div><span>ACTIVE SPECIALIST</span><h2>{activeAgent.name}</h2><p>{activeAgent.description}</p></div></div>
          <label className="agent-task-label" htmlFor="agent-task">What would you like this agent to do?</label>
          <textarea id="agent-task" value={task} onChange={(event) => setTask(event.target.value)} placeholder="Describe your goal, question or task in detail…" rows={6} disabled={busy} />
          <label className={`agent-workflow-option ${workflow ? "enabled" : ""}`}>
            <input type="checkbox" checked={workflow} onChange={(event) => setWorkflow(event.target.checked)} disabled={busy} />
            <span><strong>Use plan + specialist workflow</strong><small>First create a plan, then ask the selected specialist to complete the task.</small></span>
            <span className="workflow-badge">2 STEPS</span>
          </label>
          <div className="agent-workbench-actions">
            <button className="agent-run-button" onClick={() => void runAgent()} disabled={!task.trim() || busy}><Play size={17} /> {busy ? "Working…" : "Run agent"}</button>
            {busy ? <button className="agent-stop-button" onClick={stopAgent}><Square size={15} /> Stop</button> : <button className="agent-reset-button" onClick={resetAgent}><RotateCcw size={15} /> Reset</button>}
          </div>
          {status && <div className="agent-run-status"><LoaderCircle size={15} className={busy ? "spinning" : ""} /> {status}</div>}
          {error && <div className="agent-error" role="alert">{error}</div>}
          {researchUnavailable && <div className="agent-error" role="status">Live Research Agent needs TAVILY_API_KEY configured in the server environment. Other specialists remain available.</div>}
          {result && <section className="agent-result"><div className="agent-result-heading"><Sparkles size={17} /><strong>Agent output</strong><button onClick={() => void navigator.clipboard.writeText(result)}>Copy result</button></div><div className="agent-result-content"><ReactMarkdown remarkPlugins={[remarkGfm]}>{result}</ReactMarkdown></div></section>}
          {!result && !busy && <div className="agent-empty-state"><WandSparkles size={26} /><strong>Your agent's workspace is ready</strong><span>Enter a task above and run the agent to see its response here.</span></div>}
        </div>
      </section>
      <footer className="agents-footer">Jeev Space IntelAura <span>·</span> AI Agents MVP</footer>
    </main>
  );
}

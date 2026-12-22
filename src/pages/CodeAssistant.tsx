import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link } from "react-router-dom";
import {
  ArrowLeft, Bug, Check, Clipboard, Code2, FileCode2, LoaderCircle,
  Play, RotateCcw, Search, ShieldCheck, Sparkles, Square, WandSparkles, Upload, FolderOpen, Save, Terminal, Download, Pencil, X,
} from "lucide-react";
import { API_BASE_URL } from "../lib/api";
import FeatureHistory, { useFeatureHistory, type FeatureHistoryEntry } from "../components/FeatureHistory";
import "./CodeAssistant.css";

type TaskMode = "generate" | "debug" | "review" | "explain" | "tests";
type CodeWorkspace = { connected: boolean; rootName: string; files: string[]; scripts: string[] };

const taskModes: { id: TaskMode; label: string; description: string; icon: typeof Code2 }[] = [
  { id: "generate", label: "Build", description: "Design and write a solution", icon: WandSparkles },
  { id: "debug", label: "Debug", description: "Find the cause and fix it", icon: Bug },
  { id: "review", label: "Review", description: "Check quality and risks", icon: ShieldCheck },
  { id: "explain", label: "Explain", description: "Understand unfamiliar code", icon: Search },
  { id: "tests", label: "Write tests", description: "Create useful test coverage", icon: Check },
];

const modeInstructions: Record<TaskMode, string> = {
  generate: "Act as a senior software engineer. Understand the requested behavior, state assumptions, and provide a practical implementation with complete code, integration notes, and test steps.",
  debug: "Act as a debugging engineer. Identify the most likely root cause from the supplied error and code, explain why it happens, propose a minimal fix, and include a regression test.",
  review: "Review the supplied code as a careful senior engineer. Prioritize concrete correctness, security, performance, and maintainability issues. Cite specific snippets or line context when available, explain impact, and suggest fixes. If no issue is evident, say so without inventing findings.",
  explain: "Explain the supplied code in clear steps. Describe its purpose, important data flow, edge cases, and relevant language or framework concepts. Do not rewrite it unless requested.",
  tests: "Create focused tests for the supplied code. Identify the test framework if provided; otherwise suggest a suitable framework and clearly label assumptions. Cover normal behavior, edge cases, and errors.",
};

async function streamCodeResponse(
  prompt: string,
  systemInstruction: string,
  signal: AbortSignal,
  onChunk: (chunk: string) => void,
) {
  const response = await fetch(`${API_BASE_URL}/api/code/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    signal,
    body: JSON.stringify({ message: prompt, systemInstruction }),
  });

  if (!response.ok) {
    let message = "The coding assistant could not complete this request.";
    try {
      const data = await response.json();
      message = data.error || message;
    } catch { /* Use the fallback for non-JSON errors. */ }
    throw new Error(message);
  }
  if (!response.body) throw new Error("The server did not return a streaming response.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    if (chunk) onChunk(chunk);
  }
  const tail = decoder.decode();
  if (tail) onChunk(tail);
}

export default function CodeAssistant() {
  const [mode, setMode] = useState<TaskMode>("generate");
  const [task, setTask] = useState("");
  const [language, setLanguage] = useState("TypeScript");
  const [code, setCode] = useState("");
  const [contextFileNames, setContextFileNames] = useState<string[]>([]);
  const [output, setOutput] = useState("");
  const [outputEditing, setOutputEditing] = useState(false);
  const [draftOutput, setDraftOutput] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [currentHistoryId, setCurrentHistoryId] = useState<number | null>(null);
  const [project, setProject] = useState<CodeWorkspace | null>(null);
  const [backendConnected, setBackendConnected] = useState(false);
  const [selectedProjectFiles, setSelectedProjectFiles] = useState<File[]>([]);
  const [projectError, setProjectError] = useState("");
  const [projectConnecting, setProjectConnecting] = useState(false);
  const [projectFile, setProjectFile] = useState("");
  const [projectContent, setProjectContent] = useState("");
  const [projectUpdatedAt, setProjectUpdatedAt] = useState<number | null>(null);
  const [projectBusy, setProjectBusy] = useState(false);
  const [terminalBusy, setTerminalBusy] = useState(false);
  const [terminalOutput, setTerminalOutput] = useState("");
  const [terminalStatus, setTerminalStatus] = useState("");
  const history = useFeatureHistory(`code-${mode}`);
  const controllerRef = useRef<AbortController | null>(null);
  const contextInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    projectInputRef.current?.setAttribute("webkitdirectory", "");
    projectInputRef.current?.setAttribute("directory", "");
  }, []);

  const connectProject = useCallback(async () => {
    setProjectConnecting(true);
    setProjectError("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/code/workspace`, { credentials: "include" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Project access is unavailable.");
      const workspace = data as CodeWorkspace;
      setBackendConnected(true);
      setProject(workspace.connected ? workspace : null);
    } catch (loadError) {
      setBackendConnected(false);
      setProject(null);
      setProjectError(loadError instanceof Error ? loadError.message : "Could not load project files.");
    } finally {
      setProjectConnecting(false);
    }
  }, []);

  useEffect(() => { void connectProject(); }, [connectProject]);

  async function uploadProject(files: FileList | null) {
    if (!files) return;
    const blockedSegments = new Set([".git", ".aws", ".ssh", ".codex", ".idea", ".vscode", "node_modules", "dist", "build", "coverage", "target"]);
    const allowedExtensions = new Set([".c", ".cc", ".cpp", ".cs", ".css", ".go", ".h", ".html", ".java", ".js", ".jsx", ".json", ".md", ".mjs", ".py", ".rb", ".rs", ".sql", ".sh", ".toml", ".ts", ".tsx", ".txt", ".vue", ".xml", ".yaml", ".yml"]);
    const sourceFiles = Array.from(files).filter((file) => {
      const relativePath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      const parts = relativePath.replace(/\\/g, "/").split("/");
      const extension = file.name.includes(".") ? `.${file.name.split(".").pop()?.toLowerCase()}` : "";
      return !parts.some((part) => blockedSegments.has(part.toLowerCase()) || part.toLowerCase().startsWith(".env") || /secret|credential|private[-_]?key|service-account/i.test(part)) && allowedExtensions.has(extension);
    });
    if (sourceFiles.length === 0) {
      setProjectError("No supported source files were found. Choose a project folder with code or project files.");
      return;
    }
    if (sourceFiles.length > 500 || sourceFiles.some((file) => file.size > 5 * 1024 * 1024) || sourceFiles.reduce((sum, file) => sum + file.size, 0) > 35 * 1024 * 1024) {
      setProjectError("Project uploads are limited to 500 files, 5 MB per file, and 35 MB total.");
      return;
    }
    setProjectError("");
    setSelectedProjectFiles(sourceFiles);
  }

  async function sendProjectUpload() {
    if (!selectedProjectFiles.length || projectBusy) return;
    if (project && !window.confirm("Upload this folder as a new working copy? It will replace the current uploaded copy for this account.")) return;
    setProjectBusy(true);
    setProjectError("");
    const formData = new FormData();
    const manifest = selectedProjectFiles.map((file) => (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name);
    formData.append("manifest", JSON.stringify(manifest));
    selectedProjectFiles.forEach((file) => formData.append("files", file, file.name));
    try {
      const response = await fetch(`${API_BASE_URL}/api/code/workspace/upload`, { method: "POST", credentials: "include", body: formData });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not upload this project.");
      setProject(data as CodeWorkspace);
      setBackendConnected(true);
      setSelectedProjectFiles([]);
      setProjectFile("");
      setProjectContent("");
      setProjectUpdatedAt(null);
      setProjectError("");
      setTerminalOutput("");
      setTerminalStatus("Project upload complete");
    } catch (uploadError) {
      setProjectError(uploadError instanceof Error ? uploadError.message : "Could not upload this project.");
    } finally {
      setProjectBusy(false);
    }
  }

  function downloadProjectFile() {
    if (!projectFile) return;
    const blob = new Blob([projectContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = projectFile.split("/").pop() || "project-file.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function openProjectFile(filePath: string) {
    if (!filePath) return;
    setProjectBusy(true);
    setProjectError("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/code/workspace/file?path=${encodeURIComponent(filePath)}`, { credentials: "include" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not open that project file.");
      setProjectFile(filePath);
      setProjectContent(data.content);
      setProjectUpdatedAt(data.updatedAt);
    } catch (loadError) {
      setProjectError(loadError instanceof Error ? loadError.message : "Could not open that project file.");
    } finally {
      setProjectBusy(false);
    }
  }

  async function saveProjectFile() {
    if (!projectFile || projectUpdatedAt === null || projectBusy) return;
    setProjectBusy(true);
    setProjectError("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/code/workspace/file`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ path: projectFile, content: projectContent, expectedUpdatedAt: projectUpdatedAt }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save that project file.");
      setProjectUpdatedAt(data.updatedAt);
      setTerminalStatus(`Saved ${projectFile}`);
    } catch (saveError) {
      setProjectError(saveError instanceof Error ? saveError.message : "Could not save that project file.");
    } finally {
      setProjectBusy(false);
    }
  }

  function addProjectFileToContext() {
    if (!projectFile) return;
    if (new Blob([code, projectContent]).size > 750 * 1024) {
      setProjectError("The selected project file would exceed the 750 KB coding context limit.");
      return;
    }
    setCode((current) => [current.trim(), `### ${projectFile}\n\n${projectContent}`].filter(Boolean).join("\n\n"));
    setContextFileNames((current) => current.includes(projectFile) ? current : [...current, projectFile].slice(0, 5));
    setProjectError("");
    setTerminalStatus(`Added ${projectFile} to the request context`);
  }

  async function runProjectScript(script: string) {
    setTerminalBusy(true);
    setTerminalStatus(`Running npm run ${script}…`);
    setTerminalOutput("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/code/workspace/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ script }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not run that project script.");
      setTerminalOutput(data.output || "Command finished without output.");
      setTerminalStatus(data.timedOut ? "Command stopped after the 2 minute limit" : data.success ? `Completed: npm run ${script}` : `Exit code ${data.exitCode ?? "unknown"}`);
    } catch (runError) {
      setTerminalOutput(runError instanceof Error ? runError.message : "Could not run that project script.");
      setTerminalStatus("Command could not run");
    } finally {
      setTerminalBusy(false);
    }
  }

  async function addContextFiles(files: FileList | null) {
    if (!files) return;
    const selectedFiles = Array.from(files);
    if (contextFileNames.length + selectedFiles.length > 5) {
      setError("Select no more than five source files for one coding request.");
      return;
    }
    const tooLarge = selectedFiles.find((file) => file.size > 200 * 1024);
    if (tooLarge) {
      setError(`${tooLarge.name} is larger than the 200 KB per-file limit. Select smaller source files.`);
      return;
    }
    const totalBytes = selectedFiles.reduce((sum, file) => sum + file.size, new Blob([code]).size);
    if (totalBytes > 750 * 1024) {
      setError("Keep the combined code context under 750 KB so the assistant can process it reliably.");
      return;
    }
    const fileText = await Promise.all(selectedFiles.map(async (file) => `### ${file.name}\n${await file.text()}`));
    setCode((current) => [current.trim(), ...fileText].filter(Boolean).join("\n\n"));
    setContextFileNames((current) => [...current, ...selectedFiles.map((file) => file.name)].slice(0, 5));
    setError("");
  }

  async function submitTask(event: FormEvent) {
    event.preventDefault();
    if (!task.trim() || busy) return;
    if (new Blob([code, task]).size > 750 * 1024) {
      setError("Keep the combined task and code context under 750 KB.");
      setStatus("Context is too large");
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    setBusy(true);
    setError("");
    setOutput("");
    setDraftOutput("");
    setOutputEditing(false);
    setStatus("Preparing your coding task…");

    const codeContext = code.trim()
      ? "\n\nProject source or error context selected by the user:\n\n```" + language + "\n" + code.trim() + "\n```"
      : "";
    const prompt = `Project language or stack: ${language}\n\nUser request:\n${task.trim()}${codeContext}\n\nBe specific and provide a complete, actionable solution. For debugging, identify the root cause before suggesting edits. When project files are supplied, account for their names and relationships. Include changed-file guidance and test commands where relevant.`;
    const systemInstruction = `You are IntelAura Code Assistant, a rigorous senior software engineer who helps users solve software problems. ${modeInstructions[mode]}\n\nYou can reason about the source files included in this request. You do not directly inspect other project files, run terminal commands, or save edits. The user can open and edit project files in the local workspace panel, explicitly save changes, and run the available project scripts there. Never claim you changed files or executed commands. Clearly mark assumptions and provide a concise change plan that the user can apply and verify.`;

    try {
      setStatus("Assistant is working…");
      let responseText = "";
      await streamCodeResponse(prompt, systemInstruction, controller.signal, (chunk) => {
        responseText += chunk;
        setOutput(responseText);
      });
      const saved = await history.save(task.trim(), [
        { role: "user", text: task.trim(), metadata: { mode, language, code: code.slice(0, 75000), contextTrimmedForHistory: code.length > 75000 } },
        { role: "assistant", text: responseText },
      ], null);
      if (saved) setCurrentHistoryId(saved.id);
      setStatus(saved ? "Response ready · saved to Coding Assistant history" : "Response ready · history could not be saved");
    } catch (requestError) {
      if (requestError instanceof Error && requestError.name === "AbortError") {
        setStatus("Request stopped");
      } else {
        setError(requestError instanceof Error ? requestError.message : "Something went wrong.");
        setStatus("Could not complete");
      }
    } finally {
      setBusy(false);
      controllerRef.current = null;
    }
  }

  function resetWorkspace() {
    controllerRef.current?.abort();
    setTask("");
    setCode("");
    setContextFileNames([]);
    setOutput("");
    setDraftOutput("");
    setOutputEditing(false);
    setStatus("");
    setError("");
    setBusy(false);
    setCurrentHistoryId(null);
  }

  function chooseMode(nextMode: TaskMode) {
    if (nextMode !== mode) {
      setMode(nextMode);
      setTask("");
      setCode("");
      setContextFileNames([]);
      setOutput("");
      setDraftOutput("");
      setOutputEditing(false);
      setError("");
      setStatus("");
      setCurrentHistoryId(null);
    }
  }

  function loadHistory(entry: FeatureHistoryEntry) {
    const userMessage = entry.messages.find((item) => item.role === "user");
    const assistantMessage = [...entry.messages].reverse().find((item) => item.role === "assistant");
    const metadata = userMessage?.metadata || {};
    if (typeof metadata.mode === "string" && taskModes.some((item) => item.id === metadata.mode)) setMode(metadata.mode as TaskMode);
    if (typeof metadata.language === "string") setLanguage(metadata.language);
    if (typeof metadata.code === "string") setCode(metadata.code);
    setContextFileNames([]);
    setTask(userMessage?.text || entry.title);
    setOutput(assistantMessage?.text || "");
    setDraftOutput("");
    setOutputEditing(false);
    setError("");
    setStatus(metadata.contextTrimmedForHistory === true ? "Loaded saved task · code context was shortened for history" : "Loaded saved coding task");
    setCurrentHistoryId(entry.id);
  }

  async function copyOutput() {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  async function saveOutputEdit() {
    const edited = draftOutput.trimEnd();
    if (!edited.trim()) return;
    setOutput(edited);
    setOutputEditing(false);
    const existing = history.entries.find((entry) => entry.id === currentHistoryId);
    const messages = existing
      ? existing.messages.map((item, index, items) => index === items.length - 1 && item.role === "assistant" ? { ...item, text: edited } : item)
      : [
          { role: "user" as const, text: task.trim(), metadata: { mode, language, code: code.slice(0, 75000), contextTrimmedForHistory: code.length > 75000 } },
          { role: "assistant" as const, text: edited },
        ];
    const saved = await history.save(existing?.title || task.trim() || "Edited coding response", messages, currentHistoryId);
    if (saved) {
      setCurrentHistoryId(saved.id);
      setStatus("Your edits are saved to Coding Assistant history");
    } else {
      setStatus("Your edits are applied in this workspace");
    }
  }

  return (
    <main className="code-assistant-page">
      <header className="ca-topbar">
        <Link to="/" className="ca-back"><ArrowLeft size={17} /> Dashboard</Link>
        <div className="ca-brand"><span><Code2 size={17} /></span> INTELAURA · CODE ASSISTANT</div>
        <div className="ca-header-actions" style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8 }}><FeatureHistory currentId={currentHistoryId} entries={history.entries} historyError={history.historyError} remove={history.remove} onNew={resetWorkspace} onSelect={loadHistory} /><Link to="/chat" className="ca-chat-link">Open AI Chat <ArrowLeft size={15} /></Link></div>
      </header>

      <div className="ca-shell">
        <section className="ca-hero">
          <div className="ca-hero-icon"><Code2 size={25} /></div>
          <span className="ca-eyebrow">YOUR CODING WORKSPACE</span>
          <h1>Build, debug, and understand code.</h1>
          <p>Describe a coding task, choose a specialist mode, and add relevant code or errors for context.</p>
          <div className="ca-trust-note"><ShieldCheck size={15} /> Open project files, review edits, and run project checks from this workspace.</div>
        </section>

        <section className="ca-local-workspace" aria-label="Your uploaded project workspace">
          <div className="ca-local-heading">
            <div><span className="ca-eyebrow">YOUR PROJECT</span><h2><FolderOpen size={18} /> {project ? project.rootName : "Project files and checks"}</h2></div>
            <div className="ca-local-actions"><span className={`ca-local-badge${backendConnected ? " ready" : ""}`}><i />{project ? "Project uploaded" : backendConnected ? "Backend ready" : "Not connected"}</span>{!backendConnected && <button type="button" className="ca-connect-button" onClick={() => void connectProject()} disabled={projectConnecting}><FolderOpen size={14} />{projectConnecting ? "Connecting…" : "Reconnect backend"}</button>}</div>
          </div>
          {project ? (
            <>
              <div className="ca-project-editor">
                <div className="ca-project-file-row">
                  <label className="ca-language">Project file<select value={projectFile} onChange={(event) => void openProjectFile(event.target.value)} disabled={projectBusy}><option value="">Choose a file…</option>{project.files.map((file) => <option key={file} value={file}>{file}</option>)}</select></label>
                  {projectFile && <><button type="button" className="ca-reset-button" onClick={addProjectFileToContext} disabled={projectBusy}><FileCode2 size={15} /> Add to request</button><button type="button" className="ca-reset-button" onClick={downloadProjectFile} disabled={projectBusy}><Download size={14} /> Download file</button><button type="button" className="ca-save-project-button" onClick={() => void saveProjectFile()} disabled={projectBusy}><Save size={15} /> {projectBusy ? "Working…" : "Save file"}</button></>}
                </div>
                {projectFile ? <textarea className="ca-project-editor-input" value={projectContent} onChange={(event) => setProjectContent(event.target.value)} spellCheck={false} disabled={projectBusy} aria-label={`Edit ${projectFile}`} /> : <div className="ca-project-placeholder"><FileCode2 size={20} /><span>Choose a project file to read or edit. Saving only happens when you click Save file.</span></div>}
              </div>
              <div className="ca-terminal-panel">
                <div className="ca-terminal-heading"><span><Terminal size={15} /> Project checks</span><small>Runs selected npm scripts in the local project folder</small></div>
                <div className="ca-terminal-actions">{project.scripts.map((script) => <button key={script} type="button" className="ca-reset-button" onClick={() => void runProjectScript(script)} disabled={terminalBusy}><Play size={13} /> npm run {script}</button>)}</div>
                {project.scripts.length === 0 && <p className="ca-local-empty">No supported project scripts were found.</p>}
                {terminalStatus && <div className="ca-terminal-status">{terminalBusy && <LoaderCircle size={13} className="spinning" />}{terminalStatus}</div>}
                {terminalOutput && <pre className="ca-terminal-output">{terminalOutput}</pre>}
              </div>
            </>
          ) : backendConnected ? <div className="ca-project-upload">
            <input ref={projectInputRef} type="file" multiple hidden onChange={(event) => { void uploadProject(event.target.files); event.target.value = ""; }} />
            <span className="ca-project-upload-icon"><FolderOpen size={23} /></span>
            <h3>Upload your project folder</h3>
            <p>Choose your own project folder. We’ll create a private working copy for your account, so Jeev IntelAura’s source files are never used.</p>
            <div className="ca-project-upload-actions"><button type="button" className="ca-connect-button" onClick={() => projectInputRef.current?.click()} disabled={projectBusy || terminalBusy}><FolderOpen size={15} /> Choose project folder</button>{selectedProjectFiles.length > 0 && <button type="button" className="ca-save-project-button" onClick={() => void sendProjectUpload()} disabled={projectBusy}>{projectBusy ? "Uploading…" : `Upload ${selectedProjectFiles.length} files`}</button>}</div>
            {selectedProjectFiles.length > 0 && <span className="ca-selected-project-count">{selectedProjectFiles.length} source files ready ({(selectedProjectFiles.reduce((sum, file) => sum + file.size, 0) / (1024 * 1024)).toFixed(1)} MB)</span>}
            <small>Up to 500 files · 5 MB per file · 35 MB total. Secret files, dependencies, and build folders are skipped.</small>
          </div> : <p className="ca-local-message">{projectError || (projectConnecting ? "Connecting to the local project service…" : "Reconnect to the local project service to upload your folder.")}</p>}
          {projectError && project && <div className="ca-error" role="alert">{projectError}</div>}
        </section>

        <section className="ca-mode-grid" aria-label="Coding task type">
          {taskModes.map((item) => {
            const Icon = item.icon;
            return <button type="button" key={item.id} className={`ca-mode-card${mode === item.id ? " active" : ""}`} onClick={() => chooseMode(item.id)} aria-pressed={mode === item.id}>
              <Icon size={18} /><span><b>{item.label}</b><small>{item.description}</small></span>
            </button>;
          })}
        </section>

        <form className="ca-workspace" onSubmit={(event) => void submitTask(event)}>
          <div className="ca-workspace-heading"><div><span className="ca-eyebrow">TASK SETUP</span><h2>{taskModes.find((item) => item.id === mode)?.label} with your coding assistant</h2></div><label className="ca-language">Language / stack<select value={language} onChange={(event) => setLanguage(event.target.value)} disabled={busy}><option>TypeScript</option><option>JavaScript</option><option>Python</option><option>React</option><option>Node.js</option><option>HTML / CSS</option><option>SQL</option><option>Other / mixed</option></select></label></div>
          <label className="ca-field-label" htmlFor="ca-task">What should the assistant help with?</label>
          <textarea id="ca-task" className="ca-task-input" value={task} onChange={(event) => setTask(event.target.value)} placeholder="Example: Add form validation to a React signup page. Explain the approach and include tests." rows={4} disabled={busy} required />
          <details className="ca-context">
            <summary><FileCode2 size={16} /> Add code, error output, or relevant context <span>Optional</span></summary>
            <div className="ca-file-context"><button type="button" className="ca-reset-button" onClick={() => contextInputRef.current?.click()} disabled={busy}><Upload size={15}/> Add source files</button><input ref={contextInputRef} type="file" accept=".txt,.md,.json,.js,.jsx,.ts,.tsx,.py,.html,.css,.sql,.java,.go,.rs,.php,.rb,.sh,.yml,.yaml,.toml" multiple hidden onChange={(event) => { void addContextFiles(event.target.files); event.target.value = ""; }}/>{contextFileNames.length > 0 && <span>{contextFileNames.join(", ")}</span>}</div>
            <textarea value={code} onChange={(event) => setCode(event.target.value)} placeholder="Paste only the relevant snippet, stack trace, or project details. Avoid secrets and credentials." rows={9} spellCheck={false} disabled={busy} />
          </details>
          <div className="ca-form-actions">
            <div className="ca-run-status">{status && <><LoaderCircle size={15} className={busy ? "spinning" : ""} /> {status}</>}</div>
            <button type="button" className="ca-reset-button" onClick={resetWorkspace} disabled={busy}><RotateCcw size={15} /> Clear</button>
            {busy ? <button type="button" className="ca-stop-button" onClick={() => controllerRef.current?.abort()}><Square size={14} /> Stop</button> : <button type="submit" className="ca-run-button" disabled={!task.trim()}><Play size={16} /> Ask coding assistant</button>}
          </div>
          {error && <div className="ca-error" role="alert">{error}</div>}
        </form>

        <section className="ca-output-panel" aria-live="polite">
          <div className="ca-output-heading"><div><span className="ca-eyebrow">ASSISTANT RESPONSE</span><h2><Sparkles size={18} /> Your coding workspace</h2></div>{output && <div className="ca-output-actions"><button type="button" className="ca-copy-button" onClick={() => void copyOutput()}><Clipboard size={15} /> {copied ? "Copied" : "Copy"}</button>{outputEditing ? <><button type="button" className="ca-edit-save-button" onClick={() => void saveOutputEdit()} disabled={!draftOutput.trim()}><Save size={14}/> Save edits</button><button type="button" className="ca-copy-button" onClick={() => { setDraftOutput(output); setOutputEditing(false); }}><X size={14}/> Cancel</button></> : <button type="button" className="ca-copy-button ca-edit-button" onClick={() => { setDraftOutput(output); setOutputEditing(true); }}><Pencil size={14}/> Edit</button>}</div>}</div>
          {output ? outputEditing ? <textarea className="ca-output-editor" value={draftOutput} onChange={(event) => setDraftOutput(event.target.value)} spellCheck={false} aria-label="Edit assistant response" /> : <div className="ca-output-content"><ReactMarkdown remarkPlugins={[remarkGfm]}>{output}</ReactMarkdown></div> : <div className="ca-empty-output"><Code2 size={25} /><b>Ready when you are</b><span>Your answer will stream here. Review suggestions and test them in your own development environment.</span></div>}
        </section>
        <footer className="ca-footer">Your original folder is never modified. The assistant only receives files you add to a request; edits are saved to your uploaded working copy. Download edited files when you want to move them back to your computer.</footer>
      </div>
    </main>
  );
}

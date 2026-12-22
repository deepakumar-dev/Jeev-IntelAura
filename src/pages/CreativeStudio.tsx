import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Download, Image, LoaderCircle, Play, RotateCcw, Sparkles, Square, Video } from "lucide-react";
import { API_BASE_URL, apiRequest } from "../lib/api";
import FeatureHistory, { useFeatureHistory, type FeatureHistoryEntry } from "../components/FeatureHistory";
import "./CodeAssistant.css";
import "./CreativeStudio.css";

type StudioKind = "image" | "video";
type MediaAsset = { id: string; name: string; size: number };
type MediaReadiness = { image: { configured: boolean; model: string; note: string }; video: { configured: boolean; projectConfigured: boolean; location: string; model: string; note: string } };

export default function CreativeStudio() {
  const kind: StudioKind = useLocation().pathname === "/video" ? "video" : "image";
  const isVideo = kind === "video";
  const [imageAction, setImageAction] = useState<"generate" | "edit">("generate");
  const [sourceImage, setSourceImage] = useState<File | null>(null);
  const [idea, setIdea] = useState("");
  const [aspectRatio, setAspectRatio] = useState(isVideo ? "16:9" : "1:1");
  const [asset, setAsset] = useState<MediaAsset | null>(null);
  const [mediaUrl, setMediaUrl] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [readiness, setReadiness] = useState<MediaReadiness | null>(null);
  const [currentHistoryId, setCurrentHistoryId] = useState<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const requestKeyRef = useRef<string | null>(null);
  const historyFeature = isVideo ? "video_generations" : imageAction === "edit" ? "image_edits" : "image_generations";
  const history = useFeatureHistory(historyFeature);

  useEffect(() => () => { if (mediaUrl) URL.revokeObjectURL(mediaUrl); }, [mediaUrl]);

  useEffect(() => {
    setAspectRatio(kind === "video" ? "16:9" : "1:1");
    setIdea(""); setAsset(null); setMediaUrl(""); setStatus(""); setError("");
    setCurrentHistoryId(null);
    requestKeyRef.current = null;
    setImageAction("generate"); setSourceImage(null);
  }, [kind]);

  useEffect(() => { setCurrentHistoryId(null); }, [historyFeature]);

  useEffect(() => {
    setReadiness(null);
    let active = true;
    void apiRequest<MediaReadiness>("/api/media/status")
      .then((result) => { if (active) setReadiness(result); })
      .catch(() => { if (active) setReadiness(null); });
    return () => { active = false; };
  }, []);

  async function loadAsset(id: string, signal: AbortSignal) {
    const response = await fetch(`${API_BASE_URL}/api/generate/file/${encodeURIComponent(id)}/download`, { credentials: "include", signal });
    if (!response.ok) throw new Error("Media was generated but could not be downloaded.");
    return URL.createObjectURL(await response.blob());
  }

  async function saveGeneratedAsset(prompt: string, generated: MediaAsset) {
    const saved = await history.save(prompt, [
      { role: "user", text: prompt, metadata: { aspectRatio } },
      { role: "assistant", text: `${imageAction === "edit" ? "Edited" : "Generated"} ${kind}: ${generated.name}`, metadata: { assetId: generated.id, assetName: generated.name, assetSize: generated.size, imageAction } },
    ], null);
    if (saved) setCurrentHistoryId(saved.id);
    return Boolean(saved);
  }

  async function loadHistory(entry: FeatureHistoryEntry) {
    const userMessage = entry.messages.find((item) => item.role === "user");
    const assistantMessage = [...entry.messages].reverse().find((item) => item.role === "assistant");
    const metadata = assistantMessage?.metadata || {};
    const assetId = metadata.assetId;
    if (typeof metadata.imageAction === "string" && ["edit", "generate"].includes(metadata.imageAction)) setImageAction(metadata.imageAction as "edit" | "generate");
    if (typeof userMessage?.metadata?.aspectRatio === "string") setAspectRatio(userMessage.metadata.aspectRatio);
    setIdea(userMessage?.text || entry.title);
    setError("");
    setCurrentHistoryId(entry.id);
    if (typeof assetId === "string") {
      const controller = new AbortController();
      controllerRef.current = controller;
      setBusy(true);
      setStatus("Loading saved media…");
      try {
        const url = await loadAsset(assetId, controller.signal);
        setAsset({ id: assetId, name: typeof metadata.assetName === "string" ? metadata.assetName : `saved-${kind}`, size: typeof metadata.assetSize === "number" ? metadata.assetSize : 0 });
        setMediaUrl(url);
        setStatus("Loaded saved generation");
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load this saved media.");
      } finally {
        setBusy(false);
        controllerRef.current = null;
      }
    } else {
      setAsset(null);
      setMediaUrl("");
      setStatus(assistantMessage?.text || "Loaded saved prompt");
    }
  }

  async function generate(event: FormEvent) {
    event.preventDefault();
    if (!idea.trim() || busy) return;
    const controller = new AbortController();
    requestKeyRef.current ||= crypto.randomUUID();
    controllerRef.current = controller;
    setBusy(true); setError(""); setAsset(null); setMediaUrl("");

    try {
      if (!isVideo) {
        if (imageAction === "edit" && !sourceImage) throw new Error("Choose an image to edit first.");
        setStatus(imageAction === "edit" ? "Editing your image… This may take a little while." : "Generating your image… This may take a little while.");
        const requestBody = imageAction === "edit" ? new FormData() : null;
        if (requestBody && sourceImage) { requestBody.append("image", sourceImage); requestBody.append("prompt", idea.trim()); requestBody.append("idempotencyKey", requestKeyRef.current || ""); }
        const result = await apiRequest<{ success: boolean; image: MediaAsset }>(imageAction === "edit" ? "/api/media/images/edit" : "/api/media/images", {
          method: "POST", body: requestBody || JSON.stringify({ prompt: idea.trim(), aspectRatio, idempotencyKey: requestKeyRef.current }), signal: controller.signal,
        });
        const url = await loadAsset(result.image.id, controller.signal);
        setAsset(result.image); setMediaUrl(url);
        const saved = await saveGeneratedAsset(idea.trim(), result.image);
        requestKeyRef.current = null;
        setStatus(saved ? `${imageAction === "edit" ? "Edited image" : "Generated image"} saved to ${imageAction === "edit" ? "Image Edit" : "Image Generation"} history.` : "Image created; history could not be saved.");
        return;
      }

      setStatus("Starting video generation…");
      const started = await apiRequest<{ success: boolean; operationId: string }>("/api/media/videos", {
        method: "POST", body: JSON.stringify({ prompt: idea.trim(), aspectRatio, idempotencyKey: requestKeyRef.current }), signal: controller.signal,
      });
      setStatus("Video is rendering. This commonly takes a few minutes; keep this page open.");
      let completedAsset: MediaAsset | null = (started as typeof started & { status?: string; video?: MediaAsset }).status === "completed" ? (started as typeof started & { video?: MediaAsset }).video || null : null;
      while (!controller.signal.aborted) {
        if (completedAsset) break;
        await new Promise<void>((resolve, reject) => {
          const onAbort = () => { window.clearTimeout(timer); reject(new DOMException("Generation stopped", "AbortError")); };
          const timer = window.setTimeout(() => { controller.signal.removeEventListener("abort", onAbort); resolve(); }, 10000);
          controller.signal.addEventListener("abort", onAbort, { once: true });
        });
        const progress = await apiRequest<{ success: boolean; status: string; video?: MediaAsset }>(`/api/media/videos/${encodeURIComponent(started.operationId)}`, { signal: controller.signal });
        if (progress.status === "completed" && progress.video) { completedAsset = progress.video; break; }
        setStatus("Video is still rendering… Checking again shortly.");
      }
      if (!completedAsset) return;
      const url = await loadAsset(completedAsset.id, controller.signal);
      setAsset(completedAsset); setMediaUrl(url);
      const saved = await saveGeneratedAsset(idea.trim(), completedAsset);
      requestKeyRef.current = null;
      setStatus(saved ? "Video generated and saved to Video Studio history." : "Video generated; history could not be saved.");
    } catch (requestError) {
      if (requestError instanceof Error && requestError.name === "AbortError") setStatus("Generation stopped. The provider may continue processing the request.");
      else setError(requestError instanceof Error ? requestError.message : "Media generation failed.");
    } finally { setBusy(false); controllerRef.current = null; }
  }

  function reset() {
    controllerRef.current?.abort();
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    setIdea(""); setAsset(null); setMediaUrl(""); setError(""); setStatus(""); setBusy(false);
    setCurrentHistoryId(null);
    requestKeyRef.current = null;
    setSourceImage(null);
  }

  function download() {
    if (!mediaUrl || !asset) return;
    const anchor = document.createElement("a"); anchor.href = mediaUrl; anchor.download = asset.name; anchor.click();
  }

  const TitleIcon = isVideo ? Video : Image;
  return <main className="code-assistant-page">
    <header className="ca-topbar"><Link to="/" className="ca-back"><ArrowLeft size={17}/> Dashboard</Link><div className="ca-brand"><span><TitleIcon size={17}/></span> INTELAURA · {isVideo ? "VIDEO" : "IMAGE"} STUDIO</div><div className="ca-header-actions" style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8 }}><FeatureHistory currentId={currentHistoryId} entries={history.entries} historyError={history.historyError} remove={history.remove} onNew={reset} onSelect={(entry) => void loadHistory(entry)} /><Link to="/chat" className="ca-chat-link">Open AI Chat <ArrowLeft size={15}/></Link></div></header>
    <div className="ca-shell">
      <section className="ca-hero"><div className="ca-hero-icon"><TitleIcon size={25}/></div><span className="ca-eyebrow">GENERATIVE MEDIA WORKSPACE</span><h1>{isVideo ? "Generate a video from your idea." : imageAction === "edit" ? "Edit an image with AI." : "Generate an image from your idea."}</h1><p>{!isVideo && imageAction === "edit" ? "Upload an image and describe the changes. The original remains private and the edited output is saved to your history." : "Describe the media you want. IntelAura will send the request to its configured generative media model and show the actual output here."}</p><div className="ca-trust-note"><Sparkles size={15}/>{isVideo ? readiness?.video.configured ? `Veo · ${readiness.video.model} · ${readiness.video.location}` : readiness?.video.note || "Checking Vertex AI setup…" : readiness?.image.configured ? `Gemini image model · ${readiness.image.model} · ${readiness.image.note}` : readiness?.image.note || "Checking Gemini image setup…"}</div></section>
      {isVideo && readiness && !readiness.video.configured && <div className="ca-error" role="status">Video generation is not configured on this backend yet. Set GOOGLE_CLOUD_PROJECT, configure Google Application Default Credentials, enable Vertex AI and billing, then restart the backend.</div>}
      {!isVideo && readiness && !readiness.image.configured && <div className="ca-error" role="status">{readiness.image.note}</div>}
      <form ref={formRef} className="ca-workspace" onSubmit={(event) => void generate(event)}>
        {!isVideo && <div className="ca-form-actions" style={{ marginTop: 0, marginBottom: 16 }}><button type="button" className={`ca-mode-card${imageAction === "generate" ? " active" : ""}`} onClick={() => { setImageAction("generate"); setSourceImage(null); requestKeyRef.current = null; }}>Generate image</button><button type="button" className={`ca-mode-card${imageAction === "edit" ? " active" : ""}`} onClick={() => { setImageAction("edit"); requestKeyRef.current = null; }}>Edit image</button></div>}
        <div className="ca-workspace-heading"><div><span className="ca-eyebrow">GENERATION SETTINGS</span><h2>Describe what to create</h2></div><label className="ca-language">Aspect ratio<select value={aspectRatio} onChange={(event) => setAspectRatio(event.target.value)} disabled={busy}>{(isVideo ? ["16:9", "9:16"] : ["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16"]).map((ratio) => <option key={ratio}>{ratio}</option>)}</select></label></div>
        {!isVideo && imageAction === "edit" && <label className="ca-field-label" htmlFor="creative-source-image">Image to edit<input id="creative-source-image" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(event) => { setSourceImage(event.target.files?.[0] || null); requestKeyRef.current = null; }} />{sourceImage && <small>{sourceImage.name} · {(sourceImage.size / (1024 * 1024)).toFixed(1)} MB</small>}</label>}
        <label className="ca-field-label" htmlFor="creative-idea">{isVideo ? "Video description" : imageAction === "edit" ? "Describe the image edit" : "Image description"}</label><textarea id="creative-idea" className="ca-task-input" value={idea} onChange={(event) => { setIdea(event.target.value); requestKeyRef.current = null; }} placeholder={isVideo ? "Describe the scene, subject, action, camera movement, mood and visual style…" : imageAction === "edit" ? "Example: Replace the background with a sunset beach while keeping the person unchanged…" : "Describe the subject, setting, composition, lighting and visual style…"} rows={5} required disabled={busy}/>
        <div className="ca-form-actions"><div className="ca-run-status">{status && <><LoaderCircle size={15} className={busy ? "spinning" : ""}/>{status}</>}</div><button type="button" className="ca-reset-button" onClick={reset} disabled={busy}><RotateCcw size={15}/> Clear</button>{busy ? <button type="button" className="ca-stop-button" onClick={() => controllerRef.current?.abort()}><Square size={14}/> Stop</button> : <button type="submit" className="ca-run-button" disabled={!idea.trim() || (!isVideo && imageAction === "edit" && !sourceImage)}><Play size={16}/> {imageAction === "edit" ? "Edit image" : "Generate"} {isVideo ? "video" : "image"}</button>}</div>
        {error && <div className="ca-error" role="alert">{error}{/temporarily unavailable|try again shortly/i.test(error) && <button type="button" className="ca-retry-button" onClick={() => formRef.current?.requestSubmit()} disabled={busy}>Retry generation</button>}{/available for this plan|not included in the Free|available for today|available for this billing month/i.test(error) && <Link className="ca-retry-button" to="/subscription">View plans &amp; usage</Link>}</div>}
      </form>
      <section className="ca-output-panel"><div className="ca-output-heading"><div><span className="ca-eyebrow">GENERATED OUTPUT</span><h2><Sparkles size={18}/>{asset ? asset.name : isVideo ? "Your video" : "Your image"}</h2></div>{asset && <button type="button" className="ca-copy-button" onClick={download}><Download size={15}/> Download</button>}</div>{mediaUrl ? <div className="ca-media-preview">{isVideo ? <video src={mediaUrl} controls playsInline /> : <img src={mediaUrl} alt={idea} />}</div> : <div className="ca-empty-output"><TitleIcon size={25}/><b>Your generated {isVideo ? "video" : "image"} will appear here</b><span>{isVideo ? "Video generation may take several minutes." : "Submit an image description to create real media, not just a prompt."}</span></div>}</section>
      <footer className="ca-footer">Media generation uses external Google services and may incur charges. Video generation requires Vertex AI project access, billing and server Application Default Credentials. Generated files are private to your signed-in account.</footer>
    </div>
  </main>;
}

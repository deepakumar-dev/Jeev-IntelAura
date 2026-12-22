import { useEffect, useState } from "react";
import { Clock3, History, Plus, Trash2 } from "lucide-react";
import { apiRequest } from "../lib/api";
import "./FeatureHistory.css";

export type FeatureHistoryMessage = {
  role: "user" | "assistant";
  text: string;
  metadata?: Record<string, string | number | boolean>;
};

export type FeatureHistoryEntry = {
  id: number;
  title: string;
  messages: FeatureHistoryMessage[];
  updatedAt: number;
};

type HistoryResponse = { success: boolean; conversations: Array<{ id: number; title: string; messages: FeatureHistoryMessage[]; updatedAt?: string }> };

type FeatureHistoryProps = {
  currentId: number | null;
  onNew: () => void;
  onSelect: (entry: FeatureHistoryEntry) => void;
  entries: FeatureHistoryEntry[];
  historyError: string;
  remove: (id: number) => Promise<boolean>;
};

export function useFeatureHistory(feature: string) {
  const [entries, setEntries] = useState<FeatureHistoryEntry[]>([]);
  const [historyError, setHistoryError] = useState("");

  useEffect(() => {
    let active = true;
    setEntries([]);
    apiRequest<HistoryResponse>(`/api/conversations?feature=${encodeURIComponent(feature)}`)
      .then(({ conversations }) => {
        if (!active) return;
        setEntries((conversations || []).map((item) => ({
          id: Number(item.id),
          title: item.title,
          messages: Array.isArray(item.messages) ? item.messages : [],
          updatedAt: item.updatedAt ? Date.parse(item.updatedAt) || Date.now() : Date.now(),
        })));
        setHistoryError("");
      })
      .catch((error: unknown) => {
        if (active) setHistoryError(error instanceof Error ? error.message : "Unable to load saved history.");
      });
    return () => { active = false; };
  }, [feature]);

  async function save(title: string, messages: FeatureHistoryMessage[], id: number | null) {
    if (!title.trim() || !messages.length) return null;
    try {
      const saved = await apiRequest<{ id: number }>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ feature, id: id || undefined, title: title.trim().slice(0, 120), messages }),
      });
      const entry = { id: Number(saved.id), title: title.trim().slice(0, 120), messages, updatedAt: Date.now() };
      setEntries((current) => [entry, ...current.filter((item) => item.id !== entry.id)].slice(0, 100));
      setHistoryError("");
      return entry;
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Unable to save this workspace history.");
      return null;
    }
  }

  async function remove(id: number) {
    try {
      await apiRequest(`/api/conversations/${id}?feature=${encodeURIComponent(feature)}`, { method: "DELETE" });
      setEntries((current) => current.filter((entry) => entry.id !== id));
      setHistoryError("");
      return true;
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Unable to delete this saved history.");
      return false;
    }
  }

  return { entries, historyError, save, remove };
}

export default function FeatureHistory({ currentId, onNew, onSelect, entries, historyError, remove }: FeatureHistoryProps) {
  const [open, setOpen] = useState(false);

  return <div className="feature-history">
    <button type="button" className="feature-history-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}><History size={15} /> History <span>{entries.length}</span></button>
    {open && <div className="feature-history-popover" role="region" aria-label="Saved workspace history">
      <div className="feature-history-heading"><strong>Saved here</strong><button type="button" onClick={() => { onNew(); setOpen(false); }}><Plus size={14} /> New</button></div>
      {historyError && <p className="feature-history-error" role="status">{historyError}</p>}
      {entries.length === 0 ? <p className="feature-history-empty">Completed work in this feature will be saved here.</p> : <ul>
        {entries.map((entry) => <li key={entry.id} className={entry.id === currentId ? "active" : ""}>
          <button type="button" className="feature-history-open" onClick={() => { onSelect(entry); setOpen(false); }}><Clock3 size={14} /><span>{entry.title}</span></button>
          <button type="button" className="feature-history-delete" aria-label={`Delete ${entry.title}`} onClick={() => void remove(entry.id)}><Trash2 size={14} /></button>
        </li>)}
      </ul>}
    </div>}
  </div>;
}

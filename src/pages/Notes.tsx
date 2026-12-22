import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Bell, BellRing, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Plus, Sparkles, Trash2 } from "lucide-react";
import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";
import { useAuth } from "../context/AuthContext";
import "./Notes.css";

type Note = { id: string; title: string; body: string; reminderAt: string; createdAt: number; done: boolean; remindedAt: number | null };

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function readNotes(key: string): Note[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(saved) ? saved.filter((item): item is Note => item && typeof item.id === "string" && typeof item.title === "string") : [];
  } catch {
    return [];
  }
}

export default function Notes() {
  const { user } = useAuth();
  const storageKey = `intelaura-notes-${user?.id || "guest"}`;
  const [notes, setNotes] = useState<Note[]>(() => readNotes(storageKey));
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [reminderAt, setReminderAt] = useState("");
  const [selectedDay, setSelectedDay] = useState(() => localDateKey(new Date()));
  const [weekOffset, setWeekOffset] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [reminderBanner, setReminderBanner] = useState("");
  const [filter, setFilter] = useState<"all" | "open" | "done">("all");
  const loadedStorageKey = useRef(storageKey);
  const firedReminders = useRef(new Set<string>());

  useEffect(() => {
    if (loadedStorageKey.current !== storageKey) {
      loadedStorageKey.current = storageKey;
      setNotes(readNotes(storageKey));
      return;
    }
    try { localStorage.setItem(storageKey, JSON.stringify(notes)); } catch { setReminderBanner("Browser storage is full. Download or remove older notes to save more."); }
  }, [notes, storageKey]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const due = notes.filter((note) => !note.done && note.reminderAt && !note.remindedAt && !firedReminders.current.has(note.id) && new Date(note.reminderAt).getTime() <= Date.now());
    if (!due.length) return;
    const firedAt = Date.now();
    due.forEach((note) => firedReminders.current.add(note.id));
    setNotes((current) => current.map((note) => due.some((item) => item.id === note.id) ? { ...note, remindedAt: firedAt } : note));
    setReminderBanner(due.map((note) => `It's time to: ${note.title}`).join(" · "));
    if ("Notification" in window && Notification.permission === "granted") {
      try { due.forEach((note) => new Notification("Jeev IntelAura reminder", { body: `It's time to: ${note.title}` })); } catch { /* In-app banner remains visible. */ }
    }
  }, [notes]);

  const week = useMemo(() => {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start = new Date(today);
    start.setDate(today.getDate() - today.getDay() + weekOffset * 7);
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  }, [now, weekOffset]);

  const dayNotes = notes.filter((note) => {
    const noteDate = note.reminderAt ? localDateKey(new Date(note.reminderAt)) : localDateKey(new Date(note.createdAt));
    return noteDate === selectedDay && (filter === "all" || (filter === "done" ? note.done : !note.done));
  }).sort((left, right) => (left.reminderAt || "9999").localeCompare(right.reminderAt || "9999"));
  const openCount = notes.filter((note) => !note.done).length;

  async function createNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    if (reminderAt && "Notification" in window && Notification.permission === "default") {
      try { await Notification.requestPermission(); } catch { /* In-app reminders still work. */ }
    }
    const newNote: Note = { id: crypto.randomUUID(), title: cleanTitle, body: body.trim(), reminderAt, createdAt: Date.now(), done: false, remindedAt: null };
    setNotes((current) => [newNote, ...current]);
    const chosenDate = reminderAt ? new Date(reminderAt) : new Date();
    setSelectedDay(localDateKey(chosenDate));
    const weekStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay()).getTime();
    setWeekOffset(Math.round((weekStart(chosenDate) - weekStart(new Date())) / (7 * 24 * 60 * 60 * 1000)));
    setTitle(""); setBody(""); setReminderAt(""); setReminderBanner("");
  }

  function toggleDone(note: Note) {
    setNotes((current) => current.map((item) => item.id === note.id ? { ...item, done: !item.done } : item));
  }

  function deleteNote(id: string) {
    setNotes((current) => current.filter((note) => note.id !== id));
  }

  return <div className="app-layout notes-layout">
    <Sidebar />
    <main className="main-area">
      <Topbar />
      <div className="notes-content">
        <section className="notes-hero">
          <div><span className="notes-eyebrow"><Sparkles size={14}/> YOUR LITTLE PLANNER</span><h1>Notes &amp; Reminders</h1><p>Save a thought, plan a task, and get a nudge when it is time.</p></div>
          <div className="notes-clock"><span><Clock3 size={15}/> YOUR LOCAL TIME</span><strong>{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</strong><small>{Intl.DateTimeFormat().resolvedOptions().timeZone}</small></div>
        </section>

        {reminderBanner && <div className="notes-reminder-banner" role="alert"><BellRing size={18}/><strong>{reminderBanner}</strong><button type="button" onClick={() => setReminderBanner("")} aria-label="Dismiss reminder">×</button></div>}

        <div className="notes-layout-grid">
          <form className="notes-create-card" onSubmit={(event) => void createNote(event)}>
            <div className="notes-card-heading"><span className="notes-add-icon"><Plus size={19}/></span><div><span className="notes-eyebrow">CAPTURE IT</span><h2>New note or task</h2></div></div>
            <label>What do you need to remember?<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="Example: Finish my science project" required /></label>
            <label>Extra details<textarea value={body} onChange={(event) => setBody(event.target.value)} rows={3} maxLength={2000} placeholder="Add a little context or a checklist…" /></label>
            <label>Remind me at <input type="datetime-local" min={new Date(Date.now() - 60000).toISOString().slice(0, 16)} value={reminderAt} onChange={(event) => setReminderAt(event.target.value)} /></label>
            <button className="notes-save-button" type="submit"><Bell size={16}/> Save note &amp; reminder</button>
            <p className="notes-privacy-hint">Saved in this browser for your signed-in account. Reminder alerts work while this app is open.</p>
          </form>

          <section className="notes-calendar-card">
            <div className="notes-card-heading"><span className="notes-calendar-icon"><CalendarDays size={19}/></span><div><span className="notes-eyebrow">YOUR WEEK</span><h2>{now.toLocaleDateString([], { month: "long", year: "numeric" })}</h2></div></div>
            <div className="notes-week-nav"><button type="button" onClick={() => setWeekOffset((offset) => offset - 1)} aria-label="Previous week"><ChevronLeft size={15}/></button><span>{week[0].toLocaleDateString([], { month: "short", day: "numeric" })} – {week[6].toLocaleDateString([], { month: "short", day: "numeric" })}</span><button type="button" onClick={() => setWeekOffset((offset) => offset + 1)} aria-label="Next week"><ChevronRight size={15}/></button></div>
            <div className="notes-week-strip">{week.map((date) => {
              const key = localDateKey(date);
              const count = notes.filter((note) => !note.done && localDateKey(note.reminderAt ? new Date(note.reminderAt) : new Date(note.createdAt)) === key).length;
              return <button key={key} type="button" className={selectedDay === key ? "active" : ""} onClick={() => setSelectedDay(key)}><small>{date.toLocaleDateString([], { weekday: "short" })}</small><strong>{date.getDate()}</strong><i>{count > 0 ? count : ""}</i></button>;
            })}</div>
            <div className="notes-agenda-heading"><h3>{new Date(`${selectedDay}T12:00:00`).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</h3><span>{openCount} open</span></div>
            <div className="notes-filters"><button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")} type="button">All</button><button className={filter === "open" ? "active" : ""} onClick={() => setFilter("open")} type="button">To do</button><button className={filter === "done" ? "active" : ""} onClick={() => setFilter("done")} type="button">Done</button></div>
            <div className="notes-list">{dayNotes.length ? dayNotes.map((note) => <article className={`notes-item ${note.done ? "done" : ""}`} key={note.id}>
              <button type="button" className="notes-check" onClick={() => toggleDone(note)} aria-label={note.done ? "Mark as not done" : "Mark as done"} aria-pressed={note.done}>{note.done && <Check size={14}/>}</button>
              <div className="notes-item-copy"><strong>{note.title}</strong>{note.body && <p>{note.body}</p>}{note.reminderAt && <small><Clock3 size={12}/>{new Date(note.reminderAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}{note.remindedAt ? " · Reminder shown" : " · Reminder set"}</small>}</div>
              <button type="button" className="notes-delete" onClick={() => deleteNote(note.id)} aria-label={`Delete ${note.title}`}><Trash2 size={15}/></button>
            </article>) : <div className="notes-empty"><CalendarDays size={22}/><strong>Nothing planned here yet</strong><span>Add a note or choose another day.</span></div>}</div>
          </section>
        </div>
        <footer className="notes-footer">For reliable reminders, keep Jeev IntelAura open. Your browser may also ask permission to show notifications.</footer>
      </div>
    </main>
  </div>;
}

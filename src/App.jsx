import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  ArrowUpRight,
  Check,
  ChevronDown,
  Circle,
  Clock3,
  Database,
  Filter,
  HardDrive,
  Inbox,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import "./App.css";
import "./index.css";

const DATABASE_NAME = "field-notes-db";
const STORE_NAME = "tasks";
const META_STORE_NAME = "meta";

const seedTasks = [
  {
    id: "seed-1",
    title: "Send the project brief",
    project: "Studio North",
    priority: "High",
    completed: false,
    createdAt: Date.now() - 1000 * 60 * 18,
  },
  {
    id: "seed-2",
    title: "Research compact cameras",
    project: "Personal",
    priority: "Medium",
    completed: false,
    createdAt: Date.now() - 1000 * 60 * 50,
  },
  {
    id: "seed-3",
    title: "Book a table for Friday",
    project: "Personal",
    priority: "Low",
    completed: true,
    createdAt: Date.now() - 1000 * 60 * 60 * 2,
  },
];

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 2);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt");
        store.createIndex("completed", "completed");
        store.createIndex("priority", "priority");
      }
      if (!database.objectStoreNames.contains(META_STORE_NAME)) {
        database.createObjectStore(META_STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readTasks() {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => {
      database.close();
      resolve(request.result.sort((a, b) => b.createdAt - a.createdAt));
    };
    request.onerror = () => reject(request.error);
  });
}

async function saveTask(task) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(task);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => reject(transaction.error);
  });
}

async function removeTask(id) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => reject(transaction.error);
  });
}

async function resetTasks() {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      [STORE_NAME, META_STORE_NAME],
      "readwrite",
    );
    const store = transaction.objectStore(STORE_NAME);
    store.clear();
    seedTasks.forEach((task) => store.put(task));
    transaction
      .objectStore(META_STORE_NAME)
      .put({ key: "demo-seeded", value: true });
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => reject(transaction.error);
  });
}

async function getMetaValue(key) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(META_STORE_NAME, "readonly");
    const request = transaction.objectStore(META_STORE_NAME).get(key);
    request.onsuccess = () => {
      database.close();
      resolve(request.result?.value);
    };
    request.onerror = () => reject(request.error);
  });
}

const priorityClass = {
  High: "priority-high",
  Medium: "priority-medium",
  Low: "priority-low",
};
const formatTime = (timestamp) => {
  const minutes = Math.max(1, Math.round((Date.now() - timestamp) / 60000));
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.round(minutes / 60)} h ago`;
};

function App() {
  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState("All tasks");
  const [query, setQuery] = useState("");
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    project: "Personal",
    priority: "Medium",
  });
  const [isLoading, setIsLoading] = useState(true);
  const [lastSaved, setLastSaved] = useState(null);

  const loadTasks = useCallback(async () => {
    const storedTasks = await readTasks();
    const hasSeededDemo = await getMetaValue("demo-seeded");
    if (storedTasks.length === 0 && !hasSeededDemo) {
      await resetTasks();
      setTasks(await readTasks());
    } else {
      setTasks(storedTasks);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    const startup = window.setTimeout(() => {
      loadTasks().catch(() => setIsLoading(false));
    }, 0);
    return () => window.clearTimeout(startup);
  }, [loadTasks]);

  const visibleTasks = useMemo(
    () =>
      tasks.filter((task) => {
        const matchesFilter =
          filter === "All tasks" ||
          (filter === "Active" && !task.completed) ||
          (filter === "Completed" && task.completed);
        const normalizedQuery = query.trim().toLowerCase();
        const matchesQuery =
          !normalizedQuery ||
          task.title.toLowerCase().includes(normalizedQuery) ||
          task.project.toLowerCase().includes(normalizedQuery);
        return matchesFilter && matchesQuery;
      }),
    [filter, query, tasks],
  );

  const activeCount = tasks.filter((task) => !task.completed).length;
  const completedCount = tasks.length - activeCount;
  const completionRate = tasks.length
    ? Math.round((completedCount / tasks.length) * 100)
    : 0;
  const markSaved = () => setLastSaved(new Date());

  const handleToggle = async (task) => {
    const updatedTask = { ...task, completed: !task.completed };
    setTasks((current) =>
      current.map((item) => (item.id === task.id ? updatedTask : item)),
    );
    await saveTask(updatedTask);
    markSaved();
  };
  const handleDelete = async (id) => {
    setTasks((current) => current.filter((task) => task.id !== id));
    await removeTask(id);
    markSaved();
  };
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) return;
    const newTask = {
      id: crypto.randomUUID(),
      title: form.title.trim(),
      project: form.project.trim() || "Personal",
      priority: form.priority,
      completed: false,
      createdAt: Date.now(),
    };
    setTasks((current) => [newTask, ...current]);
    await saveTask(newTask);
    markSaved();
    setForm({ title: "", project: "Personal", priority: "Medium" });
    setIsComposerOpen(false);
  };
  const handleReset = async () => {
    await resetTasks();
    setTasks(await readTasks());
    setLastSaved(new Date());
  };

  return (
    <main className="app-shell">
      <div className="ambient ambient-top" />
      <div className="ambient ambient-bottom" />
      <section className="workspace" aria-label="Offline task manager demo">
        <header className="topbar">
          <a className="brand" href="#top" aria-label="Field Notes home">
            <span className="brand-mark">
              <Database size={18} strokeWidth={2.4} />
            </span>
            <span>field notes</span>
          </a>
          <div className="topbar-actions">
            <span className="sync-status">
              <span className="status-dot" />
              Saved locally
            </span>
            <button
              className="avatar"
              type="button"
              aria-label="Open account menu"
            >
              AK
            </button>
          </div>
        </header>
        <div className="page-grid" id="top">
          <aside className="sidebar">
            <nav className="nav-list" aria-label="Task filters">
              <button
                className={
                  filter === "All tasks" ? "nav-item active" : "nav-item"
                }
                onClick={() => setFilter("All tasks")}
                type="button"
              >
                <Inbox size={18} />
                <span>All tasks</span>
                <strong>{tasks.length}</strong>
              </button>
              <button
                className={filter === "Active" ? "nav-item active" : "nav-item"}
                onClick={() => setFilter("Active")}
                type="button"
              >
                <Circle size={18} />
                <span>Active</span>
                <strong>{activeCount}</strong>
              </button>
              <button
                className={
                  filter === "Completed" ? "nav-item active" : "nav-item"
                }
                onClick={() => setFilter("Completed")}
                type="button"
              >
                <Check size={18} />
                <span>Completed</span>
                <strong>{completedCount}</strong>
              </button>
            </nav>

          </aside>
          <div className="content">
            <section className="intro-row">
              <div>
                <p className="eyebrow">
                  <span />
                  Your workspace
                </p>
                <h1>Keep the work moving.</h1>
                <p className="subcopy">
                  A local-first task list that still works when the signal
                  drops.
                </p>
              </div>
              <button
                className="new-task-button"
                type="button"
                onClick={() => setIsComposerOpen(true)}
              >
                <Plus size={18} />
                New task
              </button>
            </section>
            <section className="stats-grid" aria-label="Task summary">
              <article className="stat-card">
                <p>Tasks in progress</p>
                <strong>{activeCount}</strong>
                <span>
                  <ArrowUpRight size={14} />
                  Focus for today
                </span>
              </article>
              <article className="stat-card">
                <p>Completed</p>
                <strong>{completedCount}</strong>
                <span className="soft-success">
                  <Check size={14} />
                  Nice momentum
                </span>
              </article>
              <article className="stat-card progress-card">
                <div>
                  <p>Completion rate</p>
                  <strong>{completionRate}%</strong>
                </div>
                <div
                  className="ring"
                  style={{ "--progress": `${completionRate * 3.6}deg` }}
                >
                  <span>{completionRate}</span>
                </div>
              </article>
            </section>
            <section className="tasks-panel">
              <div className="panel-heading">
                <div>
                  <h2>{filter}</h2>
                  <p>
                    {isLoading
                      ? "Opening your local database…"
                      : `${visibleTasks.length} task${visibleTasks.length === 1 ? "" : "s"} shown`}
                  </p>
                </div>
                <div className="toolbar">
                  <label className="search-box">
                    <Search size={17} />
                    <span className="sr-only">Search tasks</span>
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search"
                    />
                  </label>
                  <button className="filter-button" type="button">
                    <Filter size={16} />
                    Filter
                    <ChevronDown size={14} />
                  </button>
                </div>
              </div>
              <div className="task-list">
                {visibleTasks.map((task) => (
                  <article
                    className={`task-row ${task.completed ? "completed" : ""}`}
                    key={task.id}
                  >
                    <button
                      className="check-button"
                      type="button"
                      onClick={() => handleToggle(task)}
                      aria-label={`Mark ${task.title} as ${task.completed ? "active" : "completed"}`}
                    >
                      {task.completed && <Check size={15} strokeWidth={3} />}
                    </button>
                    <div className="task-copy">
                      <h3>{task.title}</h3>
                      <span>{task.project}</span>
                    </div>
                    <span
                      className={`priority ${priorityClass[task.priority]}`}
                    >
                      {task.priority}
                    </span>
                    <span className="time">
                      <Clock3 size={14} />
                      {formatTime(task.createdAt)}
                    </span>
                    <button
                      className="delete-button"
                      type="button"
                      onClick={() => handleDelete(task.id)}
                      aria-label={`Delete ${task.title}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </article>
                ))}
                {!isLoading && visibleTasks.length === 0 && (
                  <div className="empty-state">
                    <Archive size={27} />
                    <p>No matching tasks here.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setFilter("All tasks");
                        setQuery("");
                      }}
                    >
                      Clear filters
                    </button>
                  </div>
                )}
              </div>
            </section>

          </div>
        </div>
        <footer>
          <span>
            <Database size={14} />
            {lastSaved
              ? `Last saved ${lastSaved.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
              : "Local database ready"}
          </span>
          <span>Field Notes is a local-first demo</span>
        </footer>
      </section>
      {isComposerOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setIsComposerOpen(false)}
        >
          <form
            className="task-modal"
            onSubmit={handleSubmit}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              className="close-modal"
              type="button"
              onClick={() => setIsComposerOpen(false)}
              aria-label="Close new task form"
            >
              <X size={19} />
            </button>
            <span className="modal-kicker">
              <Plus size={14} />
              New local record
            </span>
            <h2>Add a task</h2>
            <p>It will be saved to IndexedDB on this device.</p>
            <label>
              What needs doing?
              <input
                autoFocus
                value={form.title}
                onChange={(event) =>
                  setForm({ ...form, title: event.target.value })
                }
                placeholder="e.g. Review the interview notes"
              />
            </label>
            <div className="form-pair">
              <label>
                Project
                <input
                  value={form.project}
                  onChange={(event) =>
                    setForm({ ...form, project: event.target.value })
                  }
                />
              </label>
              <label>
                Priority
                <select
                  value={form.priority}
                  onChange={(event) =>
                    setForm({ ...form, priority: event.target.value })
                  }
                >
                  <option>High</option>
                  <option>Medium</option>
                  <option>Low</option>
                </select>
              </label>
            </div>
            <button className="create-button" type="submit">
              Save task locally <ArrowUpRight size={17} />
            </button>
          </form>
        </div>
      )}
    </main>
  );
}

export default App;

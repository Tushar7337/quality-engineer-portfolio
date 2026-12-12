import { useEffect, useState, type FormEvent } from "react";
import {
  apiRequest,
  ApiRequestError,
  type Task,
  type TaskResponse,
  type User
} from "../api.js";
import { SelectField } from "./SelectField.js";

type TaskFilter = "all" | "active" | "completed";
type TaskPriority = Task["priority"];

interface TaskBoardProps {
  user: User;
  onSignOut: () => Promise<void>;
  onUnauthorized: () => void;
}

const statusOptions = [
  { label: "All tasks", value: "all" },
  { label: "Active", value: "active" },
  { label: "Completed", value: "completed" }
];

const priorityOptions = [
  { label: "Any priority", value: "all" },
  { label: "Low priority", value: "low" },
  { label: "Normal priority", value: "normal" },
  { label: "High priority", value: "high" }
];

const createPriorityOptions = [
  { label: "Normal", value: "normal" },
  { label: "Low", value: "low" },
  { label: "High", value: "high" }
];

function isTaskFilter(value: string): value is TaskFilter {
  return value === "all" || value === "active" || value === "completed";
}

function isTaskPriority(value: string): value is TaskPriority {
  return value === "low" || value === "normal" || value === "high";
}

export function TaskBoard({ user, onSignOut, onUnauthorized }: TaskBoardProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState("");
  const [createPriority, setCreatePriority] = useState<TaskPriority>("normal");
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    const timeout = window.setTimeout(() => {
      const query = new URLSearchParams({
        filter,
        priority: priorityFilter,
        q: search.trim()
      });
      setLoading(true);
      apiRequest<TaskResponse>(`/tasks?${query}`)
        .then((response) => {
          if (active) {
            setTasks(response.tasks);
            setError("");
          }
        })
        .catch((requestError: unknown) => {
          if (!active) return;
          if (requestError instanceof ApiRequestError && requestError.status === 401) {
            onUnauthorized();
            return;
          }
          setError(requestError instanceof Error ? requestError.message : "Could not load tasks.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, search ? 180 : 0);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [filter, onUnauthorized, priorityFilter, refreshKey, search]);

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError("");
    setNotice("");

    try {
      await apiRequest("/tasks", {
        method: "POST",
        body: JSON.stringify({ title, priority: createPriority })
      });
      setTitle("");
      setCreatePriority("normal");
      setFilter("all");
      setPriorityFilter("all");
      setSearch("");
      setNotice("Task created.");
      setRefreshKey((version) => version + 1);
    } catch (requestError) {
      if (requestError instanceof ApiRequestError && requestError.status === 401) {
        onUnauthorized();
        return;
      }
      setError(requestError instanceof Error ? requestError.message : "Could not create task.");
    }
  }

  async function updateTask(task: Task, action: "toggle" | "delete"): Promise<void> {
    setError("");
    setNotice("");
    try {
      if (action === "toggle") {
        await apiRequest(`/tasks/${encodeURIComponent(task.id)}`, {
          method: "PATCH",
          body: JSON.stringify({ completed: !task.completed })
        });
      } else {
        await apiRequest(`/tasks/${encodeURIComponent(task.id)}`, { method: "DELETE" });
      }
      setNotice(action === "toggle" ? "Task status updated." : "Task deleted.");
      setRefreshKey((version) => version + 1);
    } catch (requestError) {
      if (requestError instanceof ApiRequestError && requestError.status === 401) {
        onUnauthorized();
        return;
      }
      setError(requestError instanceof Error ? requestError.message : "Could not update task.");
    }
  }

  async function clearCompleted(): Promise<void> {
    setError("");
    setNotice("");
    try {
      const response = await apiRequest<{ deleted: number }>("/tasks?completed=true", { method: "DELETE" });
      setNotice(`${response.deleted} completed task${response.deleted === 1 ? "" : "s"} cleared.`);
      setRefreshKey((version) => version + 1);
    } catch (requestError) {
      if (requestError instanceof ApiRequestError && requestError.status === 401) {
        onUnauthorized();
        return;
      }
      setError(requestError instanceof Error ? requestError.message : "Could not clear completed tasks.");
    }
  }

  async function signOut(): Promise<void> {
    setError("");
    try {
      await onSignOut();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not sign out.");
    }
  }

  return (
    <div className="task-app" data-testid="task-app">
      <div className="task-app-top">
        <div>
          <p className="task-app-kicker">SIGNED IN AS {user.email.toUpperCase()}</p>
          <h3>
            Task board{" "}
            <span className="task-count" data-testid="task-count" aria-live="polite">
              {tasks.length} shown
            </span>
          </h3>
        </div>
        <div className="account-actions">
          <span className="user-name" data-testid="signed-in-name">{user.displayName}</span>
          <button type="button" className="clear-button" onClick={signOut} data-testid="signout-button">
            Sign out
          </button>
        </div>
      </div>

      <form className="task-form" onSubmit={handleCreate} data-testid="task-form">
        <label className="component-field task-title-field" htmlFor="task-input">
          <span>New task</span>
          <input
            id="task-input"
            name="task"
            type="text"
            placeholder="What needs to be tested?"
            maxLength={100}
            value={title}
            onChange={(event) => setTitle(event.currentTarget.value)}
            required
            data-testid="task-input"
          />
        </label>
        <SelectField
          id="task-priority"
          label="Priority"
          value={createPriority}
          options={createPriorityOptions}
          testId="task-priority"
          onChange={(value) => {
            if (isTaskPriority(value)) setCreatePriority(value);
          }}
        />
        <button className="button button-dark add-button" type="submit" data-testid="add-task">
          Add task <span aria-hidden="true">+</span>
        </button>
      </form>

      <div className="task-toolbar component-toolbar">
        <label className="component-field search-field" htmlFor="task-search">
          <span>Search tasks</span>
          <input
            id="task-search"
            type="search"
            placeholder="Search by task title"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            data-testid="task-search"
          />
        </label>
        <SelectField
          id="task-status-filter"
          label="Status filter"
          value={filter}
          options={statusOptions}
          testId="task-status-filter"
          onChange={(value) => {
            if (isTaskFilter(value)) setFilter(value);
          }}
        />
        <SelectField
          id="task-priority-filter"
          label="Priority filter"
          value={priorityFilter}
          options={priorityOptions}
          testId="task-priority-filter"
          onChange={setPriorityFilter}
        />
        <button className="clear-button" type="button" onClick={clearCompleted} data-testid="clear-completed">
          Clear completed
        </button>
      </div>

      {error && <p className="form-error" role="alert" data-testid="task-error">{error}</p>}
      {notice && <p className="form-notice" role="status" data-testid="task-notice">{notice}</p>}

      {loading && <p className="loading-state" role="status">Loading tasks…</p>}
      {!loading && (
        <ul className="task-list" data-testid="task-list" aria-label="Tasks">
          {tasks.map((task) => (
            <li
              className={"task-item" + (task.completed ? " is-complete" : "")}
              data-testid="task-item"
              data-task-id={task.id}
              key={task.id}
            >
              <button
                type="button"
                className="task-toggle"
                aria-label={(task.completed ? "Mark as active: " : "Complete: ") + task.title}
                aria-pressed={task.completed}
                onClick={() => updateTask(task, "toggle")}
                data-testid="toggle-task"
              >
                {task.completed ? "✓" : ""}
              </button>
              <span className="task-title" data-testid="task-title">{task.title}</span>
              <span className={`priority-badge priority-${task.priority}`} data-testid="task-priority-value">
                {task.priority}
              </span>
              <button
                type="button"
                className="task-delete"
                aria-label={`Delete: ${task.title}`}
                onClick={() => updateTask(task, "delete")}
                data-testid="delete-task"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {!loading && !error && tasks.length === 0 && (
        <div className="empty-state" data-testid="empty-state">
          <span className="empty-icon" aria-hidden="true">✓</span>
          <p className="empty-title">No matching tasks.</p>
          <p>Try changing the search or filters, or add a new task.</p>
        </div>
      )}

      <div className="task-app-footer">
        <span><span className="footer-dot"></span> AUTHENTICATED REST API</span>
        <span>Search · Dropdowns · Filters · CRUD</span>
      </div>
    </div>
  );
}

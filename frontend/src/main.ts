import "./styles.css";

type TaskFilter = "all" | "active" | "completed";

interface Task {
  id: string;
  title: string;
  completed: boolean;
}

interface TaskResponse {
  tasks: Task[];
}

interface SingleTaskResponse {
  task: Task;
}

interface ApiError {
  error?: string;
}

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Required page element is missing: ${selector}`);
  return element;
}

const form = requiredElement<HTMLFormElement>('[data-testid="task-form"]');
const input = requiredElement<HTMLInputElement>('[data-testid="task-input"]');
const list = requiredElement<HTMLUListElement>('[data-testid="task-list"]');
const emptyState = requiredElement<HTMLDivElement>('[data-testid="empty-state"]');
const count = requiredElement<HTMLSpanElement>('[data-testid="task-count"]');
const message = requiredElement<HTMLParagraphElement>('[data-testid="form-message"]');
const clearButton = requiredElement<HTMLButtonElement>('[data-testid="clear-completed"]');
const filterButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-filter]"));
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "/api";

let activeFilter: TaskFilter = "all";
let tasks: Task[] = [];

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers
    }
  });
  const payload = await response.json() as T & ApiError;

  if (!response.ok) {
    throw new Error(payload.error ?? `The request failed with status ${response.status}.`);
  }

  return payload;
}

function showError(error: unknown): void {
  message.textContent = error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function setActiveFilter(filter: TaskFilter): void {
  activeFilter = filter;
  filterButtons.forEach((button) => {
    const isActive = button.dataset.filter === filter;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}

function renderTasks(): void {
  list.replaceChildren();

  const visibleTasks = tasks.filter((task) => {
    if (activeFilter === "active") return !task.completed;
    if (activeFilter === "completed") return task.completed;
    return true;
  });

  visibleTasks.forEach((task) => {
    const item = document.createElement("li");
    item.className = "task-item" + (task.completed ? " is-complete" : "");
    item.dataset.testid = "task-item";
    item.dataset.taskId = task.id;

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "task-toggle";
    toggle.dataset.testid = "toggle-task";
    toggle.setAttribute("aria-label", (task.completed ? "Mark as active: " : "Complete: ") + task.title);
    toggle.setAttribute("aria-pressed", String(task.completed));
    toggle.textContent = task.completed ? "✓" : "";

    const title = document.createElement("span");
    title.className = "task-title";
    title.dataset.testid = "task-title";
    title.textContent = task.title;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "task-delete";
    remove.dataset.testid = "delete-task";
    remove.setAttribute("aria-label", "Delete: " + task.title);
    remove.textContent = "×";

    item.append(toggle, title, remove);
    list.append(item);
  });

  const remaining = tasks.filter((task) => !task.completed).length;
  count.textContent = remaining + (remaining === 1 ? " task left" : " tasks left");
  emptyState.hidden = visibleTasks.length > 0;
}

async function refreshTasks(): Promise<void> {
  const response = await apiRequest<TaskResponse>("/tasks?filter=all");
  tasks = response.tasks;
  renderTasks();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = input.value.trim();
  if (!title) {
    input.setAttribute("aria-invalid", "true");
    message.textContent = "Enter a task before adding it.";
    input.focus();
    return;
  }

  try {
    await apiRequest<SingleTaskResponse>("/tasks", {
      method: "POST",
      body: JSON.stringify({ title })
    });
    input.value = "";
    input.removeAttribute("aria-invalid");
    message.textContent = "";
    setActiveFilter("all");
    await refreshTasks();
    input.focus();
  } catch (error) {
    showError(error);
  }
});

input.addEventListener("input", () => {
  input.removeAttribute("aria-invalid");
  message.textContent = "";
});

list.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const button = target.closest<HTMLButtonElement>("button");
  const item = button?.closest<HTMLLIElement>("[data-task-id]");
  const taskId = item?.dataset.taskId;
  if (!button || !taskId) return;

  try {
    if (button.matches('[data-testid="toggle-task"]')) {
      const task = tasks.find((entry) => entry.id === taskId);
      if (!task) return;
      await apiRequest<SingleTaskResponse>(`/tasks/${encodeURIComponent(taskId)}`, {
        method: "PATCH",
        body: JSON.stringify({ completed: !task.completed })
      });
    } else if (button.matches('[data-testid="delete-task"]')) {
      await apiRequest<{ deleted: boolean }>(`/tasks/${encodeURIComponent(taskId)}`, {
        method: "DELETE"
      });
    } else {
      return;
    }
    await refreshTasks();
  } catch (error) {
    showError(error);
  }
});

filterButtons.forEach((button) => {
  button.addEventListener("click", async () => {
    const filter = button.dataset.filter;
    if (filter !== "all" && filter !== "active" && filter !== "completed") return;
    setActiveFilter(filter);
    message.textContent = "";
    try {
      await refreshTasks();
    } catch (error) {
      showError(error);
    }
  });
});

clearButton.addEventListener("click", async () => {
  try {
    await apiRequest<{ deleted: number }>("/tasks?completed=true", { method: "DELETE" });
    await refreshTasks();
  } catch (error) {
    showError(error);
  }
});

void refreshTasks().catch(showError);

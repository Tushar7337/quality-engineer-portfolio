(function () {
  const storageKey = "quality-lab-tasks";
  const form = document.querySelector('[data-testid="task-form"]');
  const input = document.querySelector('[data-testid="task-input"]');
  const list = document.querySelector('[data-testid="task-list"]');
  const emptyState = document.querySelector('[data-testid="empty-state"]');
  const count = document.querySelector('[data-testid="task-count"]');
  const message = document.querySelector('[data-testid="form-message"]');
  const clearButton = document.querySelector('[data-testid="clear-completed"]');
  const filterButtons = Array.from(document.querySelectorAll("[data-filter]"));

  let tasks = loadTasks();
  let activeFilter = "all";

  function loadTasks() {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (task) {
        return task &&
          typeof task.id === "string" &&
          typeof task.title === "string" &&
          typeof task.completed === "boolean";
      });
    } catch (error) {
      console.error("Could not load saved tasks.", error);
      return [];
    }
  }

  function saveTasks() {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(tasks));
    } catch (error) {
      console.error("Could not save tasks.", error);
      message.textContent = "Your changes could not be saved on this device.";
    }
  }

  function renderTasks() {
    const visibleTasks = tasks.filter(function (task) {
      if (activeFilter === "active") return !task.completed;
      if (activeFilter === "completed") return task.completed;
      return true;
    });

    list.replaceChildren();
    visibleTasks.forEach(function (task) {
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

    const remaining = tasks.filter(function (task) { return !task.completed; }).length;
    count.textContent = remaining + (remaining === 1 ? " task left" : " tasks left");
    emptyState.hidden = visibleTasks.length > 0;
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    const title = input.value.trim();
    if (!title) {
      input.setAttribute("aria-invalid", "true");
      message.textContent = "Enter a task before adding it.";
      input.focus();
      return;
    }

    tasks.unshift({
      id: window.crypto && typeof window.crypto.randomUUID === "function"
        ? window.crypto.randomUUID()
        : String(Date.now()) + "-" + Math.random().toString(16).slice(2),
      title: title,
      completed: false
    });
    activeFilter = "all";
    filterButtons.forEach(function (button) {
      const isActive = button.dataset.filter === activeFilter;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });
    input.value = "";
    input.removeAttribute("aria-invalid");
    message.textContent = "";
    saveTasks();
    renderTasks();
    input.focus();
  });

  input.addEventListener("input", function () {
    input.removeAttribute("aria-invalid");
    message.textContent = "";
  });

  list.addEventListener("click", function (event) {
    const button = event.target.closest("button");
    if (!button) return;
    const item = button.closest("[data-task-id]");
    if (!item) return;
    const task = tasks.find(function (entry) { return entry.id === item.dataset.taskId; });
    if (!task) return;

    if (button.matches('[data-testid="toggle-task"]')) {
      task.completed = !task.completed;
    } else if (button.matches('[data-testid="delete-task"]')) {
      tasks = tasks.filter(function (entry) { return entry.id !== task.id; });
    } else {
      return;
    }

    saveTasks();
    renderTasks();
  });

  filterButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      activeFilter = button.dataset.filter;
      filterButtons.forEach(function (filterButton) {
        const isActive = filterButton === button;
        filterButton.classList.toggle("is-active", isActive);
        filterButton.setAttribute("aria-pressed", String(isActive));
      });
      renderTasks();
    });
  });

  clearButton.addEventListener("click", function () {
    tasks = tasks.filter(function (task) { return !task.completed; });
    saveTasks();
    renderTasks();
  });

  renderTasks();
}());

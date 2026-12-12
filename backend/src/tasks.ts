import { randomUUID } from "node:crypto";
import type { SQLOutputValue } from "node:sqlite";
import { database } from "./database.js";

export type TaskFilter = "all" | "active" | "completed";
export type TaskPriority = "low" | "normal" | "high";
export type PriorityFilter = TaskPriority | "all";

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  priority: TaskPriority;
}

type TaskRow = Record<string, SQLOutputValue>;

function mapTask(row: TaskRow): Task {
  const { id, title, completed, priority } = row;
  if (
    typeof id !== "string" ||
    typeof title !== "string" ||
    typeof completed !== "number" ||
    (priority !== "low" && priority !== "normal" && priority !== "high")
  ) {
    throw new Error("The tasks database contains an invalid task row.");
  }

  return { id, title, completed: completed === 1, priority };
}

function findTask(userId: string, id: string): Task | undefined {
  const row = database.prepare(`
    SELECT id, title, completed, priority
    FROM tasks WHERE user_id = ? AND id = ?
  `).get(userId, id);
  return row ? mapTask(row) : undefined;
}

export const taskStore = {
  list(
    userId: string,
    filter: TaskFilter,
    query: string,
    priority: PriorityFilter
  ): Task[] {
    const conditions = ["user_id = ?"];
    const parameters: (string | number)[] = [userId];

    if (filter !== "all") {
      conditions.push("completed = ?");
      parameters.push(filter === "completed" ? 1 : 0);
    }
    if (query) {
      conditions.push("lower(title) LIKE lower(?)");
      parameters.push(`%${query}%`);
    }
    if (priority !== "all") {
      conditions.push("priority = ?");
      parameters.push(priority);
    }

    const rows = database.prepare(`
      SELECT id, title, completed, priority
      FROM tasks
      WHERE ${conditions.join(" AND ")}
      ORDER BY created_at DESC, rowid DESC
    `).all(...parameters);

    return rows.map(mapTask);
  },

  create(userId: string, title: string, priority: TaskPriority): Task {
    const id = randomUUID();
    database.prepare(`
      INSERT INTO tasks (id, title, priority, user_id) VALUES (?, ?, ?, ?)
    `).run(id, title, priority, userId);
    const task = findTask(userId, id);
    if (!task) throw new Error("The created task could not be loaded.");
    return task;
  },

  setCompleted(userId: string, id: string, completed: boolean): Task | undefined {
    database.prepare(`
      UPDATE tasks SET completed = ? WHERE user_id = ? AND id = ?
    `).run(completed ? 1 : 0, userId, id);
    return findTask(userId, id);
  },

  delete(userId: string, id: string): boolean {
    const result = database.prepare(`
      DELETE FROM tasks WHERE user_id = ? AND id = ?
    `).run(userId, id);
    return Number(result.changes) > 0;
  },

  clearCompleted(userId: string): number {
    const result = database.prepare(`
      DELETE FROM tasks WHERE user_id = ? AND completed = 1
    `).run(userId);
    return Number(result.changes);
  }
};

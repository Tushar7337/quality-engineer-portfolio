import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync, type SQLOutputValue } from "node:sqlite";

export type TaskFilter = "all" | "active" | "completed";

export interface Task {
  id: string;
  title: string;
  completed: boolean;
}

type TaskRow = Record<string, SQLOutputValue>;

const databasePath = process.env.DATABASE_PATH
  ? resolve(process.env.DATABASE_PATH)
  : fileURLToPath(new URL("../data/quality-lab.sqlite", import.meta.url));

mkdirSync(dirname(databasePath), { recursive: true });

const database = new DatabaseSync(databasePath);
database.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 100),
    completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

function mapTask(row: TaskRow): Task {
  const { id, title, completed } = row;
  if (typeof id !== "string" || typeof title !== "string" || typeof completed !== "number") {
    throw new Error("The tasks database contains an invalid task row.");
  }

  return { id, title, completed: completed === 1 };
}

function findTask(id: string): Task | undefined {
  const row = database.prepare(
    "SELECT id, title, completed FROM tasks WHERE id = ?"
  ).get(id);
  return row ? mapTask(row) : undefined;
}

export const taskStore = {
  list(filter: TaskFilter): Task[] {
    const statement = filter === "all"
      ? database.prepare("SELECT id, title, completed FROM tasks ORDER BY created_at DESC, rowid DESC")
      : database.prepare(
        "SELECT id, title, completed FROM tasks WHERE completed = ? ORDER BY created_at DESC, rowid DESC"
      );
    const rows = filter === "all"
      ? statement.all()
      : statement.all(filter === "completed" ? 1 : 0);

    return rows.map(mapTask);
  },

  create(title: string): Task {
    const id = randomUUID();
    database.prepare("INSERT INTO tasks (id, title) VALUES (?, ?)").run(id, title);
    const task = findTask(id);
    if (!task) throw new Error("The created task could not be loaded.");
    return task;
  },

  setCompleted(id: string, completed: boolean): Task | undefined {
    database.prepare("UPDATE tasks SET completed = ? WHERE id = ?").run(completed ? 1 : 0, id);
    return findTask(id);
  },

  delete(id: string): boolean {
    const result = database.prepare("DELETE FROM tasks WHERE id = ?").run(id);
    return Number(result.changes) > 0;
  },

  clearCompleted(): number {
    const result = database.prepare("DELETE FROM tasks WHERE completed = 1").run();
    return Number(result.changes);
  }
};

export function closeTaskDatabase(): void {
  database.close();
}

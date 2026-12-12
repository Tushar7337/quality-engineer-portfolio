import { randomUUID } from "node:crypto";
import { query, type DatabaseRow } from "./database.js";

export type TaskFilter = "all" | "active" | "completed";
export type TaskPriority = "low" | "normal" | "high";
export type PriorityFilter = TaskPriority | "all";

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  priority: TaskPriority;
}

interface TaskRow extends DatabaseRow {
  id: string;
  title: string;
  completed: boolean | number;
  priority: TaskPriority;
}

function mapTask(row: TaskRow): Task {
  const { id, title, completed, priority } = row;
  if (
    typeof id !== "string" ||
    typeof title !== "string" ||
    (typeof completed !== "boolean" && typeof completed !== "number") ||
    (priority !== "low" && priority !== "normal" && priority !== "high")
  ) {
    throw new Error("The tasks database contains an invalid task row.");
  }

  return { id, title, completed: completed === true || completed === 1, priority };
}

async function findTask(userId: string, id: string): Promise<Task | undefined> {
  const result = await query(`
    SELECT id, title, completed, priority
    FROM tasks WHERE user_id = $1 AND id = $2
  `, [userId, id]);
  return result.rows[0] ? mapTask(result.rows[0] as TaskRow) : undefined;
}

export const taskStore = {
  async list(
    userId: string,
    filter: TaskFilter,
    search: string,
    priority: PriorityFilter
  ): Promise<Task[]> {
    const conditions = ["user_id = $1"];
    const parameters: (string | number | boolean)[] = [userId];
    const addParameter = (value: string | number | boolean): string => {
      parameters.push(value);
      return `$${parameters.length}`;
    };

    if (filter !== "all") {
      conditions.push(`completed = ${addParameter(filter === "completed")}`);
    }
    if (search) {
      conditions.push(`lower(title) LIKE lower(${addParameter(`%${search}%`)})`);
    }
    if (priority !== "all") {
      conditions.push(`priority = ${addParameter(priority)}`);
    }

    const result = await query(`
      SELECT id, title, completed, priority
      FROM tasks
      WHERE ${conditions.join(" AND ")}
      ORDER BY created_at DESC, id DESC
    `, parameters);

    return result.rows.map((row) => mapTask(row as TaskRow));
  },

  async create(userId: string, title: string, priority: TaskPriority): Promise<Task> {
    const id = randomUUID();
    await query(`
      INSERT INTO tasks (id, title, priority, user_id) VALUES ($1, $2, $3, $4)
    `, [id, title, priority, userId]);
    const task = await findTask(userId, id);
    if (!task) throw new Error("The created task could not be loaded.");
    return task;
  },

  async setCompleted(userId: string, id: string, completed: boolean): Promise<Task | undefined> {
    await query(`
      UPDATE tasks SET completed = $1 WHERE user_id = $2 AND id = $3
    `, [completed, userId, id]);
    return findTask(userId, id);
  },

  async delete(userId: string, id: string): Promise<boolean> {
    const result = await query(`
      DELETE FROM tasks WHERE user_id = $1 AND id = $2
    `, [userId, id]);
    return result.rowCount > 0;
  },

  async clearCompleted(userId: string): Promise<number> {
    const result = await query(`
      DELETE FROM tasks WHERE user_id = $1 AND completed = TRUE
    `, [userId]);
    return result.rowCount;
  }
};

import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { Pool } from "pg";

export type DatabaseValue = string | number | boolean | null;
export type DatabaseRow = Record<string, unknown>;

interface DatabaseResult {
  rows: DatabaseRow[];
  rowCount: number;
}

const connectionString = process.env.DATABASE_URL;
const pool = connectionString ? new Pool({ connectionString }) : undefined;
const sqlitePath = process.env.DATABASE_PATH
  ? resolve(process.env.DATABASE_PATH)
  : fileURLToPath(new URL("../data/quality-lab.sqlite", import.meta.url));

if (!pool) mkdirSync(dirname(sqlitePath), { recursive: true });

const sqlite = pool ? undefined : new DatabaseSync(sqlitePath);

const schema = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at BIGINT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 100),
    completed BOOLEAN NOT NULL DEFAULT FALSE CHECK (completed IN (FALSE, TRUE)),
    priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`;

export async function initializeDatabase(): Promise<void> {
  if (pool) {
    await pool.query(schema);
    await pool.query(`
      ALTER TABLE tasks
        ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'normal'
          CHECK (priority IN ('low', 'normal', 'high'));
      ALTER TABLE tasks
        ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
      CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS tasks_by_user ON tasks(user_id, created_at);
    `);
    return;
  }

  if (!sqlite) throw new Error("No database connection is available.");
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec(schema);

  const taskColumns = sqlite.prepare("PRAGMA table_info(tasks)").all();
  if (!taskColumns.some((column) => column.name === "priority")) {
    sqlite.exec(`
      ALTER TABLE tasks
      ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal'
        CHECK (priority IN ('low', 'normal', 'high'))
    `);
  }
  if (!taskColumns.some((column) => column.name === "user_id")) {
    sqlite.exec("ALTER TABLE tasks ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE");
  }
  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS tasks_by_user ON tasks(user_id, created_at);
  `);
}

export async function query(
  sql: string,
  values: DatabaseValue[] = []
): Promise<DatabaseResult> {
  if (pool) {
    const result = await pool.query(sql, values);
    return { rows: result.rows as DatabaseRow[], rowCount: result.rowCount ?? 0 };
  }

  if (!sqlite) throw new Error("No database connection is available.");
  const sqliteSql = sql.replace(/\$(\d+)/g, "?$1");
  const sqliteValues = values.map((value) => typeof value === "boolean" ? Number(value) : value) as SQLInputValue[];
  const statement = sqlite.prepare(sqliteSql);

  if (/^\s*SELECT\b/i.test(sql) || /\bRETURNING\b/i.test(sql)) {
    const rows = statement.all(...sqliteValues) as DatabaseRow[];
    return { rows, rowCount: rows.length };
  }

  const result = statement.run(...sqliteValues);
  return { rows: [], rowCount: Number(result.changes) };
}

export async function closeDatabase(): Promise<void> {
  if (pool) {
    await pool.end();
    return;
  }
  sqlite?.close();
}

import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual
} from "node:crypto";
import { promisify } from "node:util";
import { database } from "./database.js";

const scrypt = promisify(scryptCallback);
const passwordKeyLength = 64;
const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

export interface AuthUser {
  id: string;
  displayName: string;
  email: string;
}

interface UserRow {
  id: string;
  display_name: string;
  email: string;
  password_salt: string;
  password_hash: string;
}

function publicUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    displayName: row.display_name,
    email: row.email
  };
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function derivePassword(password: string, salt: Buffer): Promise<Buffer> {
  const key = await scrypt(password, salt, passwordKeyLength);
  if (!Buffer.isBuffer(key)) throw new Error("Password hashing returned an invalid result.");
  return key;
}

function userByEmail(email: string): UserRow | undefined {
  return database.prepare(`
    SELECT id, display_name, email, password_salt, password_hash
    FROM users WHERE email = ?
  `).get(email) as UserRow | undefined;
}

export const authStore = {
  async register(displayName: string, email: string, password: string): Promise<AuthUser | undefined> {
    const salt = randomBytes(16);
    const passwordHash = await derivePassword(password, salt);
    const row = {
      id: randomUUID(),
      display_name: displayName,
      email,
      password_salt: salt.toString("hex"),
      password_hash: passwordHash.toString("hex")
    };
    const result = database.prepare(`
      INSERT INTO users (id, display_name, email, password_salt, password_hash)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(email) DO NOTHING
    `).run(row.id, row.display_name, row.email, row.password_salt, row.password_hash);

    return Number(result.changes) === 1 ? publicUser(row) : undefined;
  },

  async authenticate(email: string, password: string): Promise<AuthUser | undefined> {
    const row = userByEmail(email);
    const salt = row ? Buffer.from(row.password_salt, "hex") : Buffer.alloc(16);
    const candidate = await derivePassword(password, salt);
    const expected = row ? Buffer.from(row.password_hash, "hex") : Buffer.alloc(passwordKeyLength);
    const valid = expected.length === candidate.length && timingSafeEqual(candidate, expected);

    return row && valid ? publicUser(row) : undefined;
  },

  createSession(userId: string): string {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = Date.now() + sessionLifetimeMs;
    database.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());
    database.prepare(`
      INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)
    `).run(hashToken(token), userId, expiresAt);
    return token;
  },

  userForToken(token: string): AuthUser | undefined {
    const row = database.prepare(`
      SELECT users.id, users.display_name, users.email
      FROM sessions
      JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ? AND sessions.expires_at > ?
    `).get(hashToken(token), Date.now());
    if (!row) return undefined;

    const result = row as Pick<UserRow, "id" | "display_name" | "email">;
    return {
      id: result.id,
      displayName: result.display_name,
      email: result.email
    };
  },

  revokeSession(token: string): void {
    database.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
  }
};

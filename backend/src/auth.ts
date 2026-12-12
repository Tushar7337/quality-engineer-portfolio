import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual
} from "node:crypto";
import { promisify } from "node:util";
import { query, type DatabaseRow } from "./database.js";

const scrypt = promisify(scryptCallback);
const passwordKeyLength = 64;
const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

export interface AuthUser {
  id: string;
  displayName: string;
  email: string;
}

interface UserRow extends DatabaseRow {
  id: string;
  display_name: string;
  email: string;
  password_salt: string;
  password_hash: string;
}

function publicUser(row: Pick<UserRow, "id" | "display_name" | "email">): AuthUser {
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

async function userByEmail(email: string): Promise<UserRow | undefined> {
  const result = await query(`
    SELECT id, display_name, email, password_salt, password_hash
    FROM users WHERE email = $1
  `, [email]);
  return result.rows[0] as UserRow | undefined;
}

export const authStore = {
  async register(displayName: string, email: string, password: string): Promise<AuthUser | undefined> {
    const salt = randomBytes(16);
    const passwordHash = await derivePassword(password, salt);
    const id = randomUUID();
    const result = await query(`
      INSERT INTO users (id, display_name, email, password_salt, password_hash)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT(email) DO NOTHING
    `, [id, displayName, email, salt.toString("hex"), passwordHash.toString("hex")]);

    return result.rowCount === 1
      ? { id, displayName, email }
      : undefined;
  },

  async authenticate(email: string, password: string): Promise<AuthUser | undefined> {
    const row = await userByEmail(email);
    const salt = row ? Buffer.from(row.password_salt, "hex") : Buffer.alloc(16);
    const candidate = await derivePassword(password, salt);
    const expected = row ? Buffer.from(row.password_hash, "hex") : Buffer.alloc(passwordKeyLength);
    const valid = expected.length === candidate.length && timingSafeEqual(candidate, expected);

    return row && valid ? publicUser(row) : undefined;
  },

  async createSession(userId: string): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = Date.now() + sessionLifetimeMs;
    await query("DELETE FROM sessions WHERE expires_at <= $1", [Date.now()]);
    await query(`
      INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)
    `, [hashToken(token), userId, expiresAt]);
    return token;
  },

  async userForToken(token: string): Promise<AuthUser | undefined> {
    const result = await query(`
      SELECT users.id, users.display_name, users.email
      FROM sessions
      JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = $1 AND sessions.expires_at > $2
    `, [hashToken(token), Date.now()]);
    const row = result.rows[0] as Pick<UserRow, "id" | "display_name" | "email"> | undefined;
    return row ? publicUser(row) : undefined;
  },

  async revokeSession(token: string): Promise<void> {
    await query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
  }
};

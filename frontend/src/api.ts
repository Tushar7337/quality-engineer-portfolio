export interface User {
  id: string;
  displayName: string;
  email: string;
}

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  priority: "low" | "normal" | "high";
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface TaskResponse {
  tasks: Task[];
}

interface ApiErrorBody {
  error?: unknown;
}

const tokenStorageKey = "quality-lab-session";
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "/api";

export class ApiRequestError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export function getSessionToken(): string | null {
  return window.sessionStorage.getItem(tokenStorageKey);
}

export function storeSessionToken(token: string): void {
  window.sessionStorage.setItem(tokenStorageKey, token);
}

export function clearSessionToken(): void {
  window.sessionStorage.removeItem(tokenStorageKey);
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = getSessionToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers });
  const payload = await response.json() as T & ApiErrorBody;

  if (!response.ok) {
    const message = typeof payload.error === "string"
      ? payload.error
      : `The request failed with status ${response.status}.`;
    throw new ApiRequestError(message, response.status);
  }

  return payload;
}

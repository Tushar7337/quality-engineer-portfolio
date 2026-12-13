import { randomUUID } from "node:crypto";
import { expect, type APIRequestContext } from "@playwright/test";

export interface AuthUser {
  id: string;
  displayName: string;
  email: string;
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
}

export const testPassword = "DemoPass123!";

export async function signUp(
  request: APIRequestContext,
  email = `${randomUUID()}@example.test`
): Promise<AuthResponse> {
  const response = await request.post("/api/auth/signup", {
    data: { displayName: "Quality Tester", email, password: testPassword }
  });
  expect(response.status()).toBe(201);
  return await response.json() as AuthResponse;
}

export function authHeaders(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

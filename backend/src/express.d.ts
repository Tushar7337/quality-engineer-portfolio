import type { AuthUser } from "./auth.js";

declare global {
  namespace Express {
    interface Locals {
      user?: AuthUser;
    }
  }
}

export {};

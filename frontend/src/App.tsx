import { useCallback, useEffect, useState } from "react";
import {
  apiRequest,
  ApiRequestError,
  clearSessionToken,
  getSessionToken,
  storeSessionToken,
  type AuthResponse,
  type User
} from "./api.js";
import { AuthForm } from "./components/AuthForm.js";
import { TaskBoard } from "./components/TaskBoard.js";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [authMessage, setAuthMessage] = useState("");

  const signOutLocally = useCallback(() => {
    clearSessionToken();
    setUser(null);
    setAuthMessage("Your session expired. Please sign in again.");
  }, []);

  useEffect(() => {
    if (!getSessionToken()) {
      setCheckingSession(false);
      return;
    }

    let active = true;
    apiRequest<{ user: User }>("/auth/me")
      .then((response) => {
        if (active) setUser(response.user);
      })
      .catch((error: unknown) => {
        if (active) {
          if (error instanceof ApiRequestError && error.status === 401) {
            clearSessionToken();
            setAuthMessage("Your session expired. Please sign in again.");
          } else {
            setAuthMessage(error instanceof Error ? error.message : "Could not verify your session.");
          }
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function handleAuthenticated(response: AuthResponse): void {
    storeSessionToken(response.token);
    setUser(response.user);
    setAuthMessage("");
  }

  async function handleSignOut(): Promise<void> {
    await apiRequest<{ signedOut: boolean }>("/auth/signout", { method: "POST" });
    clearSessionToken();
    setUser(null);
    setAuthMessage("");
  }

  return (
    <div className="react-demo">
      {checkingSession ? (
        <p className="loading-state" role="status">Checking your session…</p>
      ) : user ? (
        <TaskBoard
          user={user}
          onSignOut={handleSignOut}
          onUnauthorized={signOutLocally}
        />
      ) : (
        <AuthForm
          initialMessage={authMessage}
          onAuthenticated={handleAuthenticated}
        />
      )}
    </div>
  );
}

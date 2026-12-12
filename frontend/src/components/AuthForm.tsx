import { useState, type FormEvent } from "react";
import { apiRequest, type AuthResponse } from "../api.js";

type AuthMode = "signin" | "signup";

interface AuthFormProps {
  initialMessage?: string;
  onAuthenticated: (response: AuthResponse) => void;
}

export function AuthForm({ initialMessage = "", onAuthenticated }: AuthFormProps) {
  const [mode, setMode] = useState<AuthMode>("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(initialMessage);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError("");

    if (mode === "signup" && password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const path = mode === "signup" ? "/auth/signup" : "/auth/signin";
      const body = mode === "signup"
        ? { displayName, email, password }
        : { email, password };
      const response = await apiRequest<AuthResponse>(path, {
        method: "POST",
        body: JSON.stringify(body)
      });
      onAuthenticated(response);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  function changeMode(nextMode: AuthMode): void {
    setMode(nextMode);
    setError("");
    setPassword("");
    setConfirmation("");
  }

  return (
    <section className="auth-card" aria-labelledby="auth-heading" data-testid="auth-panel">
      <p className="eyebrow">ACCOUNT ACCESS</p>
      <h3 id="auth-heading" data-testid="auth-heading">
        {mode === "signup" ? "Create your account" : "Welcome back"}
      </h3>
      <p className="auth-description">
        {mode === "signup"
          ? "Create a demo account to try the authenticated API."
          : "Sign in to manage your own task board."}
      </p>

      <form className="auth-form" onSubmit={handleSubmit} data-testid="auth-form">
        {mode === "signup" && (
          <label className="component-field" htmlFor="signup-name">
            <span>Full name</span>
            <input
              id="signup-name"
              name="displayName"
              autoComplete="name"
              maxLength={80}
              value={displayName}
              onChange={(event) => setDisplayName(event.currentTarget.value)}
              required
              data-testid="signup-name"
            />
          </label>
        )}

        <label className="component-field" htmlFor="auth-email">
          <span>Email address</span>
          <input
            id="auth-email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.currentTarget.value)}
            required
            data-testid="auth-email"
          />
        </label>

        <label className="component-field" htmlFor="auth-password">
          <span>Password</span>
          <span className="password-input">
            <input
              id="auth-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={mode === "signup" ? 8 : 1}
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
              required
              data-testid="auth-password"
            />
            <button
              className="password-toggle"
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((visible) => !visible)}
              data-testid="toggle-password"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </span>
        </label>

        {mode === "signup" && (
          <label className="component-field" htmlFor="signup-confirm-password">
            <span>Confirm password</span>
            <input
              id="signup-confirm-password"
              name="confirmation"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              value={confirmation}
              onChange={(event) => setConfirmation(event.currentTarget.value)}
              required
              data-testid="signup-confirm-password"
            />
          </label>
        )}

        {error && <p className="form-error" role="alert" data-testid="auth-error">{error}</p>}

        <button className="button button-dark auth-submit" type="submit" disabled={busy} data-testid="auth-submit">
          {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
        </button>
      </form>

      <p className="auth-switch">
        {mode === "signup" ? "Already registered?" : "New to Quality Lab?"}
        {" "}
        <button
          type="button"
          className="inline-button"
          onClick={() => changeMode(mode === "signup" ? "signin" : "signup")}
          data-testid="switch-auth-mode"
        >
          {mode === "signup" ? "Sign in" : "Sign up"}
        </button>
      </p>
      <p className="auth-note">Use a demo-only password; this sample does not send verification email.</p>
    </section>
  );
}

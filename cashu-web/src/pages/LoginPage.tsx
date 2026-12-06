import { useState, type FormEvent, type ReactNode } from "react";
import { Navigate, useNavigate } from "react-router-dom";

import { useAuth } from "../auth";

const LOGO_SRC = "/primary-brand2.svg";

/* Icons: same 20px, 1.75 stroke, currentColor style as the sidebar */

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const expensesIcon = (
  <Icon>
    <path d="M5 3.5h14v17l-2.33-1.5L14.33 20.5 12 19l-2.33 1.5L7.33 19 5 20.5z" />
    <path d="M8.5 8.5h7M8.5 12h7" />
  </Icon>
);

const splitIcon = (
  <Icon>
    <path d="M12 3v6" />
    <path d="M12 9c0 3-6 3-6 7v1.5" />
    <path d="M12 9c0 3 6 3 6 7v1.5" />
    <path d="M3.5 15l2.5 2.5L8.5 15" />
    <path d="M15.5 15l2.5 2.5 2.5-2.5" />
  </Icon>
);

const categoriesIcon = (
  <Icon>
    <path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7a1 1 0 0 1 .7.3l7.6 7.6a1 1 0 0 1 0 1.4l-7.7 7.7a1 1 0 0 1-1.4 0l-7.6-7.6a1 1 0 0 1-.3-.7z" />
    <circle cx="8" cy="8" r="1.25" />
  </Icon>
);

const eyeIcon = (
  <Icon>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
);

const eyeOffIcon = (
  <Icon>
    <path d="M3 3l18 18" />
    <path d="M10.6 5.6A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16.6 16.6 0 0 1-3.2 4" />
    <path d="M6.6 6.9A16 16 0 0 0 2.5 12S6 18.5 12 18.5c1.4 0 2.7-.3 3.8-.8" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </Icon>
);

const FEATURES = [
  { icon: expensesIcon, text: "Log expenses in seconds" },
  { icon: splitIcon, text: "Split bills, with receipt scanning" },
  { icon: categoriesIcon, text: "See where it goes by category" },
];

export default function LoginPage() {
  const { isLoggedIn, login, register } = useAuth();

  const navigate = useNavigate();

  const [mode, setMode] = useState<"login" | "register">("login");

  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);

  const [logoFailed, setLogoFailed] = useState(false);

  if (isLoggedIn) {
    return <Navigate to="/" replace />;
  }

  function switchMode(next: "login" | "register") {
    setMode(next);

    setError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    setError(null);

    setSubmitting(true);

    try {
      if (mode === "login") {
        await login({ email, password });
      } else {
        await register({ email, password });
      }

      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <aside className="auth-aside" aria-hidden="true">
        <img
          className="auth-aside-mark"
          src="/logo.svg"
          alt=""
        />

        <div className="auth-aside-body">
          <p className="auth-headline">Know where your money goes.</p>

          <p className="auth-lede">
            Track everyday spending, split bills with friends and see your month at a glance.
          </p>

          <ul className="auth-features">
            {FEATURES.map((feature) => (
              <li key={feature.text}>
                <span className="auth-feature-icon">{feature.icon}</span>

                {feature.text}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="auth-main">
        <section className="card auth-card">
          {logoFailed ? (
            <span className="auth-logo-text">Cashu</span>
          ) : (
            <img
              className="auth-logo"
              src={LOGO_SRC}
              alt="Cashu"
              onError={() => setLogoFailed(true)}
            />
          )}

          <h1>{mode === "login" ? "Welcome back!" : "Create your account"}</h1>

          <p className="auth-sub">
            {mode === "login"
              ? "Log in to pick up where you left off."
              : "It only takes a moment to get started."}
          </p>

          <div className="auth-tabs" role="group" aria-label="Log in or register">
            <button
              type="button"
              aria-pressed={mode === "login"}
              onClick={() => switchMode("login")}
            >
              Log in
            </button>

            <button
              type="button"
              aria-pressed={mode === "register"}
              onClick={() => switchMode("register")}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="form">
            <div className="field">
              <label htmlFor="auth-email">Email</label>

              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="auth-password">Password</label>

              <div className="password-field">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  minLength={mode === "register" ? 8 : undefined}
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? eyeOffIcon : eyeIcon}
                </button>
              </div>

              {mode === "register" && <p className="hint">Use at least 8 characters.</p>}
            </div>

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="auth-submit" disabled={submitting}>
              {submitting ? "Please wait..." : mode === "login" ? "Log in" : "Create account"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
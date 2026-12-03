import { FormEvent, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, HttpError } from "../api";

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = useMemo(() => params.get("token") || "", [params]);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function validate() {
    const next: Record<string, string> = {};
    if (!token) next.token = "Reset token is missing.";
    if (password.length < 12) next.password = "Password must be at least 12 characters";
    else if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
      next.password = "Password must include upper, lower, and numeric characters";
    }
    if (confirm !== password) next.confirm = "Passwords do not match";
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!validate()) return;
    setLoading(true);
    try {
      await api.resetPassword({ token, password });
      setSuccess(true);
    } catch (err) {
      if (err instanceof HttpError) setError(err.data.message || "Reset failed");
      else setError("Unable to reset password.");
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="auth-layout">
        <section className="auth-hero card">
          <img src="/logo.webp" alt="12 Herbs logo" className="hero-logo" />
          <p className="eyebrow">12 Herbs</p>
          <h1>Password updated</h1>
          <p className="hero-copy">Your account is secured with your new password.</p>
        </section>
        <section className="card auth-card">
          <div className="auth-card-head">
            <p className="eyebrow">Success</p>
            <h2>Password reset</h2>
          </div>
          <div className="alert success">Your password has been reset. Please sign in with your new password.</div>
          <Link to="/login" className="btn btn-block">Go to sign in</Link>
        </section>
      </div>
    );
  }

  return (
    <div className="auth-layout">
      <section className="auth-hero card">
        <img src="/logo.webp" alt="12 Herbs logo" className="hero-logo" />
        <p className="eyebrow">12 Herbs</p>
        <h1>Set a new password</h1>
        <p className="hero-copy">Choose a strong password to protect your Walang Takas ni Clyvs account.</p>
      </section>
      <section className="card auth-card">
        <div className="auth-card-head">
          <p className="eyebrow">Account Security</p>
          <h2>Reset password</h2>
          <p className="muted">Use at least 12 characters with upper, lower, and a number.</p>
        </div>
        {error && <div className="alert error">{error}</div>}
        {fieldErrors.token && <div className="alert error">{fieldErrors.token}</div>}
        <form className="form" onSubmit={onSubmit} noValidate>
          <div className="field">
            <label htmlFor="password">New password</label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
            />
            {fieldErrors.password && <div className="field-error">{fieldErrors.password}</div>}
          </div>
          <div className="field">
            <label htmlFor="confirm">Confirm new password</label>
            <input
              id="confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter new password"
            />
            {fieldErrors.confirm && <div className="field-error">{fieldErrors.confirm}</div>}
          </div>
          <button className="btn btn-block" type="submit" disabled={loading || !token}>
            {loading ? <><span className="spinner" aria-hidden="true" /> Resetting...</> : "Reset password"}
          </button>
        </form>
        <p className="small" style={{ marginTop: 20, textAlign: "center" }}>
          <Link to="/login">Back to sign in</Link>
        </p>
      </section>
    </div>
  );
}

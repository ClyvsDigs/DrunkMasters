import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { api, HttpError } from "../api";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setFieldError(null);
    if (!email.trim()) return setFieldError("Email is required");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setFieldError("Enter a valid email address");
    setLoading(true);
    try {
      const res = await api.forgotPassword({ email: email.trim().toLowerCase() });
      setSuccess(res.message);
    } catch (err) {
      if (err instanceof HttpError) setError(err.data.message || "Request failed");
      else setError("Unable to request password reset.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-layout">
      <section className="auth-hero card">
        <img src="/logo.webp" alt="12 Herbs logo" className="hero-logo" />
        <p className="eyebrow">12 Herbs</p>
        <h1>Account recovery</h1>
        <p className="hero-copy">
          Forgot your password? We'll send a secure reset link to your email address if an account exists.
        </p>
      </section>
      <section className="card auth-card">
        <div className="auth-card-head">
          <p className="eyebrow">Password Reset</p>
          <h2>Forgot password</h2>
          <p className="muted">Enter your email to receive a reset link.</p>
        </div>
        {error && <div className="alert error">{error}</div>}
        {success && <div className="alert success">{success}</div>}
        <form className="form" onSubmit={onSubmit} noValidate>
          <div className="field">
            <label htmlFor="email">Email address</label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            {fieldError && <div className="field-error">{fieldError}</div>}
          </div>
          <button className="btn btn-block" type="submit" disabled={loading}>
            {loading ? <><span className="spinner" aria-hidden="true" /> Sending...</> : "Send reset link"}
          </button>
        </form>
        <p className="small" style={{ marginTop: 20, textAlign: "center" }}>
          <Link to="/login">Back to sign in</Link>
        </p>
      </section>
    </div>
  );
}

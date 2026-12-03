import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, HttpError } from "../api";
import { useAuth } from "../auth/AuthContext";

export function VerifyEmailChangePage() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const { refresh } = useAuth();
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("Verifying your new email...");

  useEffect(() => {
    let mounted = true;
    async function run() {
      if (!token) {
        setStatus("error");
        setMessage("Verification token is missing.");
        return;
      }
      try {
        await api.verifyEmailChange({ token });
        if (!mounted) return;
        await refresh();
        setStatus("ok");
        setMessage("Your email address has been updated.");
      } catch (err) {
        if (!mounted) return;
        setStatus("error");
        setMessage(err instanceof HttpError ? err.data.message || "Verification failed" : "Verification failed");
      }
    }
    void run();
    return () => { mounted = false; };
  }, [token, refresh]);

  return (
    <div className="auth-layout">
      <section className="auth-hero card">
        <img src="/logo.webp" alt="12 Herbs logo" className="hero-logo" />
        <p className="eyebrow">12 Herbs</p>
        <h1>Email verification</h1>
        <p className="hero-copy">Confirming your new email address for Walang Takas ni Clyvs.</p>
      </section>
      <section className="card auth-card">
        <div className="auth-card-head">
          <p className="eyebrow">Account</p>
          <h2>Verify email</h2>
        </div>
        <div className={`alert ${status === "error" ? "error" : status === "ok" ? "success" : ""}`}>
          {message}
        </div>
        <Link to={status === "ok" ? "/account" : "/login"} className="btn btn-block">
          {status === "ok" ? "Go to account" : "Back to sign in"}
        </Link>
      </section>
    </div>
  );
}

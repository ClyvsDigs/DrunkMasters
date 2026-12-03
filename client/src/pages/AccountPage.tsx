import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, HttpError } from "../api";
import { useAuth } from "../auth/AuthContext";

function fieldError(err: unknown, fallback: string) {
  if (err instanceof HttpError) return err.data.message || fallback;
  return fallback;
}

export function AccountPage() {
  const { user, setUser, logout, refresh } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(user?.displayName || "");
  const [profileMsg, setProfileMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [newEmail, setNewEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailMsg, setEmailMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [emailLoading, setEmailLoading] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showEmailPw, setShowEmailPw] = useState(false);
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [pwLoading, setPwLoading] = useState(false);

  if (!user) return null;

  async function onProfileSubmit(e: FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    if (!displayName.trim()) return setProfileMsg({ type: "error", text: "Display name is required." });
    setProfileLoading(true);
    try {
      const res = await api.updateProfile({ displayName: displayName.trim() });
      setUser(res.user);
      setProfileMsg({ type: "success", text: "Profile updated." });
    } catch (err) {
      setProfileMsg({ type: "error", text: fieldError(err, "Unable to update profile.") });
    } finally {
      setProfileLoading(false);
    }
  }

  async function onEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setEmailMsg(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      return setEmailMsg({ type: "error", text: "Enter a valid email address." });
    }
    if (!emailPassword) return setEmailMsg({ type: "error", text: "Current password is required." });
    setEmailLoading(true);
    try {
      const res = await api.changeEmail({ newEmail: newEmail.trim().toLowerCase(), currentPassword: emailPassword });
      setEmailMsg({ type: "success", text: res.message });
      setNewEmail("");
      setEmailPassword("");
      await refresh();
    } catch (err) {
      setEmailMsg({ type: "error", text: fieldError(err, "Unable to request email change.") });
    } finally {
      setEmailLoading(false);
    }
  }

  async function onPasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (!currentPassword) return setPwMsg({ type: "error", text: "Current password is required." });
    if (newPassword.length < 12) return setPwMsg({ type: "error", text: "New password must be at least 12 characters." });
    if (!/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      return setPwMsg({ type: "error", text: "New password must include upper, lower, and numeric characters." });
    }
    if (newPassword !== confirmPassword) return setPwMsg({ type: "error", text: "Passwords do not match." });
    setPwLoading(true);
    try {
      const res = await api.changePassword({ currentPassword, newPassword });
      setPwMsg({ type: "success", text: res.message });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      setPwMsg({ type: "error", text: fieldError(err, "Unable to change password.") });
    } finally {
      setPwLoading(false);
    }
  }

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="page-header">
        <h1>Account management</h1>
        <p>Manage your owner profile, email, and password.</p>
      </div>

      <div className="card">
        <h2>Profile</h2>
        <dl className="kv" style={{ marginTop: 12 }}>
          <div><dt>Email</dt><dd>{user.email}</dd></div>
          <div><dt>Role</dt><dd>{user.role}</dd></div>
          <div><dt>Pending email</dt><dd>{user.pendingEmail || "None"}</dd></div>
        </dl>
      </div>

      <div className="grid grid-2">
        <section className="section">
          <h3>Update profile</h3>
          <p>Change the display name shown in the app.</p>
          {profileMsg && <div className={`alert ${profileMsg.type}`}>{profileMsg.text}</div>}
          <form className="form" onSubmit={onProfileSubmit}>
            <div className="field">
              <label htmlFor="displayName">Display name</label>
              <input id="displayName" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <button className="btn" type="submit" disabled={profileLoading}>
              {profileLoading ? "Saving..." : "Save profile"}
            </button>
          </form>
        </section>

        <section className="section">
          <h3>Change email</h3>
          <p>We'll send a verification link to the new address.</p>
          {emailMsg && <div className={`alert ${emailMsg.type}`}>{emailMsg.text}</div>}
          <form className="form" onSubmit={onEmailSubmit}>
            <div className="field">
              <label htmlFor="newEmail">New email</label>
              <input id="newEmail" type="email" autoComplete="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="emailPassword">Current password</label>
              <div className="input-wrap">
                <input id="emailPassword" type={showEmailPw ? "text" : "password"} autoComplete="current-password" value={emailPassword} onChange={(e) => setEmailPassword(e.target.value)} />
                <button type="button" className="toggle-btn" onClick={() => setShowEmailPw(s => !s)} aria-label={showEmailPw ? "Hide password" : "Show password"}>{showEmailPw ? "Hide" : "Show"}</button>
              </div>
            </div>
            <button className="btn" type="submit" disabled={emailLoading}>
              {emailLoading ? "Sending..." : "Send verification"}
            </button>
          </form>
        </section>
      </div>

      <section className="section">
        <h3>Change password</h3>
        <p>Use a strong password. Changing your password signs you out of all sessions.</p>
        {pwMsg && <div className={`alert ${pwMsg.type}`}>{pwMsg.text}</div>}
        <form className="form" onSubmit={onPasswordSubmit}>
          <div className="grid grid-2">
            <div className="field">
              <label htmlFor="currentPassword">Current password</label>
              <div className="input-wrap">
                <input id="currentPassword" type={showCurrentPw ? "text" : "password"} autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
                <button type="button" className="toggle-btn" onClick={() => setShowCurrentPw(s => !s)} aria-label={showCurrentPw ? "Hide password" : "Show password"}>{showCurrentPw ? "Hide" : "Show"}</button>
              </div>
            </div>
            <div className="field">
              <label htmlFor="newPassword">New password</label>
              <div className="input-wrap">
                <input id="newPassword" type={showNewPw ? "text" : "password"} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                <button type="button" className="toggle-btn" onClick={() => setShowNewPw(s => !s)} aria-label={showNewPw ? "Hide password" : "Show password"}>{showNewPw ? "Hide" : "Show"}</button>
              </div>
            </div>
          </div>
          <div className="field">
            <label htmlFor="confirmPassword">Confirm new password</label>
            <div className="input-wrap">
              <input id="confirmPassword" type={showConfirmPw ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              <button type="button" className="toggle-btn" onClick={() => setShowConfirmPw(s => !s)} aria-label={showConfirmPw ? "Hide password" : "Show password"}>{showConfirmPw ? "Hide" : "Show"}</button>
            </div>
          </div>
          <div>
            <button className="btn" type="submit" disabled={pwLoading}>
              {pwLoading ? "Updating..." : "Change password"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

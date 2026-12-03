import { FormEvent, useEffect, useState } from "react";
import { api, HttpError, type SystemSettings, type User } from "../api";
import { useAuth } from "../auth/AuthContext";

export function SettingsPage() {
  const { user } = useAuth();
  const isOwner = user?.role === "owner";
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [security, setSecurity] = useState<any>(null);
  const [admins, setAdmins] = useState<User[]>([]);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [adminForm, setAdminForm] = useState({ email: "", displayName: "", password: "", confirmPassword: "" });
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [showAdminConfirm, setShowAdminConfirm] = useState(false);
  const [adminMsg, setAdminMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [adminFieldErrors, setAdminFieldErrors] = useState<Record<string, string>>({});
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  async function load() {
    try {
      const s = await api.getSettings();
      setSettings(s.settings); setSecurity(s.security);
      if (isOwner) setAdmins((await api.listAdmins()).admins);
    } catch (e) { setMsg({ type: "error", text: e instanceof HttpError ? e.message : "Failed to load settings" }); }
  }
  useEffect(() => { void load(); }, [isOwner]);

  async function saveSettings(e: FormEvent) {
    e.preventDefault(); if (!settings) return;
    setSaving(true); setMsg(null);
    try { const res = await api.updateSettings(settings); setSettings(res.settings); setMsg({ type: "success", text: "Settings saved." }); }
    catch (e) { setMsg({ type: "error", text: e instanceof HttpError ? e.message : "Save failed" }); }
    finally { setSaving(false); }
  }

  function validateAdminForm() {
    const next: Record<string, string> = {};
    if (!adminForm.displayName.trim()) next.displayName = "Display name is required.";
    if (!adminForm.email.trim()) next.email = "Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminForm.email.trim())) next.email = "Enter a valid email address.";
    if (adminForm.password.length < 12) next.password = "Password must be at least 12 characters.";
    else if (!/[a-z]/.test(adminForm.password) || !/[A-Z]/.test(adminForm.password) || !/[0-9]/.test(adminForm.password)) {
      next.password = "Password must include uppercase, lowercase, and a number.";
    }
    if (!adminForm.confirmPassword) next.confirmPassword = "Confirm password is required.";
    else if (adminForm.confirmPassword !== adminForm.password) next.confirmPassword = "Passwords do not match.";
    setAdminFieldErrors(next);
    return Object.keys(next).length === 0;
  }

  async function createAdmin(e: FormEvent) {
    e.preventDefault();
    setAdminMsg(null);
    setAdminFieldErrors({});
    if (!validateAdminForm()) return;
    setCreatingAdmin(true);
    try {
      await api.createAdmin({
        displayName: adminForm.displayName.trim(),
        email: adminForm.email.trim().toLowerCase(),
        password: adminForm.password,
      });
      setAdminMsg({ type: "success", text: "Admin created." });
      setAdminForm({ email: "", displayName: "", password: "", confirmPassword: "" });
      setAdmins((await api.listAdmins()).admins);
    } catch (e) {
      if (e instanceof HttpError) {
        const fe: Record<string, string> = {};
        const details: string[] = [];
        for (const [k, v] of Object.entries(e.data.fields || {})) {
          if (v && v[0]) {
            fe[k] = v[0];
            details.push(v[0]);
          }
        }
        setAdminFieldErrors(fe);
        setAdminMsg({
          type: "error",
          text: details.length ? `${e.message}: ${details.join(" ")}` : e.message,
        });
      } else {
        setAdminMsg({ type: "error", text: "Failed to create admin" });
      }
    } finally {
      setCreatingAdmin(false);
    }
  }

  async function toggleAdmin(id: string, isActive: boolean) {
    try { await api.setAdminStatus(id, isActive); setAdmins((await api.listAdmins()).admins); }
    catch (e) { setAdminMsg({ type: "error", text: e instanceof HttpError ? e.message : "Update failed" }); }
  }

  if (!settings) return <div className="card"><p className="muted">Loading settings...</p></div>;

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="page-header"><p className="eyebrow">Administration</p><h1>Settings</h1><p>System profile, security info, and admin management. Destructive/admin controls are owner-only.</p></div>
      {msg && <div className={`alert ${msg.type}`}>{msg.text}</div>}
      <div className="grid grid-2">
        <section className="section">
          <h3>System profile</h3>
          <form className="form" onSubmit={saveSettings}>
            <div className="field"><label>System name</label><input value={settings.systemName} onChange={e => setSettings({ ...settings, systemName: e.target.value })} disabled={!isOwner} /></div>
            <div className="field"><label>Logo label</label><input value={settings.logoLabel} onChange={e => setSettings({ ...settings, logoLabel: e.target.value })} disabled={!isOwner} /></div>
            <div className="field"><label>Contact email</label><input value={settings.contactEmail || ""} onChange={e => setSettings({ ...settings, contactEmail: e.target.value })} disabled={!isOwner} /></div>
            <div className="grid grid-2" style={{ gap: 12 }}>
              <div className="field"><label>Session timeout (days)</label><input type="number" min={1} value={settings.sessionTimeoutDays} onChange={e => setSettings({ ...settings, sessionTimeoutDays: Number(e.target.value) })} disabled={!isOwner} /></div>
              <div className="field"><label>Remember me (days)</label><input type="number" min={1} value={settings.rememberMeDays} onChange={e => setSettings({ ...settings, rememberMeDays: Number(e.target.value) })} disabled={!isOwner} /></div>
            </div>
            <div className="field"><label>Default session capacity</label><input type="number" min={1} value={settings.defaultSessionCapacity} onChange={e => setSettings({ ...settings, defaultSessionCapacity: Number(e.target.value) })} disabled={!isOwner} /></div>
            <div className="field"><label>Report footer</label><input value={settings.reportFooter || ""} onChange={e => setSettings({ ...settings, reportFooter: e.target.value })} disabled={!isOwner} /></div>
            {isOwner ? <button className="btn" disabled={saving}>{saving ? "Saving..." : "Save settings"}</button> : <p className="small muted">Only the owner can change settings.</p>}
          </form>
        </section>
        <section className="section">
          <h3>Security info</h3>
          <dl className="kv">
            <div><dt>Cookie</dt><dd>{security?.sessionCookieName}</dd></div>
            <div><dt>Session TTL</dt><dd>{security?.sessionTtlDays} days</dd></div>
            <div><dt>Remember me</dt><dd>{security?.rememberMeTtlDays} days</dd></div>
            <div><dt>Reset token TTL</dt><dd>{security?.passwordResetTtlMinutes} minutes</dd></div>
            <div><dt>Password policy</dt><dd>{security?.passwordPolicy}</dd></div>
          </dl>
        </section>
      </div>

      <section className="section">
        <h3>Admin user management</h3>
        <p>Owner can create and enable/disable admins. Admins can use the system but cannot delete critical records or manage admins/settings.</p>
        {!isOwner ? <p className="muted">Owner access required.</p> : (
          <>
            {adminMsg && <div className={`alert ${adminMsg.type}`}>{adminMsg.text}</div>}
            <form className="form" onSubmit={createAdmin} style={{ marginBottom: 20 }} noValidate>
              <div className="grid grid-2">
                <div className="field">
                  <label>Display name</label>
                  <input value={adminForm.displayName} onChange={e => setAdminForm({ ...adminForm, displayName: e.target.value })} />
                  {adminFieldErrors.displayName && <div className="field-error">{adminFieldErrors.displayName}</div>}
                </div>
                <div className="field">
                  <label>Email</label>
                  <input type="email" value={adminForm.email} onChange={e => setAdminForm({ ...adminForm, email: e.target.value })} />
                  {adminFieldErrors.email && <div className="field-error">{adminFieldErrors.email}</div>}
                </div>
              </div>
              <div className="field">
                <label>Temporary password</label>
                <div className="input-wrap">
                  <input type={showAdminPassword ? "text" : "password"} value={adminForm.password} onChange={e => setAdminForm({ ...adminForm, password: e.target.value })} />
                  <button type="button" className="toggle-btn" onClick={() => setShowAdminPassword(s => !s)} aria-label={showAdminPassword ? "Hide password" : "Show password"}>
                    {showAdminPassword ? (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                    ) : (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    )}
                  </button>
                </div>
                <div className="small muted">Must be at least 12 characters with uppercase, lowercase, and a number.</div>
                {adminFieldErrors.password && <div className="field-error">{adminFieldErrors.password}</div>}
              </div>
              <div className="field">
                <label>Confirm password</label>
                <div className="input-wrap">
                  <input type={showAdminConfirm ? "text" : "password"} value={adminForm.confirmPassword} onChange={e => setAdminForm({ ...adminForm, confirmPassword: e.target.value })} />
                  <button type="button" className="toggle-btn" onClick={() => setShowAdminConfirm(s => !s)} aria-label={showAdminConfirm ? "Hide confirm password" : "Show confirm password"}>
                    {showAdminConfirm ? (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                    ) : (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    )}
                  </button>
                </div>
                {adminFieldErrors.confirmPassword && <div className="field-error">{adminFieldErrors.confirmPassword}</div>}
              </div>
              <div><button className="btn" disabled={creatingAdmin}>{creatingAdmin ? "Creating..." : "Create admin"}</button></div>
            </form>
            <div className="table-wrap"><table className="table"><thead><tr><th>Admin</th><th>Status</th><th></th></tr></thead><tbody>
              {admins.map(a => (<tr key={a.id}><td><div style={{ fontWeight: 600 }}>{a.displayName}</div><div className="small muted">{a.email}</div></td><td><span className={`badge ${a.isActive ? "badge-ok" : "badge-danger"}`}>{a.isActive ? "active" : "disabled"}</span></td><td className="actions"><button className="btn secondary btn-sm" onClick={() => toggleAdmin(a.id, !a.isActive)}>{a.isActive ? "Disable" : "Enable"}</button></td></tr>))}
              {admins.length === 0 && <tr><td colSpan={3} className="muted">No admins yet.</td></tr>}
            </tbody></table></div>
          </>
        )}
      </section>
    </div>
  );
}

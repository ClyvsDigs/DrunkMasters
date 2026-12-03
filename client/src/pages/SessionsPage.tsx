import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, HttpError, type SessionRecord } from "../api";
import { useAuth } from "../auth/AuthContext";

const empty: { title: string; description: string; scheduledAt: string; location: string; capacity: number; status: "scheduled" | "completed" | "cancelled"; notes: string; participantIds: string[] } = { title: "", description: "", scheduledAt: "", location: "", capacity: 20, status: "scheduled", notes: "", participantIds: [] };

export function SessionsPage() {
  const { user } = useAuth();
  const isOwner = user?.role === "owner";
  const [items, setItems] = useState<SessionRecord[]>([]);
  const [options, setOptions] = useState<{ id: string; fullName: string }[]>([]);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [s, o] = await Promise.all([api.listSessions(), api.sessionParticipantOptions()]);
      setItems(s.sessions); setOptions(o.participants);
    } catch (e) { setMsg({ type: "error", text: e instanceof HttpError ? e.message : "Failed to load sessions" }); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  function edit(s: SessionRecord) {
    setEditingId(s.id);
    const dt = new Date(s.scheduledAt);
    const local = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setForm({ title: s.title, description: s.description || "", scheduledAt: local, location: s.location || "", capacity: s.capacity, status: s.status, notes: s.notes || "", participantIds: s.participants.map(p => p.id) });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault(); setMsg(null);
    if (!form.title.trim() || !form.scheduledAt) return setMsg({ type: "error", text: "Title and schedule are required." });
    setSaving(true);
    try {
      const body = { ...form, scheduledAt: new Date(form.scheduledAt).toISOString() };
      if (editingId) await api.updateSession(editingId, body);
      else await api.createSession(body);
      setMsg({ type: "success", text: editingId ? "Session updated." : "Session created." });
      setEditingId(null); setForm(empty); await load();
    } catch (e) { setMsg({ type: "error", text: e instanceof HttpError ? e.message : "Save failed" }); }
    finally { setSaving(false); }
  }

  async function onDelete(id: string) {
    if (!confirm("Delete this session?")) return;
    try { await api.deleteSession(id); setMsg({ type: "success", text: "Session deleted." }); await load(); }
    catch (e) { setMsg({ type: "error", text: e instanceof HttpError ? e.message : "Delete failed" }); }
  }

  async function onTest(id: string) {
    setMsg(null);
    try {
      const res = await api.testSession(id);
      setMsg({ type: "success", text: res.message || "Session test passed." });
    } catch (e) {
      setMsg({ type: "error", text: e instanceof HttpError ? e.message : "Session test failed" });
    }
  }

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="page-header"><p className="eyebrow">Management</p><h1>Sessions</h1><p>Schedule and manage sessions. Deleting is owner-only.</p></div>
      {msg && <div className={`alert ${msg.type}`}>{msg.text}</div>}
      <div className="grid grid-2">
        <section className="section">
          <h3>{editingId ? "Edit session" : "Create session"}</h3>
          <form className="form" onSubmit={onSubmit}>
            <div className="field"><label>Title</label><input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-2" style={{ gap: 12 }}>
              <div className="field"><label>Scheduled at</label><input type="datetime-local" value={form.scheduledAt} onChange={e => setForm({ ...form, scheduledAt: e.target.value })} /></div>
              <div className="field"><label>Capacity</label><input type="number" min={1} value={form.capacity} onChange={e => setForm({ ...form, capacity: Number(e.target.value) })} /></div>
            </div>
            <div className="field"><label>Location</label><input value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} /></div>
            <div className="field"><label>Status</label><select className="input" value={form.status} onChange={e => setForm({ ...form, status: e.target.value as any })}><option value="scheduled">Scheduled</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></div>
            <div className="field"><label>Participants</label><select className="input" multiple size={4} value={form.participantIds} onChange={e => setForm({ ...form, participantIds: Array.from(e.target.selectedOptions).map(o => o.value) })}>{options.map(o => <option key={o.id} value={o.id}>{o.fullName}</option>)}</select><div className="small muted">Hold Ctrl/Cmd to select multiple.</div></div>
            <div className="field"><label>Notes</label><textarea className="input" rows={3} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></div>
            <div className="row"><button className="btn" disabled={saving}>{saving ? "Saving..." : editingId ? "Update" : "Create session"}</button>{editingId && <button type="button" className="btn secondary" onClick={() => { setEditingId(null); setForm(empty); }}>Cancel</button>}</div>
          </form>
        </section>
        <section className="section">
          <h3>Session list</h3>
          {loading ? <p className="muted">Loading...</p> : items.length === 0 ? <p className="muted">No sessions yet.</p> : (
            <div className="table-wrap"><table className="table"><thead><tr><th>Session</th><th>Status</th><th></th></tr></thead><tbody>
              {items.map(s => (<tr key={s.id}><td><div style={{ fontWeight: 600 }}>{s.title}</div><div className="small muted">{new Date(s.scheduledAt).toLocaleString()} · {s.participants.length}/{s.capacity}</div><div className="small muted">{s.location ? `Location: ${s.location}` : "Location: —"}</div></td><td><span className={`badge ${s.status === "scheduled" ? "badge-ok" : s.status === "completed" ? "badge-muted" : "badge-danger"}`}>{s.status}</span></td><td className="actions"><Link className="btn secondary btn-sm" to={`/sessions/${s.id}/queue`}>Queue</Link><button className="btn secondary btn-sm" onClick={() => edit(s)}>Edit</button>{isOwner && <button className="btn danger btn-sm" onClick={() => onDelete(s.id)}>Delete</button>}</td></tr>))}
            </tbody></table></div>
          )}
        </section>
      </div>
    </div>
  );
}

import { FormEvent, useEffect, useState } from "react";
import { api, HttpError, type Participant } from "../api";
import { useAuth } from "../auth/AuthContext";

const empty: { fullName: string; email: string; phone: string; notes: string; status: "active" | "inactive" } = { fullName: "", email: "", phone: "", notes: "", status: "active" };

export function ParticipantsPage() {
  const { user } = useAuth();
  const isOwner = user?.role === "owner";
  const [items, setItems] = useState<Participant[]>([]);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function load() {
    setLoading(true);
    try { setItems((await api.listParticipants()).participants); }
    catch (e) { setMsg({ type: "error", text: e instanceof HttpError ? e.message : "Failed to load participants" }); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  function edit(p: Participant) {
    setEditingId(p.id);
    setForm({ fullName: p.fullName, email: p.email || "", phone: p.phone || "", notes: p.notes || "", status: p.status });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!form.fullName.trim()) return setMsg({ type: "error", text: "Full name is required." });
    setSaving(true);
    try {
      if (editingId) await api.updateParticipant(editingId, form);
      else await api.createParticipant(form);
      setMsg({ type: "success", text: editingId ? "Participant updated." : "Participant created." });
      setEditingId(null); setForm(empty); await load();
    } catch (e) { setMsg({ type: "error", text: e instanceof HttpError ? e.message : "Save failed" }); }
    finally { setSaving(false); }
  }

  async function onDelete(id: string) {
    if (!confirm("Delete this participant?")) return;
    try { await api.deleteParticipant(id); setMsg({ type: "success", text: "Participant deleted." }); await load(); }
    catch (e) { setMsg({ type: "error", text: e instanceof HttpError ? e.message : "Delete failed" }); }
  }

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="page-header"><p className="eyebrow">Management</p><h1>Participants</h1><p>Create and manage participant records. Deleting is owner-only.</p></div>
      {msg && <div className={`alert ${msg.type}`}>{msg.text}</div>}
      <div className="grid grid-2">
        <section className="section">
          <h3>{editingId ? "Edit participant" : "Add participant"}</h3>
          <form className="form" onSubmit={onSubmit}>
            <div className="field"><label>Full name</label><input value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} /></div>
            <div className="field"><label>Email (optional)</label><input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></div>
            <div className="field"><label>Phone (optional)</label><input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="field"><label>Status</label><select className="input" value={form.status} onChange={e => setForm({ ...form, status: e.target.value as any })}><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
            <div className="field"><label>Notes</label><textarea className="input" rows={3} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></div>
            <div className="row"><button className="btn" disabled={saving}>{saving ? "Saving..." : editingId ? "Update" : "Add participant"}</button>{editingId && <button type="button" className="btn secondary" onClick={() => { setEditingId(null); setForm(empty); }}>Cancel</button>}</div>
          </form>
        </section>
        <section className="section">
          <h3>Participant list</h3>
          {loading ? <p className="muted">Loading...</p> : items.length === 0 ? <p className="muted">No participants yet.</p> : (
            <div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>Status</th><th></th></tr></thead><tbody>
              {items.map(p => (<tr key={p.id}><td><div style={{ fontWeight: 600 }}>{p.fullName}</div><div className="small muted">{p.email || p.phone || "—"}</div></td><td><span className={`badge ${p.status === "active" ? "badge-ok" : "badge-muted"}`}>{p.status}</span></td><td className="actions"><button className="btn secondary btn-sm" onClick={() => edit(p)}>Edit</button>{isOwner && <button className="btn danger btn-sm" onClick={() => onDelete(p.id)}>Delete</button>}</td></tr>))}
            </tbody></table></div>
          )}
        </section>
      </div>
    </div>
  );
}

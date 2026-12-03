import { useEffect, useState } from "react";
import { api, HttpError, type ReportSummary } from "../api";

export function ReportsPage() {
  const [data, setData] = useState<ReportSummary | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.reportsSummary().then(setData).catch(e => setErr(e instanceof HttpError ? e.message : "Failed to load reports")); }, []);

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="page-header"><p className="eyebrow">Insights</p><h1>Reports</h1><p>Dashboard totals and recent activity across the system.</p></div>
      {err && <div className="alert error">{err}</div>}
      {!data ? <div className="card"><p className="muted">Loading reports...</p></div> : (
        <>
          <div className="stats-grid">
            {[
              ["Users", data.totals.users], ["Admins", data.totals.admins], ["Participants", data.totals.participants],
              ["Sessions", data.totals.sessions], ["Upcoming", data.totals.upcomingSessions],
            ].map(([label, value]) => (
              <div className="card stat-card" key={String(label)}><div className="stat-label">{label}</div><div className="stat-value">{value}</div></div>
            ))}
          </div>
          <div className="card">
            <h2>Recent activity</h2>
            {data.recentActivity.length === 0 ? <p className="muted">No activity yet.</p> : (
              <div className="table-wrap"><table className="table"><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Summary</th></tr></thead><tbody>
                {data.recentActivity.map(a => (<tr key={a.id}><td className="small muted">{new Date(a.createdAt).toLocaleString()}</td><td>{a.actorName || "System"}</td><td><span className="badge badge-muted">{a.action}</span></td><td>{a.summary}</td></tr>))}
              </tbody></table></div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

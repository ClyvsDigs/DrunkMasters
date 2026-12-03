import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, HttpError, type QueueState, type RoundParticipantStatus, type TurnEvent } from "../api";
import { useAuth } from "../auth/AuthContext";

function fmt(sec: number) {
  const m = Math.floor(sec / 60).toString().padStart(2, "0");
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function roundStatusBadge(status: RoundParticipantStatus) {
  if (status === "completed") return <span className="badge badge-ok">Done Drink</span>;
  if (status === "skipped") return <span className="badge badge-danger">Skipped</span>;
  return <span className="badge badge-muted">Pending</span>;
}

function eventBadge(eventType: TurnEvent["eventType"]) {
  if (eventType === "completed") return <span className="badge badge-ok">Done Drink</span>;
  if (eventType === "skipped") return <span className="badge badge-danger">Skipped</span>;
  return <span className="badge badge-muted">Previous Turn</span>;
}

export function SessionQueuePage() {
  const { sessionId = "" } = useParams();
  const { user } = useAuth();
  const canManage = user?.role === "owner" || user?.role === "admin";
  const [data, setData] = useState<QueueState | null>(null);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mins, setMins] = useState(5);
  const [secs, setSecs] = useState(0);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [volume, setVolume] = useState(0.6);
  const [alarmActive, setAlarmActive] = useState(false);
  const [now, setNow] = useState(Date.now());
  const audioCtx = useRef<AudioContext | null>(null);
  const alarmInterval = useRef<number | null>(null);
  const alarmedForExpiry = useRef<string | null>(null);
  const acknowledgedExpiry = useRef<string | null>(null);
  const syncedExpiry = useRef<string | null>(null);
  const durationDirty = useRef(false);

  async function load(silent = false) {
    if (!silent) setLoading(true);
    try {
      const d = await api.getQueue(sessionId);
      setData(d);
      if (!durationDirty.current) {
        setMins(Math.floor(d.state.timerDurationSeconds / 60));
        setSecs(d.state.timerDurationSeconds % 60);
      }
    } catch (e) {
      setMsg({ type: "error", text: e instanceof HttpError ? e.message : "Failed to load queue" });
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [sessionId]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => {
      void load(true);
    }, 10000);
    return () => clearInterval(t);
  }, [sessionId]);

  const remaining = useMemo(() => {
    if (!data) return 0;
    const s = data.state;
    if (s.timerStatus === "running" && s.timerExpiresAt) {
      return Math.max(0, Math.ceil((new Date(s.timerExpiresAt).getTime() - now) / 1000));
    }
    if (s.timerStatus === "paused") return Math.max(0, s.timerPausedRemainingSeconds ?? 0);
    if (s.timerStatus === "completed") return 0;
    return Math.max(0, s.timerDurationSeconds);
  }, [data, now]);

  useEffect(() => {
    if (!data) return;
    const s = data.state;
    if (s.timerStatus === "running" && s.timerExpiresAt && remaining === 0) {
      if (syncedExpiry.current !== s.timerExpiresAt) {
        syncedExpiry.current = s.timerExpiresAt;
        void load(true);
      }
    }
  }, [data, remaining]);

  async function ensureAudio() {
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!audioCtx.current) audioCtx.current = new Ctx();
      if (audioCtx.current.state === "suspended") await audioCtx.current.resume();
      setAudioEnabled(true);
      return audioCtx.current.state === "running";
    } catch {
      return false;
    }
  }

  function stopAlarmSound() {
    if (alarmInterval.current) {
      window.clearInterval(alarmInterval.current);
      alarmInterval.current = null;
    }
    setAlarmActive(false);
  }

  function beep() {
    const ctx = audioCtx.current;
    if (!ctx || ctx.state !== "running") return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = 880;
      gain.gain.value = Math.max(0, Math.min(1, volume));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {
      /* ignore audio errors */
    }
  }

  function startAlarmSound() {
    if (alarmInterval.current) return;
    setAlarmActive(true);
    const ctx = audioCtx.current;
    if (!ctx || ctx.state !== "running") return;
    beep();
    alarmInterval.current = window.setInterval(beep, 900);
  }

  useEffect(() => {
    if (!data) return;
    const s = data.state;
    const expiryKey = s.timerExpiresAt || s.timerCompletedAt || "completed";
    if (s.timerStatus === "completed") {
      if (acknowledgedExpiry.current === expiryKey) return;
      if (alarmedForExpiry.current !== expiryKey) {
        alarmedForExpiry.current = expiryKey;
        setMsg({ type: "success", text: "TIMER COMPLETED" });
      }
      setAlarmActive(true);
      void (async () => {
        const ok = await ensureAudio();
        if (ok && acknowledgedExpiry.current !== expiryKey) startAlarmSound();
      })();
      return;
    }
    acknowledgedExpiry.current = null;
    stopAlarmSound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.state.timerStatus, data?.state.timerExpiresAt, data?.state.timerCompletedAt]);

  useEffect(() => {
    const unlock = () => {
      void ensureAudio();
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("touchstart", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
      stopAlarmSound();
    };
  }, []);

  async function act(fn: () => Promise<QueueState>, ok?: string | ((next: QueueState, prev: QueueState | null) => string | undefined)) {
    setMsg(null);
    setBusy(true);
    const prev = data;
    try {
      const d = await fn();
      setData(d);
      if (!durationDirty.current) {
        setMins(Math.floor(d.state.timerDurationSeconds / 60));
        setSecs(d.state.timerDurationSeconds % 60);
      }
      const message = typeof ok === "function" ? ok(d, prev) : ok;
      if (message) setMsg({ type: "success", text: message });
    } catch (e) {
      setMsg({ type: "error", text: e instanceof HttpError ? e.message : "Action failed" });
    } finally {
      setBusy(false);
    }
  }

  async function move(id: string, dir: -1 | 1) {
    if (!data) return;
    const ids = data.queue.map((p) => p.id);
    const idx = ids.indexOf(id);
    const next = idx + dir;
    if (idx < 0 || next < 0 || next >= ids.length) return;
    [ids[idx], ids[next]] = [ids[next], ids[idx]];
    await act(() => api.reorderQueue(sessionId, ids));
  }

  function advanceMessage(prefix: string | null) {
    return (next: QueueState, prev: QueueState | null) => {
      if (prev && next.state.roundNumber > prev.state.roundNumber) {
        const roundMsg = `Round ${prev.state.roundNumber} complete! Back to 1st participant: ${next.current?.fullName || "Participant 1"} (Round ${next.state.roundNumber}).`;
        return prefix ? `${prefix} ${roundMsg}` : roundMsg;
      }
      return prefix ?? undefined;
    };
  }

  if (loading) {
    return (
      <div className="card">
        <p className="muted">Loading queue...</p>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="card">
        <p className="muted">Session not found.</p>
      </div>
    );
  }

  const s = data.state;
  const currentRoundStatus: RoundParticipantStatus = data.current
    ? data.roundStatus?.[data.current.id] ?? "pending"
    : "pending";

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="page-header">
        <p className="eyebrow">Tagay Session Queue</p>
        <h1>{data.session.title}</h1>
        <p>Sequential fixed queue with persistent timer and alarm. Clicking DONE records Done Drink, starts the timer, and advances to the next participant.</p>
        <div className="row" style={{ marginTop: 12, gap: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
          <Link to="/sessions" className="btn secondary btn-sm">
            Back to Sessions
          </Link>
          <span className="badge badge-muted">Participants: {data.queue.length}</span>
          <span className="badge badge-ok">Round {s.roundNumber}</span>
          <span className={`badge ${data.session.status === "completed" ? "badge-ok" : "badge-muted"}`}>
            Session: {data.session.status}
          </span>
          {canManage && data.session.status !== "completed" && (
            <button
              className="btn btn-sm"
              onClick={() => {
                if (confirm("Mark this session/event as completed?")) {
                  void act(() => api.queueCompleteSession(sessionId), "Session marked as completed.");
                }
              }}
            >
              Mark Session Completed
            </button>
          )}
        </div>
      </div>

      {msg && <div className={`alert ${msg.type}`}>{msg.text}</div>}

      {s.timerStatus === "completed" && (
        <div className="card" style={{ borderColor: "rgba(239,107,107,.45)" }}>
          <h2 style={{ color: "#fca5a5" }}>TIMER COMPLETED</h2>
          <p>
            {alarmActive
              ? "The countdown reached zero. Stop alarm to acknowledge."
              : "Alarm stopped."}
          </p>
          {!audioEnabled && (
            <p className="small muted" style={{ marginBottom: 12 }}>
              Audio was blocked by the browser. Click anywhere on the page to allow sound.
            </p>
          )}
          <div className="row" style={{ justifyContent: "flex-start" }}>
            <button
              className="btn danger"
              onClick={async () => {
                const expiryKey = s.timerExpiresAt || s.timerCompletedAt || "completed";
                acknowledgedExpiry.current = expiryKey;
                stopAlarmSound();
                if (canManage) await act(() => api.queueTimerControl(sessionId, "stop-alarm"), "Alarm stopped.");
                else setMsg({ type: "success", text: "Alarm stopped locally." });
              }}
            >
              STOP ALARM
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-2">
        <section className="section">
          <h3>Current participant</h3>
          <div className="card" style={{ padding: 20, marginBottom: 16 }}>
            <div className="row" style={{ marginBottom: 4 }}>
              <span className="small muted">Now serving</span>
              {data.current && roundStatusBadge(currentRoundStatus)}
            </div>
            <div style={{ fontSize: "1.8rem", fontWeight: 700, margin: "6px 0" }}>
              {data.current?.fullName || "No participants in queue"}
            </div>
            <div className="small muted">
              Position {data.queue.length ? s.currentIndex + 1 : 0} of {data.queue.length} · Round {s.roundNumber}
            </div>
          </div>

          <div className="row" style={{ gap: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
            <button
              className="btn"
              disabled={busy || !canManage || !data.current}
              onClick={async () => {
                const desired = Math.max(1, mins * 60 + secs);
                const finishedName = data.current?.fullName || "Participant";
                const doneMsg = (next: QueueState, prev: QueueState | null) => {
                  if (prev && next.state.roundNumber > prev.state.roundNumber) {
                    return `${finishedName} recorded as Done Drink. Round ${prev.state.roundNumber} complete! Back to 1st participant: ${next.current?.fullName || "Participant 1"} (Round ${next.state.roundNumber}). Timer started.`;
                  }
                  return `${finishedName} recorded as Done Drink. Now serving ${next.current?.fullName || "next participant"}. Timer started.`;
                };
                if (desired !== s.timerDurationSeconds && s.timerStatus !== "running") {
                  durationDirty.current = false;
                  await act(async () => {
                    await api.queueTimerConfig(sessionId, desired);
                    return api.queueDone(sessionId);
                  }, doneMsg);
                } else {
                  await act(() => api.queueDone(sessionId), doneMsg);
                }
              }}
            >
              DONE
            </button>
            <button
              className="btn secondary"
              disabled={busy || !canManage || !data.current}
              onClick={() => act(() => api.queuePrev(sessionId))}
            >
              Previous Participant
            </button>
            <button
              className="btn secondary"
              disabled={busy || !canManage || !data.current}
              onClick={() => act(() => api.queueNext(sessionId), advanceMessage(null))}
            >
              Next Participant
            </button>
            <button
              className="btn secondary"
              disabled={busy || !canManage || !data.current}
              onClick={() =>
                act(
                  () => api.queueSkip(sessionId),
                  advanceMessage(`${data.current?.fullName || "Participant"} skipped.`),
                )
              }
            >
              Skip Turn
            </button>
          </div>

          <div className="divider" />
          <h3>Participants queue (Round {s.roundNumber})</h3>
          {data.queue.length === 0 ? (
            <p className="muted">Add participants to the session first.</p>
          ) : (
            <div className="table-wrap">
              <table className="table table-compact queue-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Name</th>
                    <th>Round {s.roundNumber}</th>
                    <th className="col-total">Total</th>
                    {canManage && <th className="col-order">Order</th>}
                  </tr>
                </thead>
                <tbody>
                  {data.queue.map((p, i) => {
                    const st = data.roundStatus?.[p.id] ?? "pending";
                    const stats = data.participantStats?.[p.id] ?? {
                      completedCount: 0,
                      skippedCount: 0,
                      lastAction: null,
                    };
                    return (
                      <tr
                        key={p.id}
                        style={i === s.currentIndex ? { background: "rgba(199,163,74,.08)" } : undefined}
                      >
                        <td>{i + 1}</td>
                        <td>
                          {p.fullName}
                          {i === s.currentIndex ? (
                            <span className="badge badge-ok" style={{ marginLeft: 8 }}>
                              Current
                            </span>
                          ) : null}
                        </td>
                        <td>
                          {roundStatusBadge(st)}
                          <div className="small muted" style={{ marginTop: 4 }}>{stats.completedCount} drank · {stats.skippedCount} skip</div>
                        </td>
                        <td className="small muted col-total">
                          {stats.completedCount} drank · {stats.skippedCount} skip
                        </td>
                        {canManage && (
                          <td className="actions col-order">
                            <button
                              className="btn secondary btn-sm"
                              onClick={() => move(p.id, -1)}
                              disabled={i === 0}
                            >
                              Up
                            </button>
                            <button
                              className="btn secondary btn-sm"
                              onClick={() => move(p.id, 1)}
                              disabled={i === data.queue.length - 1}
                            >
                              Down
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="section">
          <h3>Countdown timer</h3>
          <div className="card" style={{ padding: 24, textAlign: "center", marginBottom: 16 }}>
            <div className="small muted">Remaining</div>
            <div
              style={{
                fontSize: "clamp(2.4rem,7vw,4.2rem)",
                fontWeight: 800,
                letterSpacing: "-.03em",
                color: remaining === 0 && s.timerStatus === "completed" ? "#fca5a5" : "var(--accent-2)",
              }}
            >
              {fmt(remaining)}
            </div>
            <div className="small muted">Status: {s.timerStatus}</div>
          </div>
          <div className="grid grid-2" style={{ gap: 12 }}>
            <div className="field">
              <label>Minutes</label>
              <input
                type="number"
                min={0}
                value={mins}
                onChange={(e) => {
                  durationDirty.current = true;
                  const val = Number(e.target.value);
                  setMins(Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0);
                }}
                disabled={!canManage || s.timerStatus === "running"}
              />
            </div>
            <div className="field">
              <label>Seconds</label>
              <input
                type="number"
                min={0}
                max={59}
                value={secs}
                onChange={(e) => {
                  durationDirty.current = true;
                  const val = Number(e.target.value);
                  setSecs(Number.isFinite(val) ? Math.max(0, Math.min(59, Math.floor(val))) : 0);
                }}
                disabled={!canManage || s.timerStatus === "running"}
              />
            </div>
            {s.timerStatus === "running" && (
              <div className="small muted" style={{ gridColumn: "1 / -1" }}>
                Pause or reset the timer before changing duration.
              </div>
            )}
          </div>
          <div className="row" style={{ marginTop: 12, gap: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
            <button
              className="btn secondary"
              disabled={!canManage || s.timerStatus === "running"}
              onClick={async () => {
                durationDirty.current = false;
                await act(
                  () => api.queueTimerConfig(sessionId, Math.max(1, mins * 60 + secs)),
                  "Timer duration saved. Press Start to use it.",
                );
              }}
            >
              Save Duration
            </button>
            <button
              className="btn secondary"
              disabled={!canManage}
              onClick={async () => {
                const desired = Math.max(1, mins * 60 + secs);
                if (desired !== s.timerDurationSeconds && s.timerStatus !== "running") {
                  durationDirty.current = false;
                  await act(async () => {
                    await api.queueTimerConfig(sessionId, desired);
                    return api.queueTimerControl(sessionId, "start");
                  }, "Timer started.");
                } else {
                  await act(() => api.queueTimerControl(sessionId, "start"));
                }
              }}
            >
              Start
            </button>
            <button
              className="btn secondary"
              disabled={!canManage}
              onClick={() => act(() => api.queueTimerControl(sessionId, "pause"))}
            >
              Pause
            </button>
            <button
              className="btn secondary"
              disabled={!canManage}
              onClick={() => act(() => api.queueTimerControl(sessionId, "resume"))}
            >
              Resume
            </button>
            <button
              className="btn secondary"
              disabled={!canManage}
              onClick={() => act(() => api.queueTimerControl(sessionId, "reset"))}
            >
              Reset
            </button>
          </div>

          <div className="divider" />
          <h3>Alarm controls</h3>
          <p className="small muted">
            Alarm will sound automatically at zero after you have interacted with this page once. If blocked, click
            anywhere or press Stop Alarm to acknowledge.
          </p>
          <div className="row" style={{ gap: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
            <button
              className="btn secondary"
              onClick={() => {
                const expiryKey = s.timerExpiresAt || s.timerCompletedAt || "completed";
                acknowledgedExpiry.current = expiryKey;
                stopAlarmSound();
                if (canManage) void act(() => api.queueTimerControl(sessionId, "stop-alarm"), "Alarm stopped.");
                else setMsg({ type: "success", text: "Alarm stopped locally." });
              }}
            >
              Stop Alarm
            </button>
          </div>
          <div className="field" style={{ marginTop: 12 }}>
            <label>Alarm volume ({Math.round(volume * 100)}%)</label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
            />
          </div>
        </section>
      </div>

      <section className="section">
        <h3>Participant drink/skip totals</h3>
        {data.queue.length === 0 ? (
          <p className="muted">No participants in this session.</p>
        ) : (
          <div className="table-wrap">
            <table className="table table-compact totals-table">
              <thead>
                <tr>
                  <th>Participant</th>
                  <th>Done</th>
                  <th>Skip</th>
                  <th className="col-last">Last action</th>
                </tr>
              </thead>
              <tbody>
                {data.queue.map((p) => {
                  const stats = data.participantStats?.[p.id] ?? { completedCount: 0, skippedCount: 0, lastAction: null };
                  return (
                    <tr key={p.id}>
                      <td>{p.fullName}</td>
                      <td><span className="badge badge-ok">{stats.completedCount}</span></td>
                      <td><span className={stats.skippedCount > 0 ? "badge badge-danger" : "badge badge-muted"}>{stats.skippedCount}</span></td>
                      <td className="small muted col-last">{stats.lastAction === "completed" ? "Done Drink" : stats.lastAction === "skipped" ? "Skipped" : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="section">
        <h3>Turn history</h3>
        <p className="small muted">If a skipped record should be counted as done drink, use “Mark as Done Drink” on that skipped event. This adds a Done Drink record for the same round/participant.</p>
        {data.history.length === 0 ? (
          <p className="muted">No turn events yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="table table-compact history-table">
              <thead>
                <tr>
                  <th className="col-time">Time</th>
                  <th>Round</th>
                  <th>Participant</th>
                  <th>Queue #</th>
                  <th>Record</th>
                  <th className="col-timer">Timer</th>
                  <th className="col-completion">Completion</th>
                  {canManage && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {data.history.map((h) => (
                  <tr key={h.id}>
                    <td className="small muted col-time">{new Date(h.createdAt).toLocaleString()}</td>
                    <td>Round {h.roundNumber ?? 1}</td>
                    <td>{h.participant?.fullName || "—"}</td>
                    <td>{h.queuePosition}</td>
                    <td>{eventBadge(h.eventType)}</td>
                    <td className="col-timer">{h.timerDurationSeconds ? fmt(h.timerDurationSeconds) : "—"}</td>
                    <td className="col-completion">{h.timerCompletionStatus || "—"}</td>
                    {canManage && (
                      <td>
                        {h.eventType === "skipped" ? (
                          <button
                            className="btn secondary btn-sm"
                            disabled={busy}
                            onClick={() => act(() => api.queueMarkSkippedDone(sessionId, h.id), "Skipped record marked as Done Drink.")}
                          >
                            Mark as Done Drink
                          </button>
                        ) : (
                          <span className="small muted">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

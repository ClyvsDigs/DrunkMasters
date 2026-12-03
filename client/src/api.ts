export type ApiError = {
  error?: string;
  message?: string;
  fields?: Record<string, string[] | undefined>;
};

export class HttpError extends Error {
  status: number;
  data: ApiError;
  constructor(status: number, data: ApiError) {
    super(data.message || `Request failed (${status})`);
    this.status = status;
    this.data = data;
  }
}

const API_BASE = ((import.meta as any).env?.VITE_API_URL || "").replace(/\/$/, "");

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    credentials: "include",
  });

  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await res.json() : null;

  if (!res.ok) {
    throw new HttpError(res.status, (data || {}) as ApiError);
  }
  return data as T;
}

export type User = {
  id: string;
  email: string;
  displayName: string;
  role: "owner" | "admin" | string;
  isActive: boolean;
  emailVerifiedAt: string | null;
  pendingEmail: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Participant = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
};

export type SessionRecord = {
  id: string;
  title: string;
  description: string | null;
  scheduledAt: string;
  location: string | null;
  capacity: number;
  status: "scheduled" | "completed" | "cancelled";
  notes: string | null;
  participants: Participant[];
  createdAt: string;
  updatedAt: string;
};

export type RoundParticipantStatus = "pending" | "completed" | "skipped";

export type ParticipantTurnStats = {
  completedCount: number;
  skippedCount: number;
  lastAction: "completed" | "skipped" | null;
};

export type QueueState = {
  session: SessionRecord;
  state: {
    sessionId: string; currentIndex: number; roundNumber: number; timerDurationSeconds: number;
    timerStatus: "idle" | "running" | "paused" | "completed";
    timerStartedAt: string | null; timerExpiresAt: string | null;
    timerPausedRemainingSeconds: number | null; timerCompletedAt: string | null;
    remainingSeconds: number;
  };
  queue: Participant[];
  current: Participant | null;
  upcoming: Participant[];
  history: TurnEvent[];
  roundStatus: Record<string, RoundParticipantStatus>;
  participantStats: Record<string, ParticipantTurnStats>;
};

export type TurnEvent = {
  id: string; sessionId: string; participantId: string | null; queuePosition: number;
  roundNumber: number;
  eventType: "completed" | "skipped" | "previous-turn-correction";
  timerDurationSeconds: number | null; timerCompletionStatus: string | null; createdAt: string;
  participant?: Participant | null;
};

export type SystemSettings = {
  id: string;
  systemName: string;
  logoLabel: string;
  contactEmail: string | null;
  sessionTimeoutDays: number;
  rememberMeDays: number;
  defaultSessionCapacity: number;
  reportFooter: string | null;
};

export type ReportSummary = {
  totals: { users: number; admins: number; participants: number; sessions: number; upcomingSessions: number };
  recentActivity: { id: string; actorName: string | null; action: string; entityType: string; summary: string; createdAt: string }[];
};

export const api = {
  me: () => request<{ user: User }>("/api/auth/me"),
  login: (body: { email: string; password: string; rememberMe: boolean }) =>
    request<{ user: User }>("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
  logout: () => request<{ ok: true }>("/api/auth/logout", { method: "POST" }),
  forgotPassword: (body: { email: string }) =>
    request<{ ok: true; message: string }>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  resetPassword: (body: { token: string; password: string }) =>
    request<{ ok: true }>("/api/auth/reset-password", { method: "POST", body: JSON.stringify(body) }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ ok: true; message: string }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateProfile: (body: { displayName: string }) =>
    request<{ user: User }>("/api/auth/profile", { method: "PATCH", body: JSON.stringify(body) }),
  changeEmail: (body: { newEmail: string; currentPassword: string }) =>
    request<{ ok: true; message: string }>("/api/auth/change-email", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  verifyEmailChange: (body: { token: string }) =>
    request<{ ok: true; user: User }>("/api/auth/verify-email-change", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  listParticipants: () => request<{ participants: Participant[] }>("/api/participants"),
  createParticipant: (body: Partial<Participant>) =>
    request<{ participant: Participant }>("/api/participants", { method: "POST", body: JSON.stringify(body) }),
  updateParticipant: (id: string, body: Partial<Participant>) =>
    request<{ participant: Participant }>(`/api/participants/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteParticipant: (id: string) => request<{ ok: true }>(`/api/participants/${id}`, { method: "DELETE" }),

  listSessions: () => request<{ sessions: SessionRecord[] }>("/api/sessions"),
  sessionParticipantOptions: () => request<{ participants: Pick<Participant, "id" | "fullName" | "status">[] }>("/api/sessions/options/participants"),
  createSession: (body: any) => request<{ session: SessionRecord }>("/api/sessions", { method: "POST", body: JSON.stringify(body) }),
  updateSession: (id: string, body: any) => request<{ session: SessionRecord }>(`/api/sessions/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteSession: (id: string) => request<{ ok: true }>(`/api/sessions/${id}`, { method: "DELETE" }),
  testSession: (id: string) => request<{ ok: true; message: string }>(`/api/sessions/${id}/test`, { method: "POST" }),

  getQueue: (sessionId: string) => request<QueueState>(`/api/sessions/${sessionId}/queue`),
  reorderQueue: (sessionId: string, participantIds: string[]) => request<QueueState>(`/api/sessions/${sessionId}/queue/reorder`, { method: "PUT", body: JSON.stringify({ participantIds }) }),
  queueDone: (sessionId: string) => request<QueueState>(`/api/sessions/${sessionId}/queue/done`, { method: "POST" }),
  queueNext: (sessionId: string) => request<QueueState>(`/api/sessions/${sessionId}/queue/next`, { method: "POST" }),
  queuePrev: (sessionId: string) => request<QueueState>(`/api/sessions/${sessionId}/queue/previous`, { method: "POST" }),
  queueSkip: (sessionId: string) => request<QueueState>(`/api/sessions/${sessionId}/queue/skip`, { method: "POST" }),
  queueTimerConfig: (sessionId: string, durationSeconds: number) => request<QueueState>(`/api/sessions/${sessionId}/queue/timer/config`, { method: "PUT", body: JSON.stringify({ durationSeconds }) }),
  queueTimerControl: (sessionId: string, action: "start"|"pause"|"resume"|"reset"|"stop-alarm") => request<QueueState>(`/api/sessions/${sessionId}/queue/timer/control`, { method: "POST", body: JSON.stringify({ action }) }),
  queueHistory: (sessionId: string) => request<{ history: TurnEvent[] }>(`/api/sessions/${sessionId}/queue/history`),
  queueMarkSkippedDone: (sessionId: string, eventId: string) => request<QueueState>(`/api/sessions/${sessionId}/queue/history/${eventId}/mark-done`, { method: "POST" }),
  queueCompleteSession: (sessionId: string) => request<QueueState>(`/api/sessions/${sessionId}/queue/complete`, { method: "POST" }),

  reportsSummary: () => request<ReportSummary>("/api/reports/summary"),

  getSettings: () => request<{ settings: SystemSettings; security: any }>("/api/settings"),
  updateSettings: (body: Partial<SystemSettings>) =>
    request<{ settings: SystemSettings }>("/api/settings", { method: "PUT", body: JSON.stringify(body) }),

  listAdmins: () => request<{ admins: User[] }>("/api/admins"),
  createAdmin: (body: { email: string; displayName: string; password: string }) =>
    request<{ user: User }>("/api/admins", { method: "POST", body: JSON.stringify(body) }),
  setAdminStatus: (id: string, isActive: boolean) =>
    request<{ user: User }>(`/api/admins/${id}/status`, { method: "PATCH", body: JSON.stringify({ isActive }) }),
};

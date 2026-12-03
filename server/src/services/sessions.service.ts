import { desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { participants, sessionParticipants, sessions } from "../db/schema.js";

async function attachParticipants(sessionId: string, participantIds: string[]) {
  await db.delete(sessionParticipants).where(eq(sessionParticipants.sessionId, sessionId));
  if (participantIds.length === 0) return;
  const unique = [...new Set(participantIds)];
  await db.insert(sessionParticipants).values(
    unique.map((participantId, idx) => ({ sessionId, participantId, sortOrder: idx })),
  ).onConflictDoNothing();
}

export async function listSessions() {
  const rows = await db.query.sessions.findMany({
    orderBy: [desc(sessions.scheduledAt)],
    with: { sessionParticipants: { with: { participant: true } } },
  });
  return rows.map((s) => ({
    ...s,
    participants: [...s.sessionParticipants]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((sp) => sp.participant)
      .filter(Boolean),
    sessionParticipants: undefined,
  }));
}

export async function getSession(id: string) {
  const s = await db.query.sessions.findFirst({
    where: eq(sessions.id, id),
    with: { sessionParticipants: { with: { participant: true } } },
  });
  if (!s) return null;
  return {
    ...s,
    participants: [...s.sessionParticipants]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((sp) => sp.participant)
      .filter(Boolean),
  };
}

export async function createSession(input: {
  title: string;
  description?: string;
  scheduledAt: string;
  location?: string;
  capacity: number;
  status: "scheduled" | "completed" | "cancelled";
  notes?: string;
  participantIds: string[];
  createdBy?: string | null;
}) {
  const [row] = await db
    .insert(sessions)
    .values({
      title: input.title.trim(),
      description: input.description?.trim() || null,
      scheduledAt: new Date(input.scheduledAt),
      location: input.location?.trim() || null,
      capacity: input.capacity,
      status: input.status,
      notes: input.notes?.trim() || null,
      createdBy: input.createdBy ?? null,
    })
    .returning();
  await attachParticipants(row.id, input.participantIds);
  return getSession(row.id);
}

export async function updateSession(
  id: string,
  input: {
    title: string;
    description?: string;
    scheduledAt: string;
    location?: string;
    capacity: number;
    status: "scheduled" | "completed" | "cancelled";
    notes?: string;
    participantIds: string[];
  },
) {
  const [row] = await db
    .update(sessions)
    .set({
      title: input.title.trim(),
      description: input.description?.trim() || null,
      scheduledAt: new Date(input.scheduledAt),
      location: input.location?.trim() || null,
      capacity: input.capacity,
      status: input.status,
      notes: input.notes?.trim() || null,
      updatedAt: new Date(),
    })
    .where(eq(sessions.id, id))
    .returning();
  if (!row) return null;
  await attachParticipants(id, input.participantIds);
  return getSession(id);
}

export async function deleteSession(id: string) {
  const [row] = await db.delete(sessions).where(eq(sessions.id, id)).returning();
  return row ?? null;
}

export async function participantOptions() {
  return db.query.participants.findMany({
    orderBy: [desc(participants.createdAt)],
    columns: { id: true, fullName: true, status: true },
  });
}

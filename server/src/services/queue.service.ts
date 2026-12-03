import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { sessionParticipants, sessionQueueState, sessionTurnEvents, sessions } from "../db/schema.js";

export type RoundParticipantStatus = "pending" | "completed" | "skipped";

export type ParticipantTurnStats = {
  completedCount: number;
  skippedCount: number;
  lastAction: "completed" | "skipped" | null;
};

function clampIndex(index: number, len: number) {
  if (len <= 0) return 0;
  return Math.max(0, Math.min(index, len - 1));
}

async function ensureState(sessionId: string) {
  const existing = await db.query.sessionQueueState.findFirst({
    where: eq(sessionQueueState.sessionId, sessionId),
  });
  if (existing) return existing;
  await db.insert(sessionQueueState).values({ sessionId }).onConflictDoNothing();
  const created = await db.query.sessionQueueState.findFirst({
    where: eq(sessionQueueState.sessionId, sessionId),
  });
  return created!;
}

async function getQueue(sessionId: string) {
  return db.query.sessionParticipants.findMany({
    where: eq(sessionParticipants.sessionId, sessionId),
    with: { participant: true },
    orderBy: [asc(sessionParticipants.sortOrder)],
  });
}

function computeRemainingSeconds(state: {
  timerStatus: string;
  timerExpiresAt: Date | string | null;
  timerPausedRemainingSeconds: number | null;
  timerDurationSeconds: number | null;
}, now = Date.now()) {
  if (state.timerStatus === "running" && state.timerExpiresAt) {
    return Math.max(0, Math.ceil((new Date(state.timerExpiresAt).getTime() - now) / 1000));
  }
  if (state.timerStatus === "paused") return Math.max(0, state.timerPausedRemainingSeconds ?? 0);
  if (state.timerStatus === "completed") return 0;
  return Math.max(0, state.timerDurationSeconds ?? 0);
}

async function normalizeTimerState(sessionId: string) {
  const state = await ensureState(sessionId);
  if (
    state.timerStatus === "running" &&
    state.timerExpiresAt &&
    new Date(state.timerExpiresAt).getTime() <= Date.now()
  ) {
    const now = new Date();
    const [updated] = await db
      .update(sessionQueueState)
      .set({
        timerStatus: "completed",
        timerStartedAt: null,
        timerExpiresAt: null,
        timerPausedRemainingSeconds: 0,
        timerCompletedAt: now,
        updatedAt: now,
      })
      .where(eq(sessionQueueState.sessionId, sessionId))
      .returning();
    await db
      .update(sessionTurnEvents)
      .set({ timerCompletionStatus: "completed" })
      .where(
        and(
          eq(sessionTurnEvents.sessionId, sessionId),
          eq(sessionTurnEvents.eventType, "completed"),
          eq(sessionTurnEvents.timerCompletionStatus, "pending"),
        ),
      );
    return updated ?? state;
  }
  return state;
}

export async function getSessionQueueState(sessionId: string) {
  const session = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) });
  if (!session) return null;

  const state = await normalizeTimerState(sessionId);
  const [queue, allEvents] = await Promise.all([
    getQueue(sessionId),
    db.query.sessionTurnEvents.findMany({
      where: eq(sessionTurnEvents.sessionId, sessionId),
      with: { participant: true },
      orderBy: [desc(sessionTurnEvents.createdAt)],
      limit: 500,
    }),
  ]);

  const participants = queue.map((q) => q.participant).filter(Boolean);
  const safeIndex = clampIndex(state.currentIndex, participants.length);
  if (safeIndex !== state.currentIndex) {
    await db
      .update(sessionQueueState)
      .set({ currentIndex: safeIndex, updatedAt: new Date() })
      .where(eq(sessionQueueState.sessionId, sessionId));
    state.currentIndex = safeIndex;
  }

  const roundStatus: Record<string, RoundParticipantStatus> = {};
  const participantStats: Record<string, ParticipantTurnStats> = {};
  for (const p of participants) {
    roundStatus[p.id] = "pending";
    participantStats[p.id] = { completedCount: 0, skippedCount: 0, lastAction: null };
  }

  for (const ev of [...allEvents].reverse()) {
    if (!ev.participantId) continue;
    const stat = participantStats[ev.participantId];
    if (ev.eventType === "completed") {
      if (stat) {
        stat.completedCount += 1;
        stat.lastAction = "completed";
      }
      if (ev.roundNumber === state.roundNumber && ev.participantId in roundStatus) {
        roundStatus[ev.participantId] = "completed";
      }
    } else if (ev.eventType === "skipped") {
      if (stat) {
        stat.skippedCount += 1;
        stat.lastAction = "skipped";
      }
      if (ev.roundNumber === state.roundNumber && ev.participantId in roundStatus) {
        roundStatus[ev.participantId] = "skipped";
      }
    }
  }

  const remainingSeconds = computeRemainingSeconds(state);
  return {
    session,
    state: { ...state, remainingSeconds },
    queue: participants,
    current: participants[safeIndex] ?? null,
    upcoming: participants.slice(safeIndex + 1),
    history: allEvents.slice(0, 100),
    roundStatus,
    participantStats,
  };
}

export async function reorderQueue(sessionId: string, participantIds: string[]) {
  const queue = await getQueue(sessionId);
  const current = queue.map((q) => q.participantId);
  const same =
    current.length === participantIds.length &&
    current.every((id) => participantIds.includes(id)) &&
    participantIds.every((id) => current.includes(id));
  if (!same) throw new Error("INVALID_QUEUE");

  const now = new Date();
  for (let i = 0; i < participantIds.length; i++) {
    await db
      .update(sessionParticipants)
      .set({ sortOrder: i })
      .where(and(eq(sessionParticipants.sessionId, sessionId), eq(sessionParticipants.participantId, participantIds[i])));
  }
  await db
    .update(sessionQueueState)
    .set({ updatedAt: now })
    .where(eq(sessionQueueState.sessionId, sessionId));
  return getSessionQueueState(sessionId);
}

export async function setQueueIndex(sessionId: string, nextIndex: number) {
  const queue = await getQueue(sessionId);
  const state = await ensureState(sessionId);
  const index = clampIndex(nextIndex, queue.length);
  await db
    .update(sessionQueueState)
    .set({ currentIndex: index, updatedAt: new Date() })
    .where(eq(sessionQueueState.sessionId, sessionId));
  return { index, state };
}

export async function doneAndStartTimer(sessionId: string) {
  const data = await getSessionQueueState(sessionId);
  if (!data) return null;
  const { state, queue, current, roundStatus } = data;
  if (!current || queue.length === 0) throw new Error("EMPTY_QUEUE");

  const duration = Math.max(1, state.timerDurationSeconds || 300);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + duration * 1000);

  const allRecordedAfterDone = queue.every(
    (p) =>
      p.id === current.id ||
      roundStatus[p.id] === "completed" ||
      roundStatus[p.id] === "skipped",
  );
  const wrapToFirst = allRecordedAfterDone || state.currentIndex + 1 >= queue.length;
  const nextIndex = wrapToFirst ? 0 : state.currentIndex + 1;
  const nextRound = wrapToFirst ? state.roundNumber + 1 : state.roundNumber;

  if (state.timerStatus === "running" || state.timerStatus === "paused") {
    await db
      .update(sessionTurnEvents)
      .set({ timerCompletionStatus: "stopped" })
      .where(
        and(
          eq(sessionTurnEvents.sessionId, sessionId),
          eq(sessionTurnEvents.eventType, "completed"),
          eq(sessionTurnEvents.timerCompletionStatus, "pending"),
        ),
      );
  }

  await db.insert(sessionTurnEvents).values({
    sessionId,
    participantId: current.id,
    queuePosition: state.currentIndex + 1,
    roundNumber: state.roundNumber,
    eventType: "completed",
    timerDurationSeconds: duration,
    timerCompletionStatus: "pending",
  });
  await db
    .update(sessionQueueState)
    .set({
      currentIndex: nextIndex,
      roundNumber: nextRound,
      timerStatus: "running",
      timerStartedAt: now,
      timerExpiresAt: expiresAt,
      timerPausedRemainingSeconds: null,
      timerCompletedAt: null,
      updatedAt: now,
    })
    .where(eq(sessionQueueState.sessionId, sessionId));

  return getSessionQueueState(sessionId);
}

export async function moveQueue(sessionId: string, direction: "next" | "previous" | "skip") {
  const data = await getSessionQueueState(sessionId);
  if (!data) return null;
  const { queue, state, current, roundStatus } = data;
  if (queue.length === 0) throw new Error("EMPTY_QUEUE");

  const len = queue.length;
  const now = new Date();
  let nextIndex = state.currentIndex;
  let nextRound = state.roundNumber;

  if (direction === "next") {
    const allRecordedInRound = queue.every(
      (p) => roundStatus[p.id] === "completed" || roundStatus[p.id] === "skipped",
    );
    if (allRecordedInRound || state.currentIndex + 1 >= len) {
      nextIndex = 0;
      nextRound = state.roundNumber + 1;
    } else {
      nextIndex = state.currentIndex + 1;
    }
  } else if (direction === "skip") {
    const allRecordedAfterSkip = queue.every(
      (p) =>
        (current && p.id === current.id) ||
        roundStatus[p.id] === "completed" ||
        roundStatus[p.id] === "skipped",
    );
    if (allRecordedAfterSkip || state.currentIndex + 1 >= len) {
      nextIndex = 0;
      nextRound = state.roundNumber + 1;
    } else {
      nextIndex = state.currentIndex + 1;
    }
  } else {
    if (state.currentIndex > 0) {
      nextIndex = state.currentIndex - 1;
    } else {
      nextIndex = len - 1;
      nextRound = Math.max(1, state.roundNumber - 1);
    }
  }

  if (direction === "skip" && current) {
    await db.insert(sessionTurnEvents).values({
      sessionId,
      participantId: current.id,
      queuePosition: state.currentIndex + 1,
      roundNumber: state.roundNumber,
      eventType: "skipped",
      timerDurationSeconds: state.timerDurationSeconds,
      timerCompletionStatus: "skipped",
    });
  } else if (direction === "previous" && current) {
    await db.insert(sessionTurnEvents).values({
      sessionId,
      participantId: current.id,
      queuePosition: state.currentIndex + 1,
      roundNumber: state.roundNumber,
      eventType: "previous-turn-correction",
      timerDurationSeconds: state.timerDurationSeconds,
      timerCompletionStatus: "reset",
    });
  }

  if (state.timerStatus === "running" || state.timerStatus === "paused") {
    await db
      .update(sessionTurnEvents)
      .set({ timerCompletionStatus: direction === "previous" ? "reset" : "stopped" })
      .where(
        and(
          eq(sessionTurnEvents.sessionId, sessionId),
          eq(sessionTurnEvents.eventType, "completed"),
          eq(sessionTurnEvents.timerCompletionStatus, "pending"),
        ),
      );
  }

  await db
    .update(sessionQueueState)
    .set({
      currentIndex: nextIndex,
      roundNumber: nextRound,
      // moving manually resets active timer to avoid stale running timer on wrong turn
      timerStatus: "idle",
      timerStartedAt: null,
      timerExpiresAt: null,
      timerPausedRemainingSeconds: null,
      timerCompletedAt: null,
      updatedAt: now,
    })
    .where(eq(sessionQueueState.sessionId, sessionId));
  return getSessionQueueState(sessionId);
}

export async function configureTimer(sessionId: string, durationSeconds: number) {
  const session = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) });
  if (!session) return null;
  await ensureState(sessionId);
  const duration = Math.max(1, Math.min(24 * 60 * 60, Math.floor(durationSeconds)));
  await db
    .update(sessionQueueState)
    .set({
      timerDurationSeconds: duration,
      timerStatus: "idle",
      timerStartedAt: null,
      timerExpiresAt: null,
      timerPausedRemainingSeconds: null,
      timerCompletedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(sessionQueueState.sessionId, sessionId));
  return getSessionQueueState(sessionId);
}

export async function controlTimer(
  sessionId: string,
  action: "start" | "pause" | "resume" | "reset" | "stop-alarm",
) {
  const data = await getSessionQueueState(sessionId);
  if (!data) return null;
  const { state } = data;
  const now = new Date();

  if (action === "start") {
    if (state.timerStatus === "running") return data;
    const duration = Math.max(1, state.timerDurationSeconds || 300);
    await db
      .update(sessionQueueState)
      .set({
        timerStatus: "running",
        timerStartedAt: now,
        timerExpiresAt: new Date(now.getTime() + duration * 1000),
        timerPausedRemainingSeconds: null,
        timerCompletedAt: null,
        updatedAt: now,
      })
      .where(eq(sessionQueueState.sessionId, sessionId));
  }

  if (action === "pause") {
    if (state.timerStatus !== "running") return data;
    const remaining = computeRemainingSeconds(state);
    await db
      .update(sessionQueueState)
      .set({
        timerStatus: "paused",
        timerStartedAt: null,
        timerExpiresAt: null,
        timerPausedRemainingSeconds: remaining,
        updatedAt: now,
      })
      .where(eq(sessionQueueState.sessionId, sessionId));
  }

  if (action === "resume") {
    if (state.timerStatus !== "paused") return data;
    const remaining = Math.max(1, state.timerPausedRemainingSeconds || state.timerDurationSeconds || 1);
    await db
      .update(sessionQueueState)
      .set({
        timerStatus: "running",
        timerStartedAt: now,
        timerExpiresAt: new Date(now.getTime() + remaining * 1000),
        timerPausedRemainingSeconds: null,
        updatedAt: now,
      })
      .where(eq(sessionQueueState.sessionId, sessionId));
  }

  if (action === "reset") {
    await db
      .update(sessionQueueState)
      .set({
        timerStatus: "idle",
        timerStartedAt: null,
        timerExpiresAt: null,
        timerPausedRemainingSeconds: null,
        timerCompletedAt: null,
        updatedAt: now,
      })
      .where(eq(sessionQueueState.sessionId, sessionId));
    await db
      .update(sessionTurnEvents)
      .set({ timerCompletionStatus: "reset" })
      .where(
        and(
          eq(sessionTurnEvents.sessionId, sessionId),
          eq(sessionTurnEvents.eventType, "completed"),
          eq(sessionTurnEvents.timerCompletionStatus, "pending"),
        ),
      );
  }

  if (action === "stop-alarm") {
    if (state.timerStatus === "completed") {
      await db
        .update(sessionQueueState)
        .set({ timerCompletedAt: state.timerCompletedAt ?? now, updatedAt: now })
        .where(eq(sessionQueueState.sessionId, sessionId));
      await db
        .update(sessionTurnEvents)
        .set({ timerCompletionStatus: "completed" })
        .where(
          and(
            eq(sessionTurnEvents.sessionId, sessionId),
            eq(sessionTurnEvents.eventType, "completed"),
            eq(sessionTurnEvents.timerCompletionStatus, "pending"),
          ),
        );
    }
  }

  return getSessionQueueState(sessionId);
}

export async function listTurnHistory(sessionId: string) {
  return db.query.sessionTurnEvents.findMany({
    where: eq(sessionTurnEvents.sessionId, sessionId),
    with: { participant: true },
    orderBy: [desc(sessionTurnEvents.createdAt)],
    limit: 100,
  });
}

export async function markSkippedAsDone(sessionId: string, eventId: string) {
  const data = await getSessionQueueState(sessionId);
  if (!data) return null;
  const ev = await db.query.sessionTurnEvents.findFirst({
    where: and(eq(sessionTurnEvents.id, eventId), eq(sessionTurnEvents.sessionId, sessionId)),
  });
  if (!ev) throw new Error("EVENT_NOT_FOUND");
  if (ev.eventType !== "skipped") throw new Error("EVENT_NOT_SKIPPED");
  if (!ev.participantId) throw new Error("INVALID_EVENT");

  const existingDone = await db.query.sessionTurnEvents.findFirst({
    where: and(
      eq(sessionTurnEvents.sessionId, sessionId),
      eq(sessionTurnEvents.participantId, ev.participantId),
      eq(sessionTurnEvents.roundNumber, ev.roundNumber),
      eq(sessionTurnEvents.eventType, "completed"),
    ),
  });
  if (existingDone) return getSessionQueueState(sessionId);

  await db.insert(sessionTurnEvents).values({
    sessionId,
    participantId: ev.participantId,
    queuePosition: ev.queuePosition,
    roundNumber: ev.roundNumber,
    eventType: "completed",
    timerDurationSeconds: ev.timerDurationSeconds ?? data.state.timerDurationSeconds,
    timerCompletionStatus: "recorded",
  });

  return getSessionQueueState(sessionId);
}

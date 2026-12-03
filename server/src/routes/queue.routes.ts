import { Router } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../lib/async-handler.js";
import { queueReorderSchema, timerConfigSchema, timerControlSchema } from "../lib/validation.js";
import {
  configureTimer,
  controlTimer,
  doneAndStartTimer,
  getSessionQueueState,
  listTurnHistory,
  markSkippedAsDone,
  moveQueue,
  reorderQueue,
} from "../services/queue.service.js";
import { logActivity } from "../services/audit.service.js";
import { db } from "../db/index.js";
import { sessions } from "../db/schema.js";

export const queueRouter = Router({ mergeParams: true });
queueRouter.use(requireAuth);

const uuidSchema = z.string().uuid();

queueRouter.use((req, res, next) => {
  const parsed = uuidSchema.safeParse(req.params.sessionId);
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_SESSION_ID", message: "Invalid session ID" });
  }
  return next();
});

function getSessionId(req: any) {
  return req.params.sessionId as string;
}

queueRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const data = await getSessionQueueState(getSessionId(req));
    if (!data) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
    res.json(data);
  }),
);

queueRouter.get(
  "/history",
  asyncHandler(async (req, res) => {
    const history = await listTurnHistory(getSessionId(req));
    res.json({ history });
  }),
);

queueRouter.post(
  "/history/:eventId/mark-done",
  requireRole("owner", "admin"),
  asyncHandler(async (req, res) => {
    try {
      const eventId = z.string().uuid().parse(req.params.eventId);
      const data = await markSkippedAsDone(getSessionId(req), eventId);
      if (!data) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
      await logActivity({
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.displayName,
        action: "done",
        entityType: "session_queue",
        entityId: getSessionId(req),
        summary: "Marked a skipped record as done drink",
      });
      res.json(data);
    } catch (e: any) {
      if (e?.message === "EVENT_NOT_FOUND") return res.status(404).json({ error: "NOT_FOUND", message: "Turn event not found" });
      if (e?.message === "EVENT_NOT_SKIPPED") return res.status(400).json({ error: "INVALID_EVENT", message: "Only skipped records can be marked as done drink." });
      throw e;
    }
  }),
);

queueRouter.put(
  "/reorder",
  requireRole("owner", "admin"),
  validateBody(queueReorderSchema),
  asyncHandler(async (req, res) => {
    try {
      const data = await reorderQueue(getSessionId(req), (req.body as any).participantIds);
      if (!data) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
      res.json(data);
    } catch (e: any) {
      if (e?.message === "INVALID_QUEUE") {
        return res
          .status(400)
          .json({ error: "INVALID_QUEUE", message: "Queue reorder must include the same participants." });
      }
      throw e;
    }
  }),
);

queueRouter.post(
  "/done",
  requireRole("owner", "admin"),
  asyncHandler(async (req, res) => {
    try {
      const data = await doneAndStartTimer(getSessionId(req));
      if (!data) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
      const recordedParticipant = data.history[0]?.participant?.fullName || "participant";
      await logActivity({
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.displayName,
        action: "done",
        entityType: "session_queue",
        entityId: getSessionId(req),
        summary: `Marked Done Drink for ${recordedParticipant}; now serving ${data.current?.fullName || "next participant"} (Round ${data.state.roundNumber})`,
      });
      res.json(data);
    } catch (e: any) {
      if (e?.message === "EMPTY_QUEUE") {
        return res.status(400).json({ error: "EMPTY_QUEUE", message: "No participants in queue." });
      }
      throw e;
    }
  }),
);

queueRouter.post(
  "/next",
  requireRole("owner", "admin"),
  asyncHandler(async (req, res) => {
    try {
      const data = await moveQueue(getSessionId(req), "next");
      if (!data) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
      res.json(data);
    } catch (e: any) {
      if (e?.message === "EMPTY_QUEUE") {
        return res.status(400).json({ error: "EMPTY_QUEUE", message: "No participants in queue." });
      }
      throw e;
    }
  }),
);

queueRouter.post(
  "/previous",
  requireRole("owner", "admin"),
  asyncHandler(async (req, res) => {
    try {
      const data = await moveQueue(getSessionId(req), "previous");
      if (!data) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
      res.json(data);
    } catch (e: any) {
      if (e?.message === "EMPTY_QUEUE") {
        return res.status(400).json({ error: "EMPTY_QUEUE", message: "No participants in queue." });
      }
      throw e;
    }
  }),
);

queueRouter.post(
  "/skip",
  requireRole("owner", "admin"),
  asyncHandler(async (req, res) => {
    try {
      const data = await moveQueue(getSessionId(req), "skip");
      if (!data) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
      await logActivity({
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.displayName,
        action: "skip",
        entityType: "session_queue",
        entityId: getSessionId(req),
        summary: `Skipped turn in ${data.session.title}`,
      });
      res.json(data);
    } catch (e: any) {
      if (e?.message === "EMPTY_QUEUE") {
        return res.status(400).json({ error: "EMPTY_QUEUE", message: "No participants in queue." });
      }
      throw e;
    }
  }),
);

queueRouter.put(
  "/timer/config",
  requireRole("owner", "admin"),
  validateBody(timerConfigSchema),
  asyncHandler(async (req, res) => {
    const data = await configureTimer(getSessionId(req), (req.body as any).durationSeconds);
    if (!data) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
    res.json(data);
  }),
);

queueRouter.post(
  "/timer/control",
  requireRole("owner", "admin"),
  validateBody(timerControlSchema),
  asyncHandler(async (req, res) => {
    const data = await controlTimer(getSessionId(req), (req.body as any).action);
    if (!data) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
    res.json(data);
  }),
);

queueRouter.post(
  "/complete",
  requireRole("owner", "admin"),
  asyncHandler(async (req, res) => {
    const sessionId = getSessionId(req);
    const data = await getSessionQueueState(sessionId);
    if (!data) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
    await db.update(sessions).set({ status: "completed", updatedAt: new Date() }).where(eq(sessions.id, sessionId));
    await logActivity({
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.displayName,
      action: "complete",
      entityType: "session",
      entityId: sessionId,
      summary: `Marked session ${data.session.title} as completed`,
    });
    const updated = await getSessionQueueState(sessionId);
    res.json(updated);
  }),
);

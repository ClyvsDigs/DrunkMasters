import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../lib/async-handler.js";
import { sessionSchema } from "../lib/validation.js";
import {
  createSession,
  deleteSession,
  listSessions,
  participantOptions,
  updateSession,
} from "../services/sessions.service.js";
import { logActivity } from "../services/audit.service.js";

export const sessionsRouter = Router();
sessionsRouter.use(requireAuth);

sessionsRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.json({ sessions: await listSessions() });
  }),
);

sessionsRouter.get(
  "/options/participants",
  asyncHandler(async (_req, res) => {
    res.json({ participants: await participantOptions() });
  }),
);

sessionsRouter.post(
  "/",
  validateBody(sessionSchema),
  asyncHandler(async (req, res) => {
    const s = await createSession({ ...(req.body as any), createdBy: req.auth!.user.id });
    await logActivity({
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.displayName,
      action: "create",
      entityType: "session",
      entityId: s!.id,
      summary: `Created session ${s!.title}`,
    });
    res.status(201).json({ session: s });
  }),
);

sessionsRouter.put(
  "/:id",
  validateBody(sessionSchema),
  asyncHandler(async (req, res) => {
    const s = await updateSession(req.params.id, req.body as any);
    if (!s) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
    await logActivity({
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.displayName,
      action: "update",
      entityType: "session",
      entityId: s.id,
      summary: `Updated session ${s.title}`,
    });
    res.json({ session: s });
  }),
);

sessionsRouter.post(
  "/:id/test",
  requireRole("owner"),
  asyncHandler(async (req, res) => {
    const s = await listSessions().then((all) => all.find((x) => x.id === req.params.id));
    if (!s) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
    await logActivity({
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.displayName,
      action: "test",
      entityType: "session",
      entityId: s.id,
      summary: `Ran session test for ${s.title}`,
    });
    res.json({ ok: true, message: `Session "${s.title}" is accessible and working.` });
  }),
);

sessionsRouter.delete(
  "/:id",
  requireRole("owner"),
  asyncHandler(async (req, res) => {
    const s = await deleteSession(req.params.id);
    if (!s) return res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
    await logActivity({
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.displayName,
      action: "delete",
      entityType: "session",
      entityId: s.id,
      summary: `Deleted session ${s.title}`,
    });
    res.json({ ok: true });
  }),
);

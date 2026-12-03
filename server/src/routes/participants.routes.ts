import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../lib/async-handler.js";
import { participantSchema } from "../lib/validation.js";
import {
  createParticipant,
  deleteParticipant,
  listParticipants,
  updateParticipant,
} from "../services/participants.service.js";
import { logActivity } from "../services/audit.service.js";

export const participantsRouter = Router();
participantsRouter.use(requireAuth);

participantsRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.json({ participants: await listParticipants() });
  }),
);

participantsRouter.post(
  "/",
  validateBody(participantSchema),
  asyncHandler(async (req, res) => {
    const p = await createParticipant({ ...(req.body as any), createdBy: req.auth!.user.id });
    await logActivity({
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.displayName,
      action: "create",
      entityType: "participant",
      entityId: p.id,
      summary: `Created participant ${p.fullName}`,
    });
    res.status(201).json({ participant: p });
  }),
);

participantsRouter.put(
  "/:id",
  validateBody(participantSchema),
  asyncHandler(async (req, res) => {
    const p = await updateParticipant(req.params.id, req.body as any);
    if (!p) return res.status(404).json({ error: "NOT_FOUND", message: "Participant not found" });
    await logActivity({
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.displayName,
      action: "update",
      entityType: "participant",
      entityId: p.id,
      summary: `Updated participant ${p.fullName}`,
    });
    res.json({ participant: p });
  }),
);

participantsRouter.delete(
  "/:id",
  requireRole("owner"),
  asyncHandler(async (req, res) => {
    const p = await deleteParticipant(req.params.id);
    if (!p) return res.status(404).json({ error: "NOT_FOUND", message: "Participant not found" });
    await logActivity({
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.displayName,
      action: "delete",
      entityType: "participant",
      entityId: p.id,
      summary: `Deleted participant ${p.fullName}`,
    });
    res.json({ ok: true });
  }),
);

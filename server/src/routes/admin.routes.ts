import { Router } from "express";
import { requireOwner } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../lib/async-handler.js";
import { adminStatusSchema, createAdminSchema } from "../lib/validation.js";
import { createAdmin, listAdmins, setAdminActive } from "../services/admin.service.js";
import { sanitizeUser } from "../services/auth.service.js";
import { logActivity } from "../services/audit.service.js";

export const adminRouter = Router();
adminRouter.use(requireOwner);

adminRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const admins = await listAdmins();
    res.json({ admins });
  }),
);

adminRouter.post(
  "/",
  validateBody(createAdminSchema),
  asyncHandler(async (req, res) => {
    const { email, displayName, password } = req.body as { email: string; displayName: string; password: string };
    try {
      const user = await createAdmin({ email, displayName, password });
      await logActivity({
        actorUserId: req.auth!.user.id,
        actorName: req.auth!.user.displayName,
        action: "create",
        entityType: "admin",
        entityId: user.id,
        summary: `Created admin ${user.email}`,
      });
      res.status(201).json({ user: sanitizeUser(user) });
    } catch (err: any) {
      if (err?.message === "EMAIL_IN_USE") {
        return res.status(409).json({ error: "EMAIL_IN_USE", message: "Email is already in use" });
      }
      throw err;
    }
  }),
);

adminRouter.patch(
  "/:id/status",
  validateBody(adminStatusSchema),
  asyncHandler(async (req, res) => {
    const { isActive } = req.body as { isActive: boolean };
    const user = await setAdminActive(req.params.id, isActive);
    if (!user) return res.status(404).json({ error: "NOT_FOUND", message: "Admin not found" });
    await logActivity({
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.displayName,
      action: isActive ? "enable" : "disable",
      entityType: "admin",
      entityId: user.id,
      summary: `${isActive ? "Enabled" : "Disabled"} admin ${user.email}`,
    });
    res.json({ user: sanitizeUser(user) });
  }),
);

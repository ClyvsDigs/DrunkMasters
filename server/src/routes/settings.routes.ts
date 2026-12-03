import { Router } from "express";
import { requireAuth, requireOwner } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../lib/async-handler.js";
import { settingsSchema } from "../lib/validation.js";
import { getSettings, updateSettings } from "../services/settings.service.js";
import { logActivity } from "../services/audit.service.js";
import { env } from "../config/env.js";

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

settingsRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const settings = await getSettings();
    res.json({
      settings,
      security: {
        sessionCookieName: env.SESSION_COOKIE_NAME,
        sessionTtlDays: env.SESSION_TTL_DAYS,
        rememberMeTtlDays: env.REMEMBER_ME_TTL_DAYS,
        passwordResetTtlMinutes: env.PASSWORD_RESET_TTL_MINUTES,
        passwordPolicy: "At least 12 chars with upper, lower, and number",
      },
    });
  }),
);

settingsRouter.put(
  "/",
  requireOwner,
  validateBody(settingsSchema),
  asyncHandler(async (req, res) => {
    const settings = await updateSettings(req.body as any);
    await logActivity({
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.displayName,
      action: "update",
      entityType: "settings",
      entityId: settings.id,
      summary: "Updated system settings",
    });
    res.json({ settings });
  }),
);

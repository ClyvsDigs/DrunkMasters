import { Router } from "express";
import { env } from "../config/env.js";
import { asyncHandler } from "../lib/async-handler.js";
import { clearSessionCookie, setSessionCookie } from "../lib/cookies.js";
import { SmtpError } from "../lib/email.js";
import {
  changeEmailSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  setupOwnerSchema,
  updateProfileSchema,
  verifyEmailChangeSchema,
} from "../lib/validation.js";
import { requireAuth, requireGuest } from "../middleware/auth.js";
import { forgotPasswordRateLimiter, loginRateLimiter } from "../middleware/rate-limit.js";
import { validateBody } from "../middleware/validate.js";
import {
  changePassword,
  createOwnerAccount,
  createPasswordResetToken,
  createSession,
  loginWithPassword,
  requestEmailChange,
  resetPasswordWithToken,
  revokeAllUserSessions,
  revokeSessionByToken,
  sanitizeUser,
  updateProfile,
  verifyEmailChange,
} from "../services/auth.service.js";

export const authRouter = Router();

authRouter.post(
  "/login",
  requireGuest,
  loginRateLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password, rememberMe } = req.body as {
      email: string;
      password: string;
      rememberMe: boolean;
    };
    const result = await loginWithPassword({
      email,
      password,
      rememberMe: !!rememberMe,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    if (!result) {
      return res.status(401).json({ error: "INVALID_CREDENTIALS", message: "Invalid email or password" });
    }
    if ("disabled" in result) {
      return res.status(403).json({ error: "ACCOUNT_DISABLED", message: "This account is disabled. Contact the owner." });
    }
    setSessionCookie(res, result.token, result.maxAgeMs);
    return res.json({ user: sanitizeUser(result.user) });
  }),
);

authRouter.post(
  "/logout",
  requireAuth,
  asyncHandler(async (req, res) => {
    const token = req.auth!.token;
    await revokeSessionByToken(token);
    clearSessionCookie(res);
    return res.json({ ok: true });
  }),
);

authRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    return res.json({ user: req.auth!.user });
  }),
);

authRouter.post(
  "/forgot-password",
  forgotPasswordRateLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const { email } = req.body as { email: string };
    try {
      await createPasswordResetToken(email);
    } catch (err) {
      if (err instanceof SmtpError) {
        return res.status(503).json({
          error: "EMAIL_DELIVERY_FAILED",
          message: "Unable to send password reset email right now. Please contact the administrator.",
        });
      }
      throw err;
    }
    // Always return the same response to avoid account enumeration.
    return res.json({
      ok: true,
      message: "If an account exists for that email, a reset link has been sent.",
    });
  }),
);

authRouter.post(
  "/reset-password",
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const { token, password } = req.body as { token: string; password: string };
    const ok = await resetPasswordWithToken(token, password);
    if (!ok) {
      return res.status(400).json({
        error: "INVALID_OR_EXPIRED_TOKEN",
        message: "This reset link is invalid or has expired.",
      });
    }
    clearSessionCookie(res);
    return res.json({ ok: true });
  }),
);

authRouter.post(
  "/change-password",
  requireAuth,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body as {
      currentPassword: string;
      newPassword: string;
    };
    const result = await changePassword(req.auth!.user.id, currentPassword, newPassword);
    if (!result.ok) {
      if (result.error === "INVALID_PASSWORD") {
        return res.status(400).json({ error: "INVALID_PASSWORD", message: "Current password is incorrect" });
      }
      return res.status(404).json({ error: "NOT_FOUND", message: "User not found" });
    }
    clearSessionCookie(res);
    return res.json({ ok: true, message: "Password changed. Please log in again." });
  }),
);

authRouter.patch(
  "/profile",
  requireAuth,
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const { displayName } = req.body as { displayName: string };
    const user = await updateProfile(req.auth!.user.id, displayName);
    if (!user) return res.status(404).json({ error: "NOT_FOUND", message: "User not found" });
    return res.json({ user: sanitizeUser(user) });
  }),
);

authRouter.post(
  "/change-email",
  requireAuth,
  validateBody(changeEmailSchema),
  asyncHandler(async (req, res) => {
    const { newEmail, currentPassword } = req.body as { newEmail: string; currentPassword: string };
    try {
      const result = await requestEmailChange(req.auth!.user.id, newEmail, currentPassword);
      if (!result.ok) {
        const map: Record<string, [number, string]> = {
          INVALID_PASSWORD: [400, "Current password is incorrect"],
          SAME_EMAIL: [400, "New email must be different from current email"],
          EMAIL_IN_USE: [409, "That email address is already in use"],
          NOT_FOUND: [404, "User not found"],
        };
        const [status, message] = map[result.error] ?? [400, "Unable to change email"];
        return res.status(status).json({ error: result.error, message });
      }
      return res.json({ ok: true, message: "Verification email sent to the new address." });
    } catch (err) {
      if (err instanceof SmtpError) {
        return res.status(503).json({
          error: "EMAIL_DELIVERY_FAILED",
          message: "Unable to send verification email right now. Please contact the administrator.",
        });
      }
      throw err;
    }
  }),
);

authRouter.post(
  "/verify-email-change",
  validateBody(verifyEmailChangeSchema),
  asyncHandler(async (req, res) => {
    const { token } = req.body as { token: string };
    const user = await verifyEmailChange(token);
    if (!user) {
      return res.status(400).json({
        error: "INVALID_OR_EXPIRED_TOKEN",
        message: "This verification link is invalid or has expired.",
      });
    }
    return res.json({ ok: true, user: sanitizeUser(user) });
  }),
);

// Secure owner setup: disabled unless OWNER_SETUP_TOKEN is configured and no owner exists.
authRouter.post(
  "/setup-owner",
  validateBody(setupOwnerSchema),
  asyncHandler(async (req, res) => {
    const { setupToken, email, password, displayName } = req.body as {
      setupToken: string;
      email: string;
      password: string;
      displayName: string;
    };
    if (!env.OWNER_SETUP_TOKEN || setupToken !== env.OWNER_SETUP_TOKEN) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Invalid setup token" });
    }
    try {
      const user = await createOwnerAccount({ email, password, displayName });
      // Auto-login after setup for convenience.
      const session = await createSession({
        userId: user.id,
        rememberMe: false,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      });
      setSessionCookie(res, session.token, session.maxAgeMs);
      return res.status(201).json({ user: sanitizeUser(user) });
    } catch (err: any) {
      if (err?.message === "OWNER_EXISTS") {
        return res.status(409).json({ error: "OWNER_EXISTS", message: "Owner account already exists" });
      }
      if (err?.message === "EMAIL_IN_USE") {
        return res.status(409).json({ error: "EMAIL_IN_USE", message: "Email is already in use" });
      }
      throw err;
    }
  }),
);

// Invalidate all other sessions (utility for account security). Keeps current session by default? No - revoke all.
authRouter.post(
  "/logout-all",
  requireAuth,
  asyncHandler(async (req, res) => {
    await revokeAllUserSessions(req.auth!.user.id);
    clearSessionCookie(res);
    return res.json({ ok: true });
  }),
);

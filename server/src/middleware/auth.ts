import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { clearSessionCookie } from "../lib/cookies.js";
import { getSessionByToken, sanitizeUser, touchSession } from "../services/auth.service.js";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        user: ReturnType<typeof sanitizeUser>;
        sessionId: string;
        token: string;
      };
    }
  }
}

export async function attachAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[env.SESSION_COOKIE_NAME];
    if (!token || typeof token !== "string") return next();
    const session = await getSessionByToken(token);
    if (!session) return next();
    if (!session.user.isActive) {
      clearSessionCookie(res);
      return next();
    }
    req.auth = {
      user: sanitizeUser(session.user),
      sessionId: session.id,
      token,
    };
    // Fire-and-forget touch; don't block request on it.
    touchSession(session.id).catch(() => {});
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.auth) {
    return res.status(401).json({ error: "UNAUTHORIZED", message: "Authentication required" });
  }
  return next();
}

export function requireGuest(req: Request, res: Response, next: NextFunction) {
  if (req.auth) {
    return res.status(409).json({ error: "ALREADY_AUTHENTICATED", message: "Already logged in" });
  }
  return next();
}

export function requireRole(...roles: Array<"owner" | "admin">) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) {
      return res.status(401).json({ error: "UNAUTHORIZED", message: "Authentication required" });
    }
    if (!roles.includes(req.auth.user.role as "owner" | "admin")) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Insufficient permissions" });
    }
    return next();
  };
}

export const requireOwner = requireRole("owner");

export function invalidateAuthCookie(res: Response) {
  clearSessionCookie(res);
}

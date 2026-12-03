import type { CookieOptions, Response } from "express";
import { env, isProd } from "../config/env.js";

const baseCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProd || env.COOKIE_SAME_SITE === "none",
  sameSite: env.COOKIE_SAME_SITE,
  path: "/",
};

export function sessionCookieOptions(maxAgeMs: number): CookieOptions {
  return { ...baseCookieOptions, maxAge: maxAgeMs };
}

export function setSessionCookie(res: Response, token: string, maxAgeMs: number) {
  res.cookie(env.SESSION_COOKIE_NAME, token, sessionCookieOptions(maxAgeMs));
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(env.SESSION_COOKIE_NAME, { ...baseCookieOptions, maxAge: 0 });
}

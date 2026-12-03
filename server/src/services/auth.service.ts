import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "../db/index.js";
import { passwordResetTokens, userSessions, users, type User } from "../db/schema.js";
import { env } from "../config/env.js";
import { generateToken, hashToken } from "../lib/crypto.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { buildPasswordResetEmail, sendMail, verifySmtpConnection } from "../lib/email.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_MIN = 60 * 1000;

export function sanitizeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    isActive: user.isActive,
    emailVerifiedAt: user.emailVerifiedAt,
    pendingEmail: user.pendingEmail,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function findUserByEmail(email: string) {
  return db.query.users.findFirst({ where: eq(users.email, email.toLowerCase()) });
}

export async function findUserById(id: string) {
  return db.query.users.findFirst({ where: eq(users.id, id) });
}

export async function createOwnerAccount(input: {
  email: string;
  password: string;
  displayName: string;
}) {
  const existingOwner = await db.query.users.findFirst({ where: eq(users.role, "owner") });
  if (existingOwner) {
    throw new Error("OWNER_EXISTS");
  }
  const existingEmail = await findUserByEmail(input.email);
  if (existingEmail) {
    throw new Error("EMAIL_IN_USE");
  }
  const passwordHash = await hashPassword(input.password);
  const [user] = await db
    .insert(users)
    .values({
      email: input.email.toLowerCase(),
      passwordHash,
      displayName: input.displayName.trim(),
      role: "owner",
      emailVerifiedAt: new Date(),
    })
    .returning();
  return user;
}

export async function createSession(input: {
  userId: string;
  rememberMe: boolean;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const token = generateToken(32);
  const tokenHash = hashToken(token);
  const ttlDays = input.rememberMe ? env.REMEMBER_ME_TTL_DAYS : env.SESSION_TTL_DAYS;
  const expiresAt = new Date(Date.now() + ttlDays * MS_PER_DAY);
  const [session] = await db
    .insert(userSessions)
    .values({
      userId: input.userId,
      tokenHash,
      rememberMe: input.rememberMe,
      expiresAt,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      lastUsedAt: new Date(),
    })
    .returning();
  return { session, token, maxAgeMs: ttlDays * MS_PER_DAY };
}

export async function getSessionByToken(token: string) {
  const tokenHash = hashToken(token);
  const session = await db.query.userSessions.findFirst({
    where: and(
      eq(userSessions.tokenHash, tokenHash),
      isNull(userSessions.revokedAt),
      gt(userSessions.expiresAt, new Date()),
    ),
    with: { user: true },
  });
  return session ?? null;
}

export async function touchSession(sessionId: string) {
  await db
    .update(userSessions)
    .set({ lastUsedAt: new Date() })
    .where(eq(userSessions.id, sessionId));
}

export async function revokeSessionByToken(token: string) {
  const tokenHash = hashToken(token);
  await db
    .update(userSessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(userSessions.tokenHash, tokenHash), isNull(userSessions.revokedAt)));
}

export async function revokeAllUserSessions(userId: string) {
  await db
    .update(userSessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt)));
}

export async function loginWithPassword(input: {
  email: string;
  password: string;
  rememberMe: boolean;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const user = await findUserByEmail(input.email);
  if (!user) return null;
  const ok = await verifyPassword(user.passwordHash, input.password);
  if (!ok) return null;
  if (!user.isActive) return { disabled: true as const };
  const session = await createSession({
    userId: user.id,
    rememberMe: input.rememberMe,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });
  return { user, ...session };
}

export async function createPasswordResetToken(email: string): Promise<void> {
  // Verify SMTP readiness before checking user existence so SMTP errors cannot enumerate emails.
  await verifySmtpConnection();

  const user = await findUserByEmail(email);
  // Always behave the same to avoid account enumeration.
  if (!user || !user.isActive) return;

  const token = generateToken(32);
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + env.PASSWORD_RESET_TTL_MINUTES * MS_PER_MIN);
  await db.insert(passwordResetTokens).values({
    userId: user.id,
    tokenHash,
    expiresAt,
  });

  const resetUrl = `${env.APP_URL.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(token)}`;
  const mail = buildPasswordResetEmail({
    displayName: user.displayName,
    resetUrl,
    expiresMinutes: env.PASSWORD_RESET_TTL_MINUTES,
  });

  await sendMail({
    to: user.email,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });
}

export async function resetPasswordWithToken(token: string, newPassword: string) {
  const tokenHash = hashToken(token);
  const record = await db.query.passwordResetTokens.findFirst({
    where: and(
      eq(passwordResetTokens.tokenHash, tokenHash),
      isNull(passwordResetTokens.usedAt),
      gt(passwordResetTokens.expiresAt, new Date()),
    ),
  });
  if (!record) return false;
  const passwordHash = await hashPassword(newPassword);
  const now = new Date();
  await db.batch([
    db
      .update(users)
      .set({ passwordHash, updatedAt: now })
      .where(eq(users.id, record.userId)),
    db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(eq(passwordResetTokens.id, record.id)),
    db
      .update(userSessions)
      .set({ revokedAt: now })
      .where(and(eq(userSessions.userId, record.userId), isNull(userSessions.revokedAt))),
  ]);
  return true;
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await findUserById(userId);
  if (!user) return { ok: false as const, error: "NOT_FOUND" };
  const valid = await verifyPassword(user.passwordHash, currentPassword);
  if (!valid) return { ok: false as const, error: "INVALID_PASSWORD" };
  const passwordHash = await hashPassword(newPassword);
  const now = new Date();
  await db.batch([
    db
      .update(users)
      .set({ passwordHash, updatedAt: now })
      .where(eq(users.id, userId)),
    db
      .update(userSessions)
      .set({ revokedAt: now })
      .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt))),
  ]);
  return { ok: true as const };
}

export async function updateProfile(userId: string, displayName: string) {
  const [user] = await db
    .update(users)
    .set({ displayName: displayName.trim(), updatedAt: new Date() })
    .where(eq(users.id, userId))
    .returning();
  return user ?? null;
}

export async function requestEmailChange(userId: string, newEmail: string, currentPassword: string) {
  const user = await findUserById(userId);
  if (!user) return { ok: false as const, error: "NOT_FOUND" };
  const valid = await verifyPassword(user.passwordHash, currentPassword);
  if (!valid) return { ok: false as const, error: "INVALID_PASSWORD" };
  const normalized = newEmail.toLowerCase();
  if (normalized === user.email) return { ok: false as const, error: "SAME_EMAIL" };
  const existing = await findUserByEmail(normalized);
  if (existing) return { ok: false as const, error: "EMAIL_IN_USE" };

  const token = generateToken(32);
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 60 * MS_PER_MIN);
  await db
    .update(users)
    .set({
      pendingEmail: normalized,
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: expiresAt,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));

  const verifyUrl = `${env.APP_URL.replace(/\/$/, "")}/verify-email-change?token=${encodeURIComponent(token)}`;
  await sendMail({
    to: normalized,
    subject: "Verify your new Walang Takas ni Clyvs email",
    text: `Confirm your new email address by opening this link: ${verifyUrl}\n\nThis link expires in 60 minutes.`,
    html: `<p>Confirm your new email address by opening this link:</p><p><a href="${verifyUrl}">Verify email change</a></p><p>This link expires in 60 minutes.</p>`,
  });
  return { ok: true as const };
}

export async function verifyEmailChange(token: string) {
  const tokenHash = hashToken(token);
  const now = new Date();
  const user = await db.query.users.findFirst({
    where: and(
      eq(users.emailVerificationTokenHash, tokenHash),
      gt(users.emailVerificationExpiresAt, now),
    ),
  });
  if (!user || !user.pendingEmail) return null;
  const [updated] = await db
    .update(users)
    .set({
      email: user.pendingEmail,
      pendingEmail: null,
      emailVerificationTokenHash: null,
      emailVerificationExpiresAt: null,
      emailVerifiedAt: now,
      updatedAt: now,
    })
    .where(eq(users.id, user.id))
    .returning();
  return updated ?? null;
}

import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email().max(320);
export const passwordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[a-z]/, "Password must include a lowercase letter")
  .regex(/[A-Z]/, "Password must include an uppercase letter")
  .regex(/[0-9]/, "Password must include a number");

export const displayNameSchema = z.string().trim().min(1).max(120);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required"),
  rememberMe: z.boolean().optional().default(false),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});

export const updateProfileSchema = z.object({
  displayName: displayNameSchema,
});

export const changeEmailSchema = z.object({
  newEmail: emailSchema,
  currentPassword: z.string().min(1),
});

export const verifyEmailChangeSchema = z.object({
  token: z.string().min(1),
});

export const setupOwnerSchema = z.object({
  setupToken: z.string().min(1),
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
});

export const participantSchema = z.object({
  fullName: z.string().trim().min(1).max(160),
  email: emailSchema.optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  status: z.enum(["active", "inactive"]).default("active"),
});

export const sessionSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  scheduledAt: z.string().min(1),
  location: z.string().trim().max(200).optional().or(z.literal("")),
  capacity: z.coerce.number().int().min(1).max(1000).default(20),
  status: z.enum(["scheduled", "completed", "cancelled"]).default("scheduled"),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  participantIds: z.array(z.string().uuid()).optional().default([]),
});

export const settingsSchema = z.object({
  systemName: z.string().trim().min(1).max(160),
  logoLabel: z.string().trim().min(1).max(80),
  contactEmail: emailSchema.optional().or(z.literal("")),
  sessionTimeoutDays: z.coerce.number().int().min(1).max(365),
  rememberMeDays: z.coerce.number().int().min(1).max(365),
  defaultSessionCapacity: z.coerce.number().int().min(1).max(1000),
  reportFooter: z.string().trim().max(240).optional().or(z.literal("")),
});

export const createAdminSchema = z.object({
  email: emailSchema,
  displayName: displayNameSchema,
  password: passwordSchema,
});

export const adminStatusSchema = z.object({
  isActive: z.boolean(),
});

export const queueReorderSchema = z.object({
  participantIds: z.array(z.string().uuid()),
});

export const timerConfigSchema = z.object({
  durationSeconds: z.coerce.number().int().min(1).max(24 * 60 * 60),
});

export const timerControlSchema = z.object({
  action: z.enum(["start", "pause", "resume", "reset", "stop-alarm"]),
});

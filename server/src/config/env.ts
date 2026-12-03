import dotenv from "dotenv";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const __dirname = dirname(fileURLToPath(import.meta.url));
const serverEnvPath = resolve(__dirname, "../../.env");
const cwdEnvPath = resolve(process.cwd(), ".env");

// Prefer server/.env explicitly regardless of process working directory, then cwd .env as fallback.
for (const envPath of [serverEnvPath, cwdEnvPath]) {
  if (existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  CLIENT_ORIGIN: z.string().min(1).default("http://localhost:5173"),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).optional().default("lax"),
  SESSION_COOKIE_NAME: z.string().min(1).default("dm_session"),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(7),
  REMEMBER_ME_TTL_DAYS: z.coerce.number().int().positive().default(30),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(60),
  APP_URL: z.string().url().default("http://localhost:5173"),
  SMTP_HOST: z.string().trim().optional().default(""),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  SMTP_USER: z.string().trim().optional().default(""),
  SMTP_PASS: z.string().trim().optional().default(""),
  SMTP_FROM: z.string().trim().optional().default("Walang Takas ni Clyvs <no-reply@example.com>"),
  OWNER_SETUP_TOKEN: z.string().optional().default(""),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  throw new Error("Invalid environment variables");
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";
export const allowedOrigins = env.CLIENT_ORIGIN.split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

import dotenv from "dotenv";
import { defineConfig } from "drizzle-kit";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

// Load env from server/.env, then repo-root .env as fallback.
for (const p of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../.env")]) {
  if (existsSync(p)) dotenv.config({ path: p, override: false });
}

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required for drizzle config");
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
  strict: true,
  verbose: true,
});

import { desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { hashPassword } from "../lib/password.js";
import { sanitizeUser } from "./auth.service.js";

export async function listAdmins() {
  const rows = await db.query.users.findMany({
    where: eq(users.role, "admin"),
    orderBy: [desc(users.createdAt)],
  });
  return rows.map(sanitizeUser);
}

export async function createAdmin(input: { email: string; displayName: string; password: string }) {
  const email = input.email.toLowerCase();
  const existing = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (existing) throw new Error("EMAIL_IN_USE");
  const passwordHash = await hashPassword(input.password);
  const [user] = await db
    .insert(users)
    .values({
      email,
      displayName: input.displayName.trim(),
      passwordHash,
      role: "admin",
      isActive: true,
      emailVerifiedAt: new Date(),
    })
    .returning();
  return user;
}

export async function setAdminActive(id: string, isActive: boolean) {
  const user = await db.query.users.findFirst({ where: eq(users.id, id) });
  if (!user || user.role !== "admin") return null;
  const [updated] = await db
    .update(users)
    .set({ isActive, updatedAt: new Date() })
    .where(eq(users.id, id))
    .returning();
  return updated ?? null;
}

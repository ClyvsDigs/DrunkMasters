import { desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { participants } from "../db/schema.js";

export async function listParticipants() {
  return db.query.participants.findMany({ orderBy: [desc(participants.createdAt)] });
}

export async function getParticipant(id: string) {
  return db.query.participants.findFirst({ where: eq(participants.id, id) });
}

export async function createParticipant(input: {
  fullName: string;
  email?: string;
  phone?: string;
  notes?: string;
  status: "active" | "inactive";
  createdBy?: string | null;
}) {
  const [row] = await db
    .insert(participants)
    .values({
      fullName: input.fullName.trim(),
      email: input.email?.trim() || null,
      phone: input.phone?.trim() || null,
      notes: input.notes?.trim() || null,
      status: input.status,
      createdBy: input.createdBy ?? null,
    })
    .returning();
  return row;
}

export async function updateParticipant(
  id: string,
  input: { fullName: string; email?: string; phone?: string; notes?: string; status: "active" | "inactive" },
) {
  const [row] = await db
    .update(participants)
    .set({
      fullName: input.fullName.trim(),
      email: input.email?.trim() || null,
      phone: input.phone?.trim() || null,
      notes: input.notes?.trim() || null,
      status: input.status,
      updatedAt: new Date(),
    })
    .where(eq(participants.id, id))
    .returning();
  return row ?? null;
}

export async function deleteParticipant(id: string) {
  const [row] = await db.delete(participants).where(eq(participants.id, id)).returning();
  return row ?? null;
}

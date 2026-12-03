import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { systemSettings } from "../db/schema.js";

const DEFAULTS = {
  systemName: "Walang Takas ni Clyvs",
  logoLabel: "12 Herbs",
  contactEmail: null as string | null,
  sessionTimeoutDays: 7,
  rememberMeDays: 30,
  defaultSessionCapacity: 20,
  reportFooter: null as string | null,
};

export async function getSettings() {
  const existing = await db.query.systemSettings.findFirst();
  if (existing) return existing;
  const [created] = await db.insert(systemSettings).values(DEFAULTS).returning();
  return created;
}

export async function updateSettings(input: {
  systemName: string;
  logoLabel: string;
  contactEmail?: string;
  sessionTimeoutDays: number;
  rememberMeDays: number;
  defaultSessionCapacity: number;
  reportFooter?: string;
}) {
  const current = await getSettings();
  const [updated] = await db
    .update(systemSettings)
    .set({
      systemName: input.systemName.trim(),
      logoLabel: input.logoLabel.trim(),
      contactEmail: input.contactEmail?.trim() || null,
      sessionTimeoutDays: input.sessionTimeoutDays,
      rememberMeDays: input.rememberMeDays,
      defaultSessionCapacity: input.defaultSessionCapacity,
      reportFooter: input.reportFooter?.trim() || null,
      updatedAt: new Date(),
    })
    .where(eq(systemSettings.id, current.id))
    .returning();
  return updated;
}

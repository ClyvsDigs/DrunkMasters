import { db } from "../db/index.js";
import { activityLogs } from "../db/schema.js";

export async function logActivity(input: {
  actorUserId?: string | null;
  actorName?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
}) {
  await db.insert(activityLogs).values({
    actorUserId: input.actorUserId ?? null,
    actorName: input.actorName ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    summary: input.summary,
  });
}

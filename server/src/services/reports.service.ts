import { count, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { activityLogs, participants, sessions, users } from "../db/schema.js";

export async function getReportSummary() {
  const [[u], [a], [p], [s], [upcoming]] = await Promise.all([
    db.select({ value: count() }).from(users),
    db.select({ value: count() }).from(users).where(eq(users.role, "admin")),
    db.select({ value: count() }).from(participants),
    db.select({ value: count() }).from(sessions),
    db.select({ value: count() }).from(sessions).where(eq(sessions.status, "scheduled")),
  ]);

  const recent = await db.query.activityLogs.findMany({
    orderBy: [desc(activityLogs.createdAt)],
    limit: 10,
  });

  return {
    totals: {
      users: u?.value ?? 0,
      admins: a?.value ?? 0,
      participants: p?.value ?? 0,
      sessions: s?.value ?? 0,
      upcomingSessions: upcoming?.value ?? 0,
    },
    recentActivity: recent,
  };
}

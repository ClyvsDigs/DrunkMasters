import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 320 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    displayName: varchar("display_name", { length: 120 }).notNull(),
    role: varchar("role", { length: 32 }).notNull().default("owner"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    pendingEmail: varchar("pending_email", { length: 320 }),
    emailVerificationTokenHash: text("email_verification_token_hash"),
    emailVerificationExpiresAt: timestamp("email_verification_expires_at", {
      withTimezone: true,
    }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    emailUnique: uniqueIndex("users_email_unique").on(table.email),
  }),
);

export const userSessions = pgTable(
  "user_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    rememberMe: boolean("remember_me").notNull().default(false),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    ipAddress: varchar("ip_address", { length: 128 }),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    tokenHashUnique: uniqueIndex("user_sessions_token_hash_unique").on(table.tokenHash),
    userIdIdx: index("user_sessions_user_id_idx").on(table.userId),
    expiresAtIdx: index("user_sessions_expires_at_idx").on(table.expiresAt),
  }),
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    tokenHashUnique: uniqueIndex("password_reset_tokens_token_hash_unique").on(
      table.tokenHash,
    ),
    userIdIdx: index("password_reset_tokens_user_id_idx").on(table.userId),
    expiresAtIdx: index("password_reset_tokens_expires_at_idx").on(table.expiresAt),
  }),
);

export const systemSettings = pgTable("system_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  systemName: varchar("system_name", { length: 160 }).notNull().default("Walang Takas ni Clyvs"),
  logoLabel: varchar("logo_label", { length: 80 }).notNull().default("12 Herbs"),
  contactEmail: varchar("contact_email", { length: 320 }),
  sessionTimeoutDays: integer("session_timeout_days").notNull().default(7),
  rememberMeDays: integer("remember_me_days").notNull().default(30),
  defaultSessionCapacity: integer("default_session_capacity").notNull().default(20),
  reportFooter: varchar("report_footer", { length: 240 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const participants = pgTable(
  "participants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 40 }),
    notes: text("notes"),
    status: varchar("status", { length: 32 }).notNull().default("active"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    createdAtIdx: index("participants_created_at_idx").on(table.createdAt),
    statusIdx: index("participants_status_idx").on(table.status),
  }),
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: varchar("title", { length: 160 }).notNull(),
    description: text("description"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    location: varchar("location", { length: 200 }),
    capacity: integer("capacity").notNull().default(20),
    status: varchar("status", { length: 32 }).notNull().default("scheduled"),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    scheduledAtIdx: index("sessions_scheduled_at_idx").on(table.scheduledAt),
    statusIdx: index("sessions_status_idx").on(table.status),
  }),
);

export const sessionParticipants = pgTable(
  "session_participants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    participantId: uuid("participant_id")
      .notNull()
      .references(() => participants.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    sessionParticipantUnique: uniqueIndex("session_participants_session_participant_unique").on(
      table.sessionId,
      table.participantId,
    ),
    sessionIdIdx: index("session_participants_session_id_idx").on(table.sessionId),
    participantIdIdx: index("session_participants_participant_id_idx").on(table.participantId),
  }),
);

export const sessionQueueState = pgTable("session_queue_state", {
  sessionId: uuid("session_id")
    .primaryKey()
    .references(() => sessions.id, { onDelete: "cascade" }),
  currentIndex: integer("current_index").notNull().default(0),
  roundNumber: integer("round_number").notNull().default(1),
  timerDurationSeconds: integer("timer_duration_seconds").notNull().default(300),
  timerStatus: varchar("timer_status", { length: 32 }).notNull().default("idle"), // idle|running|paused|completed
  timerStartedAt: timestamp("timer_started_at", { withTimezone: true }),
  timerExpiresAt: timestamp("timer_expires_at", { withTimezone: true }),
  timerPausedRemainingSeconds: integer("timer_paused_remaining_seconds"),
  timerCompletedAt: timestamp("timer_completed_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessionTurnEvents = pgTable(
  "session_turn_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    participantId: uuid("participant_id").references(() => participants.id, { onDelete: "set null" }),
    queuePosition: integer("queue_position").notNull(),
    roundNumber: integer("round_number").notNull().default(1),
    eventType: varchar("event_type", { length: 32 }).notNull(), // completed|skipped|previous-turn-correction
    timerDurationSeconds: integer("timer_duration_seconds"),
    timerCompletionStatus: varchar("timer_completion_status", { length: 32 }), // pending|completed|stopped|reset
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    sessionIdx: index("session_turn_events_session_id_idx").on(table.sessionId),
    participantIdx: index("session_turn_events_participant_id_idx").on(table.participantId),
    createdAtIdx: index("session_turn_events_created_at_idx").on(table.createdAt),
  }),
);

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    actorName: varchar("actor_name", { length: 160 }),
    action: varchar("action", { length: 64 }).notNull(),
    entityType: varchar("entity_type", { length: 64 }).notNull(),
    entityId: uuid("entity_id"),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    createdAtIdx: index("activity_logs_created_at_idx").on(table.createdAt),
    entityIdx: index("activity_logs_entity_idx").on(table.entityType, table.entityId),
  }),
);

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(userSessions),
  passwordResetTokens: many(passwordResetTokens),
  createdParticipants: many(participants),
  createdSessions: many(sessions),
  activityLogs: many(activityLogs),
}));

export const userSessionsRelations = relations(userSessions, ({ one }) => ({
  user: one(users, {
    fields: [userSessions.userId],
    references: [users.id],
  }),
}));

export const passwordResetTokensRelations = relations(passwordResetTokens, ({ one }) => ({
  user: one(users, {
    fields: [passwordResetTokens.userId],
    references: [users.id],
  }),
}));

export const participantsRelations = relations(participants, ({ one, many }) => ({
  createdByUser: one(users, { fields: [participants.createdBy], references: [users.id] }),
  sessionParticipants: many(sessionParticipants),
}));

export const sessionsRelations = relations(sessions, ({ one, many }) => ({
  createdByUser: one(users, { fields: [sessions.createdBy], references: [users.id] }),
  sessionParticipants: many(sessionParticipants),
  queueState: one(sessionQueueState, { fields: [sessions.id], references: [sessionQueueState.sessionId] }),
  turnEvents: many(sessionTurnEvents),
}));

export const sessionParticipantsRelations = relations(sessionParticipants, ({ one }) => ({
  session: one(sessions, { fields: [sessionParticipants.sessionId], references: [sessions.id] }),
  participant: one(participants, {
    fields: [sessionParticipants.participantId],
    references: [participants.id],
  }),
}));

export const sessionQueueStateRelations = relations(sessionQueueState, ({ one }) => ({
  session: one(sessions, { fields: [sessionQueueState.sessionId], references: [sessions.id] }),
}));

export const sessionTurnEventsRelations = relations(sessionTurnEvents, ({ one }) => ({
  session: one(sessions, { fields: [sessionTurnEvents.sessionId], references: [sessions.id] }),
  participant: one(participants, { fields: [sessionTurnEvents.participantId], references: [participants.id] }),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  actor: one(users, { fields: [activityLogs.actorUserId], references: [users.id] }),
}));

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type UserSession = typeof userSessions.$inferSelect;
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type Participant = typeof participants.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type SystemSetting = typeof systemSettings.$inferSelect;
export type ActivityLog = typeof activityLogs.$inferSelect;
export type SessionQueueState = typeof sessionQueueState.$inferSelect;
export type SessionTurnEvent = typeof sessionTurnEvents.$inferSelect;

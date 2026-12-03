ALTER TABLE "session_participants" ADD COLUMN IF NOT EXISTS "sort_order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "session_queue_state" (
	"session_id" uuid PRIMARY KEY NOT NULL,
	"current_index" integer DEFAULT 0 NOT NULL,
	"timer_duration_seconds" integer DEFAULT 300 NOT NULL,
	"timer_status" varchar(32) DEFAULT 'idle' NOT NULL,
	"timer_started_at" timestamp with time zone,
	"timer_expires_at" timestamp with time zone,
	"timer_paused_remaining_seconds" integer,
	"timer_completed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "session_turn_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"participant_id" uuid,
	"queue_position" integer NOT NULL,
	"event_type" varchar(32) NOT NULL,
	"timer_duration_seconds" integer,
	"timer_completion_status" varchar(32),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "session_queue_state" ADD CONSTRAINT "session_queue_state_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "session_turn_events" ADD CONSTRAINT "session_turn_events_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "session_turn_events" ADD CONSTRAINT "session_turn_events_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "session_turn_events_session_id_idx" ON "session_turn_events" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "session_turn_events_participant_id_idx" ON "session_turn_events" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "session_turn_events_created_at_idx" ON "session_turn_events" USING btree ("created_at");
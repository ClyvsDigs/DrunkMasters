ALTER TABLE "session_queue_state" ADD COLUMN "round_number" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "session_turn_events" ADD COLUMN "round_number" integer DEFAULT 1 NOT NULL;
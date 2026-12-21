CREATE TYPE "public"."paid_status" AS ENUM('new', 'in_progress', 'sent');--> statement-breakpoint
CREATE TYPE "public"."search_status" AS ENUM('ok', 'error');--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"session_id" text,
	"name" text NOT NULL,
	"props" jsonb
);
--> statement-breakpoint
CREATE TABLE "paid_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"search_id" uuid,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"visit_date" text,
	"notes" text,
	"plan_snapshot" jsonb,
	"status" "paid_status" DEFAULT 'new' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "searches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"parent_search_id" uuid,
	"session_id" text,
	"request" text NOT NULL,
	"location" text NOT NULL,
	"context" jsonb NOT NULL,
	"plan" jsonb,
	"model" text NOT NULL,
	"tool_calls" integer DEFAULT 0 NOT NULL,
	"duration_ms" integer NOT NULL,
	"status" "search_status" NOT NULL,
	"error_code" text,
	"utm" jsonb
);
--> statement-breakpoint
CREATE INDEX "events_created_at_idx" ON "events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "events_name_idx" ON "events" USING btree ("name");--> statement-breakpoint
CREATE INDEX "paid_created_at_idx" ON "paid_requests" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "searches_created_at_idx" ON "searches" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "searches_session_idx" ON "searches" USING btree ("session_id");
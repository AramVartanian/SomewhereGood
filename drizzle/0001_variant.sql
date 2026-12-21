ALTER TABLE "events" ADD COLUMN "variant" text;--> statement-breakpoint
ALTER TABLE "searches" ADD COLUMN "variant" text;--> statement-breakpoint
CREATE INDEX "searches_variant_idx" ON "searches" USING btree ("variant");
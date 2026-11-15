import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const searchStatus = pgEnum("search_status", ["ok", "error"]);
export const paidStatus = pgEnum("paid_status", ["new", "in_progress", "sent"]);

export const searches = pgTable(
  "searches",
  {
    id: uuid("id").primaryKey(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    parentSearchId: uuid("parent_search_id"),
    sessionId: text("session_id"),
    request: text("request").notNull(),
    location: text("location").notNull(),
    context: jsonb("context").notNull(),
    plan: jsonb("plan"),
    model: text("model").notNull(),
    toolCalls: integer("tool_calls").notNull().default(0),
    durationMs: integer("duration_ms").notNull(),
    status: searchStatus("status").notNull(),
    errorCode: text("error_code"),
    utm: jsonb("utm"),
    /** Product version that served the search (Git branch), for A/B comparison. */
    variant: text("variant"),
  },
  (t) => [index("searches_created_at_idx").on(t.createdAt), index("searches_session_idx").on(t.sessionId), index("searches_variant_idx").on(t.variant)],
);

export const paidRequests = pgTable(
  "paid_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    searchId: uuid("search_id"),
    name: text("name").notNull(),
    email: text("email").notNull(),
    visitDate: text("visit_date"),
    notes: text("notes"),
    planSnapshot: jsonb("plan_snapshot"),
    status: paidStatus("status").notNull().default("new"),
  },
  (t) => [index("paid_created_at_idx").on(t.createdAt)],
);

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    sessionId: text("session_id"),
    name: text("name").notNull(),
    props: jsonb("props"),
    variant: text("variant"),
  },
  (t) => [index("events_created_at_idx").on(t.createdAt), index("events_name_idx").on(t.name)],
);

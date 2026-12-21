import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export type Db = NeonHttpDatabase<typeof schema>;

let db: Db | null = null;

/** Returns null when no database is configured (local dev without Neon). */
export function getDb(): Db | null {
  if (db) return db;
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  db = drizzle(neon(url), { schema });
  return db;
}

export function requireDb(): Db {
  const instance = getDb();
  if (!instance) throw new Error("DATABASE_URL is not configured");
  return instance;
}

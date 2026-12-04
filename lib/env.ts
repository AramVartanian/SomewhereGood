import "server-only";
import { z } from "zod";

/**
 * Server-only environment. Read lazily so that pages which do not need a
 * given service (for example the landing page) still render without it.
 */
const serverSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  ANTHROPIC_MODEL: z.string().min(1).default("claude-sonnet-5-5"),
  GOOGLE_MAPS_SERVER_KEY: z.string().min(1),
  DATABASE_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  ADMIN_PASSWORD: z.string().min(8).optional(),
  PLAN_FIXTURES: z.enum(["0", "1"]).default("0"),
  PRACTICE_SITES: z.enum(["0", "1"]).default("0"),
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (cached) return cached;
  // An empty line like `DATABASE_URL=` means "not set", not "invalid".
  const present = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== undefined && v.trim() !== ""));
  const parsed = serverSchema.safeParse(present);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid server environment: ${missing}`);
  }
  cached = parsed.data;
  return cached;
}

/** Recorded plan streams for local browser tests. Never on Vercel production, even when the flag is set by mistake. */
export function isFixtureMode(): boolean {
  return process.env.PLAN_FIXTURES === "1" && process.env.VERCEL_ENV !== "production";
}

/**
 * The practice booking sites and the browser agent that books on them are test
 * tools. They are off unless asked for, and never served from production.
 */
export function practiceSitesEnabled(): boolean {
  return process.env.PRACTICE_SITES === "1" && process.env.VERCEL_ENV !== "production";
}

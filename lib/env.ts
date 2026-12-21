import "server-only";
import { z } from "zod";
import { AI_PROVIDERS, DEFAULT_ANTHROPIC_MODEL, DEFAULT_NEBIUS_BASE_URL, DEFAULT_NEBIUS_MODEL, DEFAULT_OPENAI_BASE_URL, PROVIDER_KEY } from "@/lib/ai/provider";

/**
 * Server-only environment. Read lazily so that pages which do not need a
 * given service (for example the landing page) still render without it.
 */
const serverSchema = z
  .object({
    AI_PROVIDER: z.preprocess((v) => (typeof v === "string" ? v.toLowerCase() : v), z.enum(AI_PROVIDERS)).default("anthropic"),
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    ANTHROPIC_MODEL: z.string().min(1).default(DEFAULT_ANTHROPIC_MODEL),
    NEBIUS_API_KEY: z.string().min(1).optional(),
    NEBIUS_MODEL: z.string().min(1).default(DEFAULT_NEBIUS_MODEL),
    NEBIUS_BASE_URL: z.string().url().default(DEFAULT_NEBIUS_BASE_URL),
    OPENAI_API_KEY: z.string().min(1).optional(),
    /** No default: OpenAI's model names change often, so the model is chosen explicitly. */
    OPENAI_MODEL: z.string().min(1).optional(),
    OPENAI_BASE_URL: z.string().url().default(DEFAULT_OPENAI_BASE_URL),
    GOOGLE_MAPS_SERVER_KEY: z.string().min(1),
    DATABASE_URL: z.string().url().optional(),
    UPSTASH_REDIS_REST_URL: z.string().url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
    ADMIN_PASSWORD: z.string().min(8).optional(),
    PLAN_FIXTURES: z.enum(["0", "1"]).default("0"),
    PRACTICE_SITES: z.enum(["0", "1"]).default("0"),
  })
  // Only the chosen provider's key is required.
  .superRefine((env, ctx) => {
    const key = PROVIDER_KEY[env.AI_PROVIDER];
    if (!env[key]) ctx.addIssue({ code: "custom", path: [key], message: `${key} is needed when AI_PROVIDER is ${env.AI_PROVIDER}` });
    if (env.AI_PROVIDER === "openai" && !env.OPENAI_MODEL) {
      ctx.addIssue({ code: "custom", path: ["OPENAI_MODEL"], message: "OPENAI_MODEL is needed when AI_PROVIDER is openai" });
    }
  });

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | null = null;

/** Parses an environment record. Empty values count as not set. Throws naming the variables that are missing or invalid. */
export function parseServerEnv(raw: Readonly<Record<string, string | undefined>>): ServerEnv {
  // An empty line like `DATABASE_URL=` means "not set", not "invalid".
  const present = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined && v.trim() !== ""));
  const parsed = serverSchema.safeParse(present);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid server environment: ${missing}`);
  }
  return parsed.data;
}

export function serverEnv(): ServerEnv {
  if (cached) return cached;
  cached = parseServerEnv(process.env);
  return cached;
}

/**
 * True off Vercel or on a Vercel development build. Preview deployments often
 * share production keys and anyone with the link can reach them, so test tools
 * stay off there as well as on production.
 */
export function isLocalOnly(vercelEnv: string | undefined = process.env.VERCEL_ENV): boolean {
  return !vercelEnv || vercelEnv === "development";
}

/** Recorded plan streams for local browser tests. Never on a Vercel preview or production, even when the flag is set by mistake. */
export function isFixtureMode(): boolean {
  return process.env.PLAN_FIXTURES === "1" && isLocalOnly();
}

/**
 * The practice booking sites and the browser agent that books on them are test
 * tools. They are off unless asked for, and only ever served locally.
 */
export function practiceSitesEnabled(): boolean {
  return process.env.PRACTICE_SITES === "1" && isLocalOnly();
}

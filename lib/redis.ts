import "server-only";
import { Redis } from "@upstash/redis";

export interface KeyValueStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  /** Removes keys; unknown ones are fine. */
  remove(...keys: string[]): Promise<void>;
  /** Gives an existing key a new lifetime; an unknown one stays unknown. */
  expire(key: string, ttlSeconds: number): Promise<void>;
}

type MemoryData = Map<string, { value: unknown; expiresAt: number }>;
const MEMORY_KEY = Symbol.for("somewhere-good.memory-store");

/**
 * One map per process, kept on globalThis: route handlers can be bundled apart,
 * and a module-level map would then give each of them its own empty store.
 */
function memoryData(): MemoryData {
  const holder = globalThis as typeof globalThis & { [MEMORY_KEY]?: MemoryData };
  holder[MEMORY_KEY] ??= new Map();
  return holder[MEMORY_KEY];
}

/** Local development fallback when Upstash is not configured. */
function memoryStore(): KeyValueStore {
  const data = memoryData();
  return {
    async get<T>(key: string) {
      const hit = data.get(key);
      if (!hit || hit.expiresAt < Date.now()) return null;
      return hit.value as T;
    },
    async set<T>(key: string, value: T, ttlSeconds: number) {
      data.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
    },
    async remove(...keys: string[]) {
      for (const key of keys) data.delete(key);
    },
    async expire(key: string, ttlSeconds: number) {
      const hit = data.get(key);
      if (hit && hit.expiresAt >= Date.now()) data.set(key, { ...hit, expiresAt: Date.now() + ttlSeconds * 1000 });
    },
  };
}

function upstashStore(redis: Redis): KeyValueStore {
  return {
    async get<T>(key: string) {
      return (await redis.get<T>(key)) ?? null;
    },
    async set<T>(key: string, value: T, ttlSeconds: number) {
      await redis.set(key, value, { ex: ttlSeconds });
    },
    async remove(...keys: string[]) {
      if (keys.length > 0) await redis.del(...keys);
    },
    async expire(key: string, ttlSeconds: number) {
      await redis.expire(key, ttlSeconds);
    },
  };
}

let store: KeyValueStore | null = null;
let redisClient: Redis | null = null;

export function getRedis(): Redis | null {
  if (redisClient) return redisClient;
  // The Vercel Marketplace integration names these KV_REST_API_*.
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  redisClient = new Redis({ url, token });
  return redisClient;
}

export function kv(): KeyValueStore {
  if (store) return store;
  const redis = getRedis();
  store = redis ? upstashStore(redis) : memoryStore();
  return store;
}

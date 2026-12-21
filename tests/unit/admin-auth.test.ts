import { describe, expect, it } from "vitest";
import { ADMIN_SESSION_S, createAdminSession, isAdminSession, passwordMatches } from "@/lib/admin-auth";
import type { KeyValueStore } from "@/lib/redis";

const SECRET = "correct horse battery staple";

function fakeStore() {
  const data = new Map<string, unknown>();
  const ttls = new Map<string, number>();
  const store: KeyValueStore = {
    async get<T>(key: string) {
      return (data.get(key) as T) ?? null;
    },
    async set<T>(key: string, value: T, ttlSeconds: number) {
      data.set(key, value);
      ttls.set(key, ttlSeconds);
    },
    async remove(...keys: string[]) {
      for (const key of keys) data.delete(key);
    },
    async expire() {},
  };
  return { store, data, ttls };
}

describe("admin auth", () => {
  it("compares passwords", () => {
    expect(passwordMatches(SECRET, SECRET)).toBe(true);
    expect(passwordMatches("wrong", SECRET)).toBe(false);
    expect(passwordMatches("", SECRET)).toBe(false);
  });

  it("accepts a session it created and keeps it for the session length", async () => {
    const { store, ttls } = fakeStore();
    const token = await createAdminSession(store);
    expect(await isAdminSession(token, store)).toBe(true);
    expect([...ttls.values()]).toEqual([ADMIN_SESSION_S]);
  });

  it("stores only a hash of the token", async () => {
    const { store, data } = fakeStore();
    const token = await createAdminSession(store);
    expect([...data.keys()].some((key) => key.includes(token))).toBe(false);
  });

  it("rejects missing, malformed, unknown and expired tokens", async () => {
    const { store, data } = fakeStore();
    const token = await createAdminSession(store);
    const other = token.endsWith("A") ? `${token.slice(0, -1)}B` : `${token.slice(0, -1)}A`;
    expect(await isAdminSession(undefined, store)).toBe(false);
    expect(await isAdminSession("garbage", store)).toBe(false);
    expect(await isAdminSession(other, store)).toBe(false);
    data.clear();
    expect(await isAdminSession(token, store)).toBe(false);
  });

  it("gives every login a different token", async () => {
    const { store } = fakeStore();
    expect(await createAdminSession(store)).not.toBe(await createAdminSession(store));
  });
});

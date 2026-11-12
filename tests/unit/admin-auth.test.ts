import { describe, expect, it } from "vitest";
import { ADMIN_SESSION_S, createAdminToken, passwordMatches, verifyAdminToken } from "@/lib/admin-auth";

const SECRET = "correct horse battery staple";
const NOW = Date.UTC(2026, 10, 12, 12);

describe("admin auth", () => {
  it("compares passwords", () => {
    expect(passwordMatches(SECRET, SECRET)).toBe(true);
    expect(passwordMatches("wrong", SECRET)).toBe(false);
    expect(passwordMatches("", SECRET)).toBe(false);
  });

  it("accepts a fresh token and rejects expired or tampered ones", () => {
    const token = createAdminToken(SECRET, NOW);
    expect(verifyAdminToken(token, SECRET, NOW)).toBe(true);
    expect(verifyAdminToken(token, SECRET, NOW + (ADMIN_SESSION_S + 1) * 1000)).toBe(false);
    expect(verifyAdminToken(token, "other secret", NOW)).toBe(false);
    const [exp, sig] = token.split(".");
    expect(verifyAdminToken(`${Number(exp) + 9999}.${sig}`, SECRET, NOW)).toBe(false);
    expect(verifyAdminToken(undefined, SECRET, NOW)).toBe(false);
    expect(verifyAdminToken("garbage", SECRET, NOW)).toBe(false);
    expect(verifyAdminToken(token, undefined, NOW)).toBe(false);
  });
});

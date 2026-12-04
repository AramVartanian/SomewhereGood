import { describe, expect, it } from "vitest";
import { contactLabel, formatPhone } from "@/lib/booking/contact";

describe("formatPhone", () => {
  it("groups a Swiss number in international form", () => {
    expect(formatPhone("+41441234567")).toBe("+41 44 123 45 67");
    expect(formatPhone("0041441234567")).toBe("+41 44 123 45 67");
    expect(formatPhone("+41 (0)44 123 45 67")).toBe("+41 44 123 45 67");
    expect(formatPhone("+41-79-123-45-67")).toBe("+41 79 123 45 67");
  });

  it("groups a Swiss national number without changing it", () => {
    expect(formatPhone("0441234567")).toBe("044 123 45 67");
  });

  it("leaves other numbers as given", () => {
    expect(formatPhone("+49 30 1234567")).toBe("+49 30 1234567");
    expect(formatPhone("+4930123")).toBe("+4930123");
    expect(formatPhone("+41123")).toBe("+41123");
  });
});

describe("contactLabel", () => {
  it("reads a tel: link as a readable number", () => {
    expect(contactLabel("tel:+41441234567")).toEqual({ kind: "phone", text: "+41 44 123 45 67" });
    expect(contactLabel("tel:%2B41441234567")).toEqual({ kind: "phone", text: "+41 44 123 45 67" });
  });

  it("reads a mailto: link as the address", () => {
    expect(contactLabel("mailto:hello@restaurant.example")).toEqual({ kind: "email", text: "hello@restaurant.example" });
    expect(contactLabel("mailto:hello@restaurant.example?subject=Hi")).toEqual({ kind: "email", text: "hello@restaurant.example" });
  });

  it("is null for anything else", () => {
    expect(contactLabel("https://example.ch")).toBeNull();
    expect(contactLabel("tel:")).toBeNull();
    expect(contactLabel("mailto:")).toBeNull();
    expect(contactLabel("tel:%E0%A4%A")).toBeNull();
  });
});

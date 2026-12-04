import { describe, expect, it } from "vitest";
import { DEFAULT_FONT, FONT_NAMES, fontChoiceScript, isFontName, isFontSwitchEnabled } from "@/lib/fonts";

describe("isFontName", () => {
  it("accepts the four candidates", () => {
    for (const name of ["inter", "figtree", "instrument", "source"]) expect(isFontName(name)).toBe(true);
    expect(FONT_NAMES).toHaveLength(4);
  });

  it("refuses anything else", () => {
    for (const value of ["", "Figtree", "arial", "inter ", "__proto__", "toString", null, undefined, 3]) expect(isFontName(value)).toBe(false);
  });

  it("defaults to Figtree", () => {
    expect(DEFAULT_FONT).toBe("figtree");
  });
});

describe("isFontSwitchEnabled", () => {
  it("is off on production only", () => {
    expect(isFontSwitchEnabled("production")).toBe(false);
    expect(isFontSwitchEnabled("preview")).toBe(true);
    expect(isFontSwitchEnabled(undefined)).toBe(true);
  });
});

describe("fontChoiceScript", () => {
  it("validates against the same names before setting the attribute", () => {
    const script = fontChoiceScript();
    for (const name of FONT_NAMES) expect(script).toContain(`"${name}"`);
    expect(script).toContain("data-font");
    expect(script).not.toContain("<");
  });

  it("sets a valid choice from the URL and remembers it", () => {
    const store = new Map<string, string>();
    const attrs = new Map<string, string>();
    const run = new Function("window", "document", "localStorage", fontChoiceScript());
    const env = (search: string) => ({ location: { search } });
    const doc = { documentElement: { setAttribute: (k: string, v: string) => attrs.set(k, v) } };
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };

    run(env("?font=source"), doc, storage);
    expect(attrs.get("data-font")).toBe("source");

    attrs.clear();
    run(env(""), doc, storage);
    expect(attrs.get("data-font")).toBe("source");

    attrs.clear();
    run(env("?font=comic"), doc, storage);
    expect(attrs.get("data-font")).toBe("source");
  });
});

import { describe, expect, it } from "vitest";
import { safeHttpUrl } from "@/lib/net/safeUrl";

describe("safeHttpUrl", () => {
  it.each(["https://sushiko.example", "http://example.ch/menu?x=1", "https://maps.google.com/?cid=1"])("keeps the web link %s", (url) => {
    expect(safeHttpUrl(url)).toBe(url);
  });

  it.each(["javascript:alert(1)", "JavaScript:alert(1)", "data:text/html,<b>x</b>", "vbscript:x", "ftp://example.ch", "//example.ch", "not a url", "", " "])(
    "drops %s",
    (url) => {
      expect(safeHttpUrl(url)).toBeNull();
    },
  );

  it("drops missing values", () => {
    expect(safeHttpUrl(null)).toBeNull();
    expect(safeHttpUrl(undefined)).toBeNull();
  });
});

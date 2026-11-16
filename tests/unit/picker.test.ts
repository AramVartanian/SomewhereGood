import { describe, expect, it } from "vitest";
import { groupSizeText, pickAlign } from "@/lib/landing/picker";

describe("groupSizeText", () => {
  it("says not set while no size is set", () => {
    expect(groupSizeText(null)).toEqual({ count: "Not set", unit: "" });
  });

  it("uses the singular for one person", () => {
    expect(groupSizeText(1)).toEqual({ count: "1", unit: "person" });
  });

  it("uses the plural from two upward", () => {
    expect(groupSizeText(2)).toEqual({ count: "2", unit: "people" });
    expect(groupSizeText(12)).toEqual({ count: "12", unit: "people" });
  });
});

describe("pickAlign", () => {
  const box = { left: 100, right: 800 };

  it("keeps the preferred edge when the panel fits", () => {
    expect(pickAlign({ left: 120, right: 220 }, 384, box, "left")).toBe("left");
    expect(pickAlign({ left: 500, right: 600 }, 384, box, "right")).toBe("right");
  });

  it("flips a left-aligned panel to the right edge when it would overflow", () => {
    expect(pickAlign({ left: 600, right: 700 }, 384, box, "left")).toBe("right");
  });

  it("flips a right-aligned panel to the left edge when it would overflow", () => {
    expect(pickAlign({ left: 120, right: 220 }, 384, box, "right")).toBe("left");
  });

  it("keeps the preferred edge when neither side fits", () => {
    expect(pickAlign({ left: 300, right: 400 }, 900, box, "left")).toBe("left");
  });
});

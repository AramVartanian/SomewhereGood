import { describe, expect, it } from "vitest";
import { offerRainSwitch, RAIN_SWITCH } from "@/lib/plan/rain";

const opening = [{ role: "assistant" as const, text: "Cake first, then the view." }];

describe("offerRainSwitch", () => {
  it.each(["rain", "snow", "storm"] as const)("offers the switch for %s", (kind) => {
    expect(offerRainSwitch(kind, false, opening)).toBe(true);
  });

  it.each(["clear", "partly", "cloudy", "wind", null, undefined] as const)("does not offer it for %s", (kind) => {
    expect(offerRainSwitch(kind, false, opening)).toBe(false);
  });

  it("hides it while a refinement runs and once it was used in this chat", () => {
    const used = [...opening, { role: "user" as const, text: RAIN_SWITCH.label }, { role: "assistant" as const, text: "Moved indoors." }];

    expect(offerRainSwitch("rain", true, opening)).toBe(false);
    expect(offerRainSwitch("rain", false, used)).toBe(false);
  });

  it("sends a fixed request without long dashes", () => {
    expect(RAIN_SWITCH.request).toBe("Rain is forecast. Swap outdoor stops for indoor ones nearby and keep the rest.");
    expect(RAIN_SWITCH.request.includes(String.fromCharCode(8212))).toBe(false);
  });
});

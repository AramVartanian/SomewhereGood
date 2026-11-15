import { describe, expect, it } from "vitest";
import { weatherText } from "@/lib/weather/display";
import { forecastForPrompt, parseForecastDays, weatherForPlan, weatherKind } from "@/lib/weather/forecast";

function day(dom: number, dayType: string, dayText: string, dayRain: number, nightType: string, nightText: string, nightRain: number, min: number, max: number) {
  return {
    displayDate: { year: 2026, month: 11, day: dom },
    daytimeForecast: { weatherCondition: { type: dayType, description: { text: dayText, languageCode: "en" } }, precipitation: { probability: { percent: dayRain, type: "RAIN" } } },
    nighttimeForecast: { weatherCondition: { type: nightType, description: { text: nightText, languageCode: "en" } }, precipitation: { probability: { percent: nightRain, type: "RAIN" } } },
    minTemperature: { degrees: min, unit: "CELSIUS" },
    maxTemperature: { degrees: max, unit: "CELSIUS" },
  };
}

// 20 Nov 2026 is a Friday, 21 Nov a Saturday.
const response = {
  forecastDays: [
    day(20, "MOSTLY_CLEAR", "Mostly sunny", 0, "CLOUDY", "Cloudy", 10, 2.4, 8.6),
    day(21, "LIGHT_RAIN", "Light rain", 60, "SNOW_SHOWERS", "Snow showers", 70, -1, 4),
    { displayDate: "broken" },
  ],
};

describe("weatherKind", () => {
  it("maps Google condition types to the kinds the UI draws", () => {
    // Arrange
    const cases: [string, string][] = [
      ["CLEAR", "clear"],
      ["PARTLY_CLOUDY", "partly"],
      ["CLOUDY", "cloudy"],
      ["LIGHT_RAIN_SHOWERS", "rain"],
      ["CHANCE_OF_SNOW_SHOWERS", "snow"],
      ["HAIL", "snow"],
      ["SCATTERED_THUNDERSTORMS", "storm"],
      ["WINDY", "wind"],
    ];
    // Act + Assert
    for (const [type, kind] of cases) expect(weatherKind(type)).toBe(kind);
    expect(weatherKind(undefined)).toBe("cloudy");
  });
});

describe("parseForecastDays", () => {
  it("reads days with weekday, rounded temperatures and both parts, skipping broken ones", () => {
    // Act
    const days = parseForecastDays(response);
    // Assert
    expect(days).toHaveLength(2);
    expect(days[0]).toEqual({
      date: "2026-11-20",
      jsDay: 5,
      day: { condition: "Mostly sunny", kind: "partly", rainPercent: 0 },
      evening: { condition: "Cloudy", kind: "cloudy", rainPercent: 10 },
      minC: 2,
      maxC: 9,
    });
  });

  it("returns an empty list for an error body", () => {
    expect(parseForecastDays({ error: { code: 403 } })).toEqual([]);
    expect(parseForecastDays(null)).toEqual([]);
  });
});

describe("forecastForPrompt", () => {
  it("writes one plain line per day for the model", () => {
    // Act
    const text = forecastForPrompt(parseForecastDays(response));
    // Assert
    expect(text).toContain("- Saturday 21 Nov: daytime Light rain (60% chance of rain), evening Snow showers (70% chance of rain), -1 to 4°C");
    expect(text).not.toMatch(/—/);
  });

  it("is null without a forecast", () => {
    expect(forecastForPrompt([])).toBeNull();
  });
});

describe("weatherForPlan", () => {
  const days = parseForecastDays(response);

  it("picks the plan's weekday and the daytime part for a day plan", () => {
    expect(weatherForPlan(days, "Saturday", "14:00")).toEqual({
      dayName: "Saturday",
      part: "day",
      condition: "Light rain",
      kind: "rain",
      rainPercent: 60,
      minC: -1,
      maxC: 4,
    });
  });

  it("uses the evening forecast when the plan starts at 18:00 or later", () => {
    expect(weatherForPlan(days, "Saturday", "19:30")).toMatchObject({ part: "evening", condition: "Snow showers", kind: "snow" });
  });

  it("is null when the day is beyond the forecast", () => {
    expect(weatherForPlan(days, "Tuesday", null)).toBeNull();
  });
});

describe("weatherText", () => {
  const base = { dayName: "Saturday", part: "day" as const, condition: "Mostly sunny", kind: "partly" as const, rainPercent: 10, minC: 4, maxC: 9 };

  it("shows temperature and condition, leaving out a small rain chance", () => {
    expect(weatherText(base)).toBe("4–9° · Mostly sunny");
  });

  it("adds the rain chance from 20% and marks evening forecasts", () => {
    expect(weatherText({ ...base, part: "evening", condition: "Light rain", rainPercent: 60 })).toBe("4–9° · Evening: Light rain, 60%");
  });
});

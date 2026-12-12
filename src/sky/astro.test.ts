import { describe, expect, it } from "vitest";
import { moonPhase, sunTimes } from "./astro";

const minutes = (d: Date | null, expected: string) => Math.abs((d?.getTime() ?? NaN) - Date.parse(expected)) / 60000;

describe("moonPhase", () => {
  it("knows the full moon of 2024-04-23", () => {
    const m = moonPhase(new Date("2024-04-23T23:49:00Z"));
    expect(m.name).toBe("full");
    expect(Math.abs(m.phase - 0.5)).toBeLessThan(0.03);
    expect(m.illumination).toBeGreaterThan(0.98);
  });

  it("knows the new moon of 2024-04-08", () => {
    const m = moonPhase(new Date("2024-04-08T18:21:00Z"));
    expect(m.name).toBe("new");
    expect(Math.min(m.phase, 1 - m.phase)).toBeLessThan(0.03);
    expect(m.illumination).toBeLessThan(0.02);
  });

  it("names the quarters and in-between phases", () => {
    expect(moonPhase(new Date("2024-04-15T19:13:00Z")).name).toBe("first-quarter");
    expect(moonPhase(new Date("2024-05-01T11:27:00Z")).name).toBe("last-quarter");
    expect(moonPhase(new Date("2024-04-12T12:00:00Z")).name).toBe("waxing-crescent");
    expect(moonPhase(new Date("2024-04-19T12:00:00Z")).name).toBe("waxing-gibbous");
    expect(moonPhase(new Date("2024-04-27T12:00:00Z")).name).toBe("waning-gibbous");
    expect(moonPhase(new Date("2024-05-04T12:00:00Z")).name).toBe("waning-crescent");
  });

  it("works before the epoch: full moon of 1923-01-02", () => {
    const m = moonPhase(new Date("1923-01-02T12:00:00Z"));
    expect(m.phase).toBeGreaterThanOrEqual(0);
    expect(m.phase).toBeLessThan(1);
    expect(m.name).toBe("full");
  });
});

describe("sunTimes", () => {
  it("gives the summer solstice in Trieste", () => {
    const { sunrise, sunset } = sunTimes(new Date("2024-06-21T10:00:00Z"), 45.65, 13.77);
    expect(minutes(sunrise, "2024-06-21T03:13:00Z")).toBeLessThan(10);
    expect(minutes(sunset, "2024-06-21T18:58:00Z")).toBeLessThan(10);
  });

  it("works for a date in 1923", () => {
    // Trieste, 1923-12-21: sunrise about 06:42 UTC, sunset about 15:23 UTC.
    const { sunrise, sunset } = sunTimes(new Date("1923-12-21T00:00:00Z"), 45.65, 13.77);
    expect(minutes(sunrise, "1923-12-21T06:42:00Z")).toBeLessThan(10);
    expect(minutes(sunset, "1923-12-21T15:23:00Z")).toBeLessThan(10);
  });

  it("returns null in polar day and polar night", () => {
    expect(sunTimes(new Date("2024-06-21T00:00:00Z"), 78.2, 15.6)).toEqual({ sunrise: null, sunset: null });
    expect(sunTimes(new Date("2024-12-21T00:00:00Z"), 78.2, 15.6)).toEqual({ sunrise: null, sunset: null });
  });
});

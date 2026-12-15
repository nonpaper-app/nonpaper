import { describe, expect, it } from "vitest";
import { daysLeft, pace, recordDay, shiftDay, streak, writtenOn } from "./goals";

describe("goals", () => {
  it("records one entry a day, from the count at opening", () => {
    expect(recordDay([], "2026-12-15", 100, 100)).toEqual([]);
    let h = recordDay([], "2026-12-15", 100, 130);
    h = recordDay(h, "2026-12-15", 100, 180);
    expect(h).toEqual([{ date: "2026-12-15", start: 100, end: 180 }]);
    // Reopened the same day: the morning's start stays.
    expect(writtenOn(recordDay(h, "2026-12-15", 180, 200), "2026-12-15")).toBe(100);
    expect(recordDay(h, "2026-12-16", 180, 190)).toHaveLength(2);
    expect(writtenOn(shiftDay(recordDay(h, "2026-12-15", 100, 1180), "2026-12-15", 1000), "2026-12-15")).toBe(80);
  });
  it("counts writing days and the pace", () => {
    // 15 December 2026 is a Tuesday.
    expect(daysLeft({ deadline: "2026-12-21" }, "2026-12-15")).toBe(7);
    expect(daysLeft({ deadline: "2026-12-21", days: [1, 2, 3, 4, 5] }, "2026-12-15")).toBe(5);
    expect(daysLeft({ deadline: "2026-12-01" }, "2026-12-15")).toBe(0);
    expect(pace({ words: 1000, deadline: "2026-12-21" }, 300, "2026-12-15")).toBe(100);
    expect(pace({ words: 1000 }, 300, "2026-12-15")).toBeNull();
  });
  it("counts the streak without punishing a day not yet written", () => {
    const h = ["2026-12-12", "2026-12-13", "2026-12-14"].map((date) => ({ date, start: 0, end: 5 }));
    expect(streak(h, "2026-12-15")).toBe(3);
    expect(streak(h, "2026-12-16")).toBe(0);
  });
});

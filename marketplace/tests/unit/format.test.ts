import { describe, expect, it } from "vitest";
import { toCents, timeLeft, dateRange } from "@/lib/format";
import { friendlyError } from "@/lib/errors";

describe("toCents", () => {
  it("reads normal amounts", () => {
    expect(toCents("25000")).toBe(2_500_000);
    expect(toCents("12,000.50")).toBe(1_200_050);
  });
  it("rejects zero, negatives, text and too many decimals", () => {
    for (const bad of ["0", "-5", "abc", "1.234", "", "1e5"]) expect(toCents(bad)).toBeNull();
    expect(toCents(null)).toBeNull();
  });
});

describe("timeLeft and dateRange", () => {
  it("counts down", () => {
    const now = Date.parse("2026-12-28T00:00:00Z");
    expect(timeLeft("2026-12-31T02:00:00Z", now)).toBe("3 days 2 h left");
    expect(timeLeft("2026-12-27T00:00:00Z", now)).toBe("time is up");
  });
  it("handles missing dates", () => {
    expect(dateRange(null, null)).toBe("Flexible dates");
  });
});

describe("friendlyError", () => {
  it("hides raw permission errors", () => {
    expect(friendlyError({ code: "42501", message: "permission denied for table deals" })).toBe("You're not allowed to do that.");
    expect(friendlyError({ code: "42501", message: "Only the buyer can pay." })).toBe("Only the buyer can pay.");
  });
});

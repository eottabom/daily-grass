import { describe, expect, it } from "vitest";
import {
  extractActivityFromDescription,
  normalizeCategory,
  parseDateExpression,
} from "../src/parser/date-parser.js";
import type { ActivityTypeConfig } from "../src/types.js";

describe("date-parser", () => {
  const ref = "2026-12-22";

  it("normalizes categories with multiple spaces", () => {
    expect(normalizeCategory("✈️  어디든 가보자")).toBe("✈️ 어디든 가보자");
  });

  it("parses single Korean date with suffix", () => {
    expect(parseDateExpression("2026년 12월 13일 (1일차)", ref)).toEqual({
      dates: ["2026-12-13"],
    });
  });

  it("parses comma-separated dates inheriting year", () => {
    expect(parseDateExpression("2026년 10월 3일, 10월 4일 (1박 2일)", ref)).toEqual({
      dates: ["2026-10-03", "2026-10-04"],
    });
    expect(parseDateExpression("2026년 5월 2일, 5월 3일 새벽", ref)).toEqual({
      dates: ["2026-05-02", "2026-05-03"],
    });
  });

  it("parses explicit date ranges (inclusive) and ISO dates", () => {
    expect(parseDateExpression("2026년 4월 30일 ~ 5월 3일", ref)).toEqual({
      dates: ["2026-04-30", "2026-05-01", "2026-05-02", "2026-05-03"],
    });
    expect(parseDateExpression("2026-12-15", ref)).toEqual({
      dates: ["2026-12-15"],
    });
  });

  it("validates leap year dates and rejects invalid calendar dates", () => {
    expect(parseDateExpression("2024-02-29", ref)).toEqual({
      dates: ["2024-02-29"],
    });
    expect(parseDateExpression("2026-02-29", ref).error).toBeTruthy();
  });

  it("rejects ambiguous year-end/year-start boundary and future dates", () => {
    expect(parseDateExpression("2025년 12월 30일 ~ 1월 2일", ref).error).toContain("Ambiguous");
    expect(parseDateExpression("2026-12-25", ref).error).toContain("Future date");
  });

  it("returns missing status when memo is truncated or lacks label without guessing", () => {
    const foodType: ActivityTypeConfig = {
      id: "food",
      label: "맛집",
      categories: ["먹는 일상"],
      dateLabels: ["방문일"],
      color: "#F2CB9D",
      enabled: true,
      order: 2,
    };
    const res = extractActivityFromDescription(
      "오늘 진짜 맛있는 국밥을 먹었어요. 2026년 12월 10일에 또 가고 싶네요.",
      foodType,
      ref,
    );
    expect(res.status).toBe("missing");
    expect(res.dates).toEqual([]);
  });
});

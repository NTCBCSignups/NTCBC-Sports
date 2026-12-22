import { describe, expect, it } from "vitest";
import {
  isCompleteDateTime,
  joinDateTime,
  minuteOptions,
  parseDateValue,
  parseTimeValue,
  splitDateTime,
  toDateValue,
  toTimeValue,
} from "@/lib/date-time-input";

describe("date values", () => {
  it("round-trips a date without shifting the day", () => {
    const date = parseDateValue("2026-03-01")!;
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 2, 1]);
    expect(toDateValue(date)).toBe("2026-03-01");
    expect(toDateValue(parseDateValue("2026-12-31")!)).toBe("2026-12-31");
  });

  it("rejects anything that is not a real date", () => {
    expect(parseDateValue("")).toBeUndefined();
    expect(parseDateValue("2026-6-1")).toBeUndefined();
    expect(parseDateValue("2026-02-31")).toBeUndefined();
    expect(parseDateValue("2026-13-01")).toBeUndefined();
  });
});

describe("time values", () => {
  it("reads 24-hour times, with or without seconds", () => {
    expect(parseTimeValue("19:05")).toEqual({ hour: 7, minute: 5, period: "PM" });
    expect(parseTimeValue("19:05:00")).toEqual({ hour: 7, minute: 5, period: "PM" });
    expect(parseTimeValue("00:00")).toEqual({ hour: 12, minute: 0, period: "AM" });
    expect(parseTimeValue("12:30")).toEqual({ hour: 12, minute: 30, period: "PM" });
    expect(parseTimeValue("23:59")).toEqual({ hour: 11, minute: 59, period: "PM" });
  });

  it("rejects anything that is not a time", () => {
    expect(parseTimeValue("")).toBeNull();
    expect(parseTimeValue("24:00")).toBeNull();
    expect(parseTimeValue("10:60")).toBeNull();
    expect(parseTimeValue("7pm")).toBeNull();
  });

  it("writes 24-hour times, including both twelves", () => {
    expect(toTimeValue({ hour: 7, minute: 5, period: "PM" })).toBe("19:05");
    expect(toTimeValue({ hour: 12, minute: 0, period: "AM" })).toBe("00:00");
    expect(toTimeValue({ hour: 12, minute: 0, period: "PM" })).toBe("12:00");
    expect(toTimeValue({ hour: 9, minute: 30, period: "AM" })).toBe("09:30");
  });

  it("round-trips every hour of the day", () => {
    for (let hour = 0; hour < 24; hour++) {
      const value = `${String(hour).padStart(2, "0")}:15`;
      expect(toTimeValue(parseTimeValue(value)!)).toBe(value);
    }
  });

  it("offers five-minute steps and keeps an off-grid minute selectable", () => {
    expect(minuteOptions(undefined)).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
    expect(minuteOptions(30)).toHaveLength(12);
    expect(minuteOptions(59).at(-1)).toBe(59);
    expect(minuteOptions(7).slice(0, 3)).toEqual([0, 5, 7]);
  });
});

describe("date-time values", () => {
  it("splits and joins the two halves", () => {
    expect(splitDateTime("2026-06-01T19:05")).toEqual({ date: "2026-06-01", time: "19:05" });
    expect(splitDateTime("2026-06-01T19:05:00")).toEqual({ date: "2026-06-01", time: "19:05" });
    expect(joinDateTime("2026-06-01", "19:05")).toBe("2026-06-01T19:05");
  });

  it("keeps a half-filled value, and stays empty when nothing is set", () => {
    expect(joinDateTime("2026-06-01", "")).toBe("2026-06-01T");
    expect(splitDateTime("2026-06-01T")).toEqual({ date: "2026-06-01", time: "" });
    expect(joinDateTime("", "19:05")).toBe("T19:05");
    expect(splitDateTime("T19:05")).toEqual({ date: "", time: "19:05" });
    expect(joinDateTime("", "")).toBe("");
    expect(splitDateTime("")).toEqual({ date: "", time: "" });
  });

  it("only calls a value complete when both halves are valid", () => {
    expect(isCompleteDateTime("2026-06-01T19:05")).toBe(true);
    expect(isCompleteDateTime("2026-06-01T")).toBe(false);
    expect(isCompleteDateTime("T19:05")).toBe(false);
    expect(isCompleteDateTime("")).toBe(false);
  });
});

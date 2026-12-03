import { describe, expect, it } from "vitest";
import { isSessionDayAfterStart } from "@/lib/timezone";

describe("isSessionDayAfterStart", () => {
  it.each([
    ["2026-07-18T21:59:59.999Z", false],
    ["2026-07-18T22:00:00.000Z", true],
    ["2026-07-19T03:59:59.999Z", true],
    ["2026-07-19T04:00:00.000Z", false],
    ["2026-07-17T23:00:00.000Z", false],
  ])("returns %s's session-window status as %s", (timestamp, expected) => {
    expect(isSessionDayAfterStart("2026-07-18", "18:00:00", new Date(timestamp))).toBe(expected);
  });
});

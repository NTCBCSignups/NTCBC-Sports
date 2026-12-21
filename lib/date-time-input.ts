/**
 * Conversions between the string values forms store ("YYYY-MM-DD", "HH:mm",
 * "YYYY-MM-DDTHH:mm") and what the date and time pickers work with. Everything
 * is plain wall-clock arithmetic: no time zone is applied.
 */

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-06-01" → a local Date at midnight, or undefined if it is not a date. */
export function parseDateValue(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  const date = new Date(year, month - 1, day);
  // Reject overflow such as Feb 31, which Date would roll into March.
  return date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}

export function toDateValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export type Period = "AM" | "PM";

export interface TimeParts {
  /** 1–12 */
  hour: number;
  /** 0–59 */
  minute: number;
  period: Period;
}

/** "19:05" or "19:05:00" → 7, 5, PM. Null if it is not a time. */
export function parseTimeValue(value: string): TimeParts | null {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!match) return null;
  const hour24 = Number(match[1]);
  const minute = Number(match[2]);
  if (hour24 > 23 || minute > 59) return null;
  return { hour: hour24 % 12 || 12, minute, period: hour24 < 12 ? "AM" : "PM" };
}

/** 7, 5, PM → "19:05" */
export function toTimeValue({ hour, minute, period }: TimeParts): string {
  const hour24 = (hour % 12) + (period === "PM" ? 12 : 0);
  return `${pad(hour24)}:${pad(minute)}`;
}

/** Minute choices in steps, always including the current minute (e.g. 59). */
export function minuteOptions(current: number | undefined, step = 5): number[] {
  const options = Array.from({ length: 60 / step }, (_, i) => i * step);
  if (current !== undefined && !options.includes(current)) options.push(current);
  return options.sort((a, b) => a - b);
}

/** "2026-06-01T19:05" → its date and time halves; either may be empty. */
export function splitDateTime(value: string): { date: string; time: string } {
  const [date = "", time = ""] = value.split("T");
  return { date, time: time.slice(0, 5) };
}

/** Joins the halves back. Empty when both are empty, so "unset" stays falsy. */
export function joinDateTime(date: string, time: string): string {
  return date || time ? `${date}T${time}` : "";
}

/** True for a complete "YYYY-MM-DDTHH:mm" value. */
export function isCompleteDateTime(value: string): boolean {
  const { date, time } = splitDateTime(value);
  return parseDateValue(date) !== undefined && parseTimeValue(time) !== null;
}

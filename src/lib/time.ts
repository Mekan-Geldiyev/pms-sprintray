// Practice-local date/time helpers. The server may run in UTC (e.g. Vercel),
// so every "day" and "9:00 AM" here means the practice's time zone.

import { PRACTICE_TIMEZONE } from "./config";

const partsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: PRACTICE_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(d: Date) {
  const p: Record<string, number> = {};
  for (const { type, value } of partsFmt.formatToParts(d)) {
    if (type !== "literal") p[type] = Number(value);
  }
  return p as { year: number; month: number; day: number; hour: number; minute: number };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" for the practice-local day containing d. */
export function dayKey(d: Date): string {
  const p = parts(d);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Minutes after practice-local midnight. */
export function minuteOfDay(d: Date): number {
  const p = parts(d);
  return p.hour * 60 + p.minute;
}

/** The instant that is `minutes` after practice-local midnight on `key`. */
export function atMinute(key: string, minutes: number): Date {
  const [y, m, d] = key.split("-").map(Number);
  const wanted = Date.UTC(y, m - 1, d, 0, minutes);
  // Guess with UTC, then correct by the zone's offset (twice, for DST edges).
  let t = wanted;
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(t));
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    t += wanted - shown;
  }
  return new Date(t);
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function isDayKey(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
}

const dayFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "long",
  month: "short",
  day: "numeric",
});

/** e.g. "Wednesday, Dec 16" */
export function fmtDay(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return dayFmt.format(new Date(Date.UTC(y, m - 1, d)));
}

/** "9:15 AM" from minutes after midnight. */
export function fmtMinute(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
}

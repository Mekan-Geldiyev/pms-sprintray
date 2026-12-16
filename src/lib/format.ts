import { PRACTICE_TIMEZONE } from "./config";

const timeFmt = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: PRACTICE_TIMEZONE,
});

/** e.g. "2:45 PM" in the practice's time zone. */
export function fmtTime(d: Date): string {
  return timeFmt.format(d);
}

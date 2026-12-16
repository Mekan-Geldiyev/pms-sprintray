// Booking rules for seat appointments. Pure functions (no DB) so they are easy
// to test and to explain.
//
// A seat appointment is valid when:
//   1. the chair exists and the visit fits inside clinic hours,
//   2. the chair has no overlapping appointment,
//   3. it is not in the past, and
//   4. the appliance will be ready (estimated ready time + buffer) before the
//      patient sits down. This is the printer-aware part.

import {
  CHAIRS,
  CLINIC_CLOSE_MIN,
  CLINIC_OPEN_MIN,
  SLOT_SEARCH_DAYS,
  SLOT_STEP_MIN,
} from "./config";
import { addDays, atMinute, dayKey, minuteOfDay } from "./time";

export type BusyBlock = { chair: string; start: Date; end: Date };

export type SlotRequest = {
  chair: string;
  start: Date;
  durationMin: number;
};

export type Slot = { chair: string; start: Date };

const MIN = 60_000;

function overlaps(a0: Date, a1: Date, b0: Date, b1: Date): boolean {
  return a0 < b1 && b0 < a1;
}

/** Why a requested slot is invalid, or null if it's fine. */
export function checkSlot(
  req: SlotRequest,
  busy: BusyBlock[],
  earliest: Date,
): string | null {
  if (!(CHAIRS as readonly string[]).includes(req.chair)) return "Unknown chair.";
  const end = new Date(req.start.getTime() + req.durationMin * MIN);
  const startMin = minuteOfDay(req.start);
  if (startMin < CLINIC_OPEN_MIN || startMin + req.durationMin > CLINIC_CLOSE_MIN) {
    return "That time is outside clinic hours.";
  }
  if (req.start < earliest) {
    return "The appliance won't be ready by then.";
  }
  const clash = busy.find((b) => b.chair === req.chair && overlaps(req.start, end, b.start, b.end));
  if (clash) return `${req.chair} is already booked then.`;
  return null;
}

/**
 * The first valid slot at or after `earliest`, scanning day by day in
 * SLOT_STEP_MIN steps. Prefers `preferredChair` at each time, then the rest
 * in CHAIRS order.
 */
export function findNextSlot(
  durationMin: number,
  busy: BusyBlock[],
  earliest: Date,
  preferredChair?: string,
): Slot | null {
  const chairs = [
    ...(preferredChair && (CHAIRS as readonly string[]).includes(preferredChair) ? [preferredChair] : []),
    ...CHAIRS.filter((c) => c !== preferredChair),
  ];
  const firstDay = dayKey(earliest);

  for (let d = 0; d < SLOT_SEARCH_DAYS; d++) {
    const key = addDays(firstDay, d);
    let startMin = CLINIC_OPEN_MIN;
    if (d === 0) {
      const e = minuteOfDay(earliest);
      startMin = Math.max(startMin, Math.ceil(e / SLOT_STEP_MIN) * SLOT_STEP_MIN);
    }
    for (let m = startMin; m + durationMin <= CLINIC_CLOSE_MIN; m += SLOT_STEP_MIN) {
      const start = atMinute(key, m);
      if (start < earliest) continue;
      for (const chair of chairs) {
        if (!checkSlot({ chair, start, durationMin }, busy, earliest)) return { chair, start };
      }
    }
  }
  return null;
}

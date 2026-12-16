import "server-only";
import { db } from "./db";
import { APPLIANCES, CLINIC_OPEN_MIN, SEAT_BUFFER_MIN, SLOT_SEARCH_DAYS, type ApplianceKey } from "./config";
import { estimateQueue } from "./queue";
import { findNextSlot, type BusyBlock, type Slot } from "./slots";
import { addDays, atMinute, dayKey } from "./time";

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

/** Chair time already booked from now through the search window. */
export async function loadBusy(now: Date, excludeAppointmentId?: string): Promise<BusyBlock[]> {
  const appts = await db.appointment.findMany({
    where: {
      startsAt: { gte: new Date(now.getTime() - DAY), lt: new Date(now.getTime() + (SLOT_SEARCH_DAYS + 1) * DAY) },
      ...(excludeAppointmentId && { id: { not: excludeAppointmentId } }),
    },
    select: { chair: true, startsAt: true, durationMin: true },
  });
  return appts.map((a) => ({
    chair: a.chair,
    start: a.startsAt,
    end: new Date(a.startsAt.getTime() + a.durationMin * MIN),
  }));
}

/** Estimated ready time of every unfinished job, from the shared queue model. */
export async function loadReadyEstimates(now: Date): Promise<Map<string, Date>> {
  const jobs = await db.printJob.findMany({ where: { status: { not: "ready" } } });
  const est = estimateQueue(jobs, now);
  return new Map([...est].map(([id, e]) => [id, e.readyAt]));
}

export type SeatInfo = {
  jobId: string;
  appliance: ApplianceKey;
  durationMin: number;
  /** Estimated time the appliance is ready (null if already ready). */
  readyAt: Date | null;
  /** Earliest the patient may be seated: ready + buffer, never in the past. */
  earliest: Date;
  sameDayEligible: boolean;
};

export function seatInfo(
  job: { id: string; appliance: string; status: string; readyAt: Date | null },
  estimates: Map<string, Date>,
  now: Date,
): SeatInfo | null {
  const appliance = APPLIANCES[job.appliance as ApplianceKey];
  if (!appliance) return null;
  const readyAt = job.status === "ready" ? job.readyAt : (estimates.get(job.id) ?? null);
  let earliest = readyAt ? new Date(readyAt.getTime() + SEAT_BUFFER_MIN * MIN) : now;
  if (earliest < now) earliest = now;
  if (!appliance.sameDayEligible && readyAt) {
    // e.g. dentures: deliver on a later day, never the day they finish printing.
    earliest = atMinute(addDays(dayKey(readyAt), 1), CLINIC_OPEN_MIN);
    if (earliest < now) earliest = now;
  }
  return {
    jobId: job.id,
    appliance: job.appliance as ApplianceKey,
    durationMin: appliance.seatMinutes,
    readyAt,
    earliest,
    sameDayEligible: appliance.sameDayEligible,
  };
}

export function suggestSlot(info: SeatInfo, busy: BusyBlock[], preferredChair?: string): Slot | null {
  return findNextSlot(info.durationMin, busy, info.earliest, preferredChair);
}

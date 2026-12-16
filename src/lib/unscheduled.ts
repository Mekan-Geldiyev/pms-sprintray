import "server-only";
import { db } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import { loadBusy, loadReadyEstimates, seatInfo, suggestSlot, type SeatInfo } from "./booking";
import type { Slot } from "./slots";

// "Unscheduled treatment": accepted printable work with no seat appointment.
// This is the list a front desk (or, later, an after-hours voice agent) works
// through to turn diagnosed treatment into booked visits.

export const UNSCHEDULED_WHERE: Prisma.OpportunityWhereInput = {
  status: "accepted",
  OR: [{ printJob: { is: null } }, { printJob: { appointment: { is: null } } }],
};

export async function countUnscheduled(): Promise<number> {
  return db.opportunity.count({ where: UNSCHEDULED_WHERE });
}

export type UnscheduledRow = {
  opportunityId: string;
  patient: { id: string; firstName: string; lastName: string; phone: string };
  appliance: string;
  reason: string;
  acceptedAt: Date;
  job: { id: string; status: string } | null;
  info: SeatInfo | null;
  earliest: Slot | null;
};

export async function loadUnscheduled(now: Date): Promise<UnscheduledRow[]> {
  const [opps, estimates, busy] = await Promise.all([
    db.opportunity.findMany({
      where: UNSCHEDULED_WHERE,
      include: {
        patient: { select: { id: true, firstName: true, lastName: true, phone: true } },
        printJob: true,
      },
      // Longest-waiting first.
      orderBy: { decidedAt: "asc" },
    }),
    loadReadyEstimates(now),
    loadBusy(now),
  ]);

  // Hand out slots in list order (longest wait first), so each row offers a
  // different slot and the rows together form a workable plan. Booking still
  // re-checks everything, so a stale suggestion can't double-book a chair.
  const planned = [...busy];
  return opps.map((o) => {
    const info = o.printJob ? seatInfo(o.printJob, estimates, now) : null;
    const earliest = info ? suggestSlot(info, planned) : null;
    if (info && earliest) {
      planned.push({
        chair: earliest.chair,
        start: earliest.start,
        end: new Date(earliest.start.getTime() + info.durationMin * 60_000),
      });
    }
    return {
      opportunityId: o.id,
      patient: o.patient,
      appliance: o.appliance,
      reason: o.reason,
      acceptedAt: o.decidedAt ?? o.createdAt,
      job: o.printJob ? { id: o.printJob.id, status: o.printJob.status } : null,
      info,
      earliest,
    };
  });
}

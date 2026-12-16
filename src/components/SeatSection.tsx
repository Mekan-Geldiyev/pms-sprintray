import { cancelAppointment } from "@/app/actions";
import { CHAIRS, CLINIC_CLOSE_MIN, CLINIC_OPEN_MIN, SLOT_STEP_MIN } from "@/lib/config";
import { suggestSlot, type SeatInfo } from "@/lib/booking";
import type { BusyBlock } from "@/lib/slots";
import { fmtTime } from "@/lib/format";
import { dayKey, fmtDay, fmtMinute, minuteOfDay } from "@/lib/time";
import { BookingForm, type SlotOption } from "./BookingForm";

const pad2 = (n: number) => String(n).padStart(2, "0");

const TIME_OPTIONS = Array.from(
  { length: (CLINIC_CLOSE_MIN - CLINIC_OPEN_MIN) / SLOT_STEP_MIN },
  (_, i) => {
    const m = CLINIC_OPEN_MIN + i * SLOT_STEP_MIN;
    return { value: `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`, label: fmtMinute(m) };
  },
);

type Appt = { id: string; chair: string; startsAt: Date; durationMin: number };

export function SeatSection({
  appointment,
  info,
  busy,
  now,
}: {
  appointment: Appt | null;
  info: SeatInfo;
  busy: BusyBlock[];
  now: Date;
}) {
  if (appointment) {
    // The queue can slip after booking; flag the visit if the appliance won't make it.
    const atRisk = appointment.startsAt < info.earliest && appointment.startsAt > now;
    return (
      <div
        className={`mt-3 flex flex-wrap items-center gap-2 rounded-md border p-3 text-sm ${
          atRisk ? "border-red-300 bg-red-50" : "border-green-200 bg-green-50"
        }`}
      >
        <span className="font-medium">Seat appointment:</span>
        <span>
          {fmtDay(dayKey(appointment.startsAt))}, {fmtTime(appointment.startsAt)} · {appointment.chair} ·{" "}
          {appointment.durationMin} min
        </span>
        {atRisk && (
          <span className="text-red-800">
            At risk: appliance now estimated ready {info.readyAt ? fmtTime(info.readyAt) : "later"}.
          </span>
        )}
        <form action={cancelAppointment.bind(null, appointment.id)} className="ml-auto">
          <button className="text-xs text-blue-700 hover:underline">Cancel appointment</button>
        </form>
      </div>
    );
  }

  const s = suggestSlot(info, busy);
  const earliest: SlotOption | null = s
    ? {
        chair: s.chair,
        date: dayKey(s.start),
        time: `${pad2(Math.floor(minuteOfDay(s.start) / 60))}:${pad2(minuteOfDay(s.start) % 60)}`,
        label: `${s.chair}, ${dayKey(s.start) === dayKey(now) ? "today" : fmtDay(dayKey(s.start))} ${fmtTime(s.start)}`,
      }
    : null;

  const readyText = info.readyAt
    ? info.readyAt <= now
      ? "The appliance is ready."
      : `Estimated ready ${dayKey(info.readyAt) === dayKey(now) ? "" : fmtDay(dayKey(info.readyAt)) + " "}${fmtTime(info.readyAt)}.`
    : "The appliance is ready.";
  const note = `${readyText} ${
    info.sameDayEligible ? "Only times after that (plus a short buffer) are offered." : "Not seated on the day it prints."
  } Visit: ${info.durationMin} min.`;

  return (
    <BookingForm jobId={info.jobId} chairs={CHAIRS} times={TIME_OPTIONS} earliest={earliest} earliestNote={note} />
  );
}

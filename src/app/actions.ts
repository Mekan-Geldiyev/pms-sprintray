"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { extractOpportunities } from "@/lib/extract";
import { APPLIANCES, EXTRACTION_HOURLY_LIMIT, type ApplianceKey } from "@/lib/config";
import { seedDemo } from "@/lib/demo-seed";
import { NEXT_STATUS } from "@/lib/queue";
import { loadBusy, loadReadyEstimates, seatInfo, suggestSlot } from "@/lib/booking";
import { checkSlot } from "@/lib/slots";
import { atMinute, dayKey, fmtDay, isDayKey, minuteOfDay } from "@/lib/time";
import { fmtTime } from "@/lib/format";

// NOTE: no auth in this demo (out of scope per CLAUDE.md). A real PMS would
// check the user's session and practice membership in every action.

export type AnalyzeNoteState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "done"; found: number; droppedUnquoted: number };

const MAX_NOTE_CHARS = 8000;

/** Null if another extraction is allowed right now, else a message. */
async function extractionLimitReached(): Promise<string | null> {
  const recent = await db.clinicalNote.count({
    where: { extractedAt: { gte: new Date(Date.now() - 60 * 60_000) } },
  });
  return recent >= EXTRACTION_HOURLY_LIMIT
    ? `Demo limit reached (${EXTRACTION_HOURLY_LIMIT} extractions per hour). Try again later.`
    : null;
}

export async function analyzeNote(
  patientId: string,
  _prev: AnalyzeNoteState,
  formData: FormData,
): Promise<AnalyzeNoteState> {
  const body = String(formData.get("note") ?? "").trim();
  if (!body) return { status: "error", message: "Paste a clinical note first." };
  if (body.length > MAX_NOTE_CHARS) {
    return { status: "error", message: `Note is too long (max ${MAX_NOTE_CHARS} characters).` };
  }

  const patient = await db.patient.findUnique({ where: { id: patientId }, select: { id: true } });
  if (!patient) return { status: "error", message: "Patient not found." };

  // Save the note first so it is kept even if extraction fails.
  const note = await db.clinicalNote.create({ data: { patientId, body } });

  const limited = await extractionLimitReached();
  if (limited) {
    revalidatePath(`/patients/${patientId}`);
    return { status: "error", message: `Note saved, but not analyzed. ${limited}` };
  }

  const result = await extractOpportunities(body);
  if (!result.ok) {
    revalidatePath(`/patients/${patientId}`);
    return { status: "error", message: `Note saved, but extraction failed: ${result.error}` };
  }

  await db.$transaction([
    ...result.opportunities.map((o) =>
      db.opportunity.create({
        data: {
          patientId,
          noteId: note.id,
          appliance: o.appliance,
          reason: o.reason,
          confidence: o.confidence,
          sourceQuote: o.sourceQuote,
        },
      }),
    ),
    db.clinicalNote.update({ where: { id: note.id }, data: { extractedAt: new Date() } }),
  ]);

  revalidatePath(`/patients/${patientId}`);
  revalidatePath("/");
  return { status: "done", found: result.opportunities.length, droppedUnquoted: result.droppedUnquoted };
}

/** Re-run extraction on a note already in the chart (e.g. seeded notes). */
export async function reanalyzeNote(noteId: string): Promise<{ error?: string }> {
  const note = await db.clinicalNote.findUnique({ where: { id: noteId } });
  if (!note) return { error: "Note not found." };

  const limited = await extractionLimitReached();
  if (limited) return { error: limited };

  const result = await extractOpportunities(note.body);
  if (!result.ok) return { error: result.error };

  // Replace undecided suggestions; keep what the clinician already accepted or dismissed.
  const decided = await db.opportunity.findMany({
    where: { noteId, status: { not: "pending" } },
    select: { appliance: true },
  });
  const decidedKeys = new Set(decided.map((d) => d.appliance));

  await db.$transaction([
    db.opportunity.deleteMany({ where: { noteId, status: "pending" } }),
    ...result.opportunities
      .filter((o) => !decidedKeys.has(o.appliance))
      .map((o) =>
        db.opportunity.create({
          data: {
            patientId: note.patientId,
            noteId,
            appliance: o.appliance,
            reason: o.reason,
            confidence: o.confidence,
            sourceQuote: o.sourceQuote,
          },
        }),
      ),
    db.clinicalNote.update({ where: { id: noteId }, data: { extractedAt: new Date() } }),
  ]);

  revalidatePath(`/patients/${note.patientId}`);
  revalidatePath("/");
  return {};
}

export async function decideOpportunity(
  opportunityId: string,
  decision: "accepted" | "dismissed" | "pending",
): Promise<void> {
  if (!["accepted", "dismissed", "pending"].includes(decision)) return;

  const opp = await db.opportunity.findUnique({
    where: { id: opportunityId },
    include: { printJob: true },
  });
  if (!opp) return;

  // Once printing has started the appliance exists; undoing would orphan it.
  if (opp.printJob && opp.printJob.status !== "queued") return;

  const ops = [];
  if (decision === "accepted" && !opp.printJob) {
    const appliance = APPLIANCES[opp.appliance as ApplianceKey];
    if (!appliance) return;
    ops.push(
      db.printJob.create({
        data: {
          opportunityId: opp.id,
          patientId: opp.patientId,
          appliance: opp.appliance,
          printMinutes: appliance.printMinutes,
          postMinutes: appliance.postMinutes,
        },
      }),
    );
  } else if (decision !== "accepted" && opp.printJob) {
    ops.push(db.printJob.delete({ where: { id: opp.printJob.id } }));
  }
  ops.push(
    db.opportunity.update({
      where: { id: opportunityId },
      data: { status: decision, decidedAt: decision === "pending" ? null : new Date() },
    }),
  );
  await db.$transaction(ops);

  revalidatePath(`/patients/${opp.patientId}`);
  revalidatePath("/");
  revalidatePath("/print-queue");
  revalidatePath("/schedule");
  revalidatePath("/unscheduled");
}

/** Move a print job to its next stage: queued -> printing -> wash & cure -> ready. */
export async function advancePrintJob(jobId: string): Promise<void> {
  const job = await db.printJob.findUnique({ where: { id: jobId } });
  if (!job) return;
  const next = NEXT_STATUS[job.status];
  if (!next) return;

  const now = new Date();
  if (next === "printing") {
    // One printer: don't start a second job while another is on the build plate.
    const busy = await db.printJob.count({ where: { status: "printing" } });
    if (busy > 0) return;
  }
  await db.printJob.update({
    where: { id: jobId },
    data: {
      status: next,
      ...(next === "printing" && { startedAt: now }),
      ...(next === "post_processing" && { printDoneAt: now }),
      ...(next === "ready" && { readyAt: now }),
    },
  });

  revalidatePath("/print-queue");
  revalidatePath("/schedule");
  revalidatePath("/unscheduled");
  revalidatePath(`/patients/${job.patientId}`);
}

export type BookState =
  | { status: "idle" }
  | { status: "booked"; when: string }
  | {
      status: "rejected";
      message: string;
      suggestion: { chair: string; date: string; time: string; label: string } | null;
    };

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * Book the visit that seats a printed appliance. Rejects any slot the printer
 * can't make (or that clashes / is outside hours) and offers the next valid one.
 */
export async function bookSeatAppointment(
  jobId: string,
  _prev: BookState,
  formData: FormData,
): Promise<BookState> {
  const chair = String(formData.get("chair") ?? "");
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "");
  const tm = /^(\d{2}):(\d{2})$/.exec(time);
  if (!isDayKey(date) || !tm) {
    return { status: "rejected", message: "Pick a date and time.", suggestion: null };
  }

  const job = await db.printJob.findUnique({ where: { id: jobId }, include: { appointment: true } });
  if (!job) return { status: "rejected", message: "Print job not found.", suggestion: null };
  if (job.appointment) return { status: "rejected", message: "Already booked.", suggestion: null };

  const now = new Date();
  const [busy, estimates] = await Promise.all([loadBusy(now), loadReadyEstimates(now)]);
  const info = seatInfo(job, estimates, now);
  if (!info) return { status: "rejected", message: "Unknown appliance.", suggestion: null };

  const start = atMinute(date, Number(tm[1]) * 60 + Number(tm[2]));
  const problem = checkSlot({ chair, start, durationMin: info.durationMin }, busy, info.earliest);
  if (problem) {
    const s = suggestSlot(info, busy, chair);
    return {
      status: "rejected",
      message: problem,
      suggestion: s
        ? {
            chair: s.chair,
            date: dayKey(s.start),
            time: `${pad2(Math.floor(minuteOfDay(s.start) / 60))}:${pad2(minuteOfDay(s.start) % 60)}`,
            label: `${s.chair}, ${dayKey(s.start) === dayKey(now) ? "today" : fmtDay(dayKey(s.start))} ${fmtTime(s.start)}`,
          }
        : null,
    };
  }

  const label = job.appliance.replace(/_/g, " ");
  await db.appointment.create({
    data: {
      patientId: job.patientId,
      chair,
      startsAt: start,
      durationMin: info.durationMin,
      title: `Seat ${label}`,
      printJobId: job.id,
    },
  });

  revalidatePath(`/patients/${job.patientId}`);
  revalidatePath("/schedule");
  revalidatePath("/unscheduled");
  revalidatePath("/");
  return { status: "booked", when: start.toISOString() };
}

export async function cancelAppointment(appointmentId: string): Promise<void> {
  const appt = await db.appointment.findUnique({ where: { id: appointmentId } });
  if (!appt) return;
  await db.appointment.delete({ where: { id: appointmentId } });
  revalidatePath(`/patients/${appt.patientId}`);
  revalidatePath("/schedule");
  revalidatePath("/unscheduled");
  revalidatePath("/");
}

/** Wipe everything and reload the synthetic demo practice for today. */
export async function resetDemo(): Promise<void> {
  await seedDemo(db);
  revalidatePath("/", "layout");
}

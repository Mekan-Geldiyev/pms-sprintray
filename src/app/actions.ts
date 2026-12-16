"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { extractOpportunities } from "@/lib/extract";

// NOTE: no auth in this demo (out of scope per CLAUDE.md). A real PMS would
// check the user's session and practice membership in every action.

export type AnalyzeNoteState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "done"; found: number; droppedUnquoted: number };

const MAX_NOTE_CHARS = 8000;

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
  const opp = await db.opportunity.update({
    where: { id: opportunityId },
    data: { status: decision, decidedAt: decision === "pending" ? null : new Date() },
  });
  revalidatePath(`/patients/${opp.patientId}`);
  revalidatePath("/");
}

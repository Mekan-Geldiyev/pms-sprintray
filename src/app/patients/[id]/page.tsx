import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { MIN_CONFIDENCE_TO_SHOW } from "@/lib/config";
import { NoteBox } from "@/components/NoteBox";
import { OpportunityCard } from "@/components/OpportunityCard";
import { ReanalyzeButton } from "@/components/ReanalyzeButton";
import { SeatSection } from "@/components/SeatSection";
import { loadBusy, loadReadyEstimates, seatInfo } from "@/lib/booking";

// Note extraction calls the Claude API from a Server Action on this page.
export const maxDuration = 60;

export default function PatientPage({ params }: PageProps<"/patients/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/" className="text-sm text-blue-700 hover:underline">
        ← All patients
      </Link>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading chart…</p>}>
        <PatientChart params={params} />
      </Suspense>
    </div>
  );
}

function age(dob: Date): number {
  const now = new Date();
  let a = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) a--;
  return a;
}

async function PatientChart({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const patient = await db.patient.findUnique({
    where: { id },
    include: {
      notes: {
        orderBy: { createdAt: "desc" },
        include: {
          opportunities: {
            orderBy: { confidence: "desc" },
            include: { printJob: { include: { appointment: true } } },
          },
        },
      },
    },
  });
  if (!patient) notFound();

  // Ready-time estimates depend on everything else in the printer queue,
  // and free slots on everyone else's appointments.
  const now = new Date();
  const [estimates, busy] = await Promise.all([loadReadyEstimates(now), loadBusy(now)]);

  const allOpps = patient.notes.flatMap((n) => n.opportunities);
  const toReview = allOpps.filter((o) => o.status === "pending" && o.confidence >= MIN_CONFIDENCE_TO_SHOW);
  const accepted = allOpps.filter((o) => o.status === "accepted");

  return (
    <div className="space-y-8">
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          {patient.firstName} {patient.lastName}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          DOB {patient.dateOfBirth.toISOString().slice(0, 10)} (age {age(patient.dateOfBirth)}) · {patient.phone}
        </p>
        <p className="mt-3 text-sm">{patient.chartSummary}</p>
      </section>

      <NoteBox patientId={patient.id} />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          Printable opportunities to review <span className="text-slate-400">({toReview.length})</span>
        </h2>
        {toReview.length === 0 ? (
          <p className="text-sm text-slate-600">Nothing to review. Add a note, or run extraction on a note below.</p>
        ) : (
          <div className="grid gap-3">
            {toReview.map((o) => (
              <OpportunityCard key={o.id} opp={o} />
            ))}
          </div>
        )}
      </section>

      {accepted.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">
            Accepted <span className="text-slate-400">({accepted.length})</span>
          </h2>
          <p className="text-sm text-slate-600">
            Each accepted item is a job in the{" "}
            <Link href="/print-queue" className="text-blue-700 hover:underline">
              print queue
            </Link>
            . Book the seat visit here; only slots the printer can make are accepted. See the{" "}
            <Link href="/schedule" className="text-blue-700 hover:underline">
              day schedule
            </Link>
            .
          </p>
          <div className="grid gap-3">
            {accepted.map((o) => {
              const job = o.printJob;
              const info = job ? seatInfo(job, estimates, now) : null;
              return (
                <OpportunityCard
                  key={o.id}
                  opp={o}
                  job={
                    job
                      ? { status: job.status, readyAt: job.readyAt ?? estimates.get(job.id) ?? null }
                      : undefined
                  }
                >
                  {job && info && (
                    <SeatSection appointment={job.appointment} info={info} busy={busy} now={now} />
                  )}
                </OpportunityCard>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Clinical notes</h2>
        {patient.notes.length === 0 && <p className="text-sm text-slate-600">No notes yet.</p>}
        {patient.notes.map((n) => {
          const dismissed = n.opportunities.filter((o) => o.status === "dismissed").length;
          return (
            <article key={n.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>{n.createdAt.toISOString().slice(0, 10)}</span>
                <span>· {n.author}</span>
                <span className="ml-auto">
                  {n.extractedAt ? (
                    <>
                      {n.opportunities.length} found{dismissed > 0 && `, ${dismissed} dismissed`} ·{" "}
                      <ReanalyzeButton noteId={n.id} label="Re-run" />
                    </>
                  ) : (
                    <ReanalyzeButton noteId={n.id} label="Find printable treatment" />
                  )}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{n.body}</p>
            </article>
          );
        })}
      </section>
    </div>
  );
}

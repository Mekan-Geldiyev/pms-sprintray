import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { APPLIANCES, MIN_CONFIDENCE_TO_SHOW, type ApplianceKey } from "@/lib/config";
import { loadUnscheduled } from "@/lib/unscheduled";
import { fmtTime } from "@/lib/format";
import { dayKey, fmtDay, minuteOfDay } from "@/lib/time";
import { StatusBadge } from "@/components/StatusBadge";
import { QuickBookButton } from "@/components/QuickBookButton";

const pad2 = (n: number) => String(n).padStart(2, "0");
const DAY_MS = 24 * 60 * 60_000;

export default function UnscheduledPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Unscheduled treatment</h1>
        <p className="mt-1 text-sm text-slate-600">
          Accepted printable work with no seat appointment, longest waiting first. Each row offers the
          earliest slot the printer and the chairs can both make.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}>
        <List />
      </Suspense>
    </div>
  );
}

function waited(from: Date, now: Date): string {
  const days = Math.floor((now.getTime() - from.getTime()) / DAY_MS);
  if (days <= 0) return "today";
  return days === 1 ? "1 day" : `${days} days`;
}

async function List() {
  await connection();
  const now = new Date();
  const [rows, toReview] = await Promise.all([
    loadUnscheduled(now),
    db.opportunity.count({ where: { status: "pending", confidence: { gte: MIN_CONFIDENCE_TO_SHOW } } }),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-6 rounded-lg border border-slate-200 bg-white p-4 text-sm">
        <Stat label="Unscheduled" value={String(rows.length)} />
        <Stat label="Longest wait" value={rows.length ? waited(rows[0].acceptedAt, now) : "—"} />
        <Stat label="Still to review" value={String(toReview)} hint="found in notes, not yet accepted" />
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-slate-600">
          Nothing unscheduled. Accept an opportunity on a{" "}
          <Link href="/" className="text-blue-700 hover:underline">
            patient page
          </Link>{" "}
          and it shows up here until its seat visit is booked.
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Patient</th>
                <th className="px-4 py-2 font-medium">Treatment</th>
                <th className="px-4 py-2 font-medium">Waiting</th>
                <th className="px-4 py-2 font-medium">Print</th>
                <th className="px-4 py-2 font-medium">Earliest valid slot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const label = APPLIANCES[r.appliance as ApplianceKey]?.label ?? r.appliance;
                const e = r.earliest;
                return (
                  <tr key={r.opportunityId} className="align-top">
                    <td className="px-4 py-3">
                      <Link href={`/patients/${r.patient.id}`} className="font-medium text-blue-700 hover:underline">
                        {r.patient.lastName}, {r.patient.firstName}
                      </Link>
                      <div className="text-xs text-slate-500">{r.patient.phone}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{label}</div>
                      <div className="max-w-xs text-xs text-slate-500">{r.reason}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{waited(r.acceptedAt, now)}</td>
                    <td className="px-4 py-3">
                      {r.job ? (
                        <>
                          <StatusBadge status={r.job.status} />
                          {r.info?.readyAt && r.job.status !== "ready" && (
                            <div className="mt-1 text-xs text-slate-500">ready ~{fmtTime(r.info.readyAt)}</div>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-slate-500">no print job</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {r.job && e ? (
                        <div className="space-y-1">
                          <div>
                            {dayKey(e.start) === dayKey(now) ? "Today" : fmtDay(dayKey(e.start))}, {fmtTime(e.start)}
                            <span className="text-slate-500"> · {e.chair}</span>
                          </div>
                          <QuickBookButton
                            jobId={r.job.id}
                            label="Book"
                            slot={{
                              chair: e.chair,
                              date: dayKey(e.start),
                              time: `${pad2(Math.floor(minuteOfDay(e.start) / 60))}:${pad2(minuteOfDay(e.start) % 60)}`,
                            }}
                          />
                        </div>
                      ) : (
                        <Link href={`/patients/${r.patient.id}`} className="text-xs text-blue-700 hover:underline">
                          {r.job ? "No slot this week, open patient" : "Open patient"}
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="font-medium">{value}</div>
      {hint && <div className="text-xs text-slate-400">{hint}</div>}
    </div>
  );
}

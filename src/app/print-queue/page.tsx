import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { APPLIANCES, type ApplianceKey } from "@/lib/config";
import { ADVANCE_LABEL, estimateQueue } from "@/lib/queue";
import { StatusBadge } from "@/components/StatusBadge";
import { advancePrintJob } from "@/app/actions";
import { fmtTime } from "@/lib/format";

export default function PrintQueuePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Print queue</h1>
        <p className="mt-1 text-sm text-slate-600">
          One chairside printer, first in first out. Wash &amp; cure happens off the printer, so it overlaps
          with the next print. Times are estimates from the appliance table.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading queue…</p>}>
        <Queue />
      </Suspense>
    </div>
  );
}

async function Queue() {
  await connection();
  const now = new Date();
  const jobs = await db.printJob.findMany({
    where: {
      OR: [
        { status: { not: "ready" } },
        // Keep today's finished jobs visible.
        { readyAt: { gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()) } },
      ],
    },
    orderBy: { queuedAt: "asc" },
    include: { patient: { select: { id: true, firstName: true, lastName: true } } },
  });

  if (jobs.length === 0) {
    return (
      <p className="text-sm text-slate-600">
        Queue is empty. Accept an opportunity on a{" "}
        <Link href="/" className="text-blue-700 hover:underline">
          patient page
        </Link>{" "}
        to add a print job.
      </p>
    );
  }

  const est = estimateQueue(jobs, now);
  const printerBusy = jobs.some((j) => j.status === "printing");
  const firstQueuedId = jobs.find((j) => j.status === "queued")?.id;
  const order = ["printing", "queued", "post_processing", "ready"];
  const sorted = [...jobs].sort(
    (a, b) =>
      order.indexOf(a.status) - order.indexOf(b.status) ||
      est.get(a.id)!.readyAt.getTime() - est.get(b.id)!.readyAt.getTime(),
  );
  const lastQueued = jobs.filter((j) => j.status !== "ready").map((j) => est.get(j.id)!.printEnd);
  const printerFreeAt = lastQueued.length ? new Date(Math.max(...lastQueued.map((d) => d.getTime()))) : now;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-6 rounded-lg border border-slate-200 bg-white p-4 text-sm">
        <Stat label="Printer" value={printerBusy ? "Printing" : "Idle"} />
        <Stat label="Waiting" value={String(jobs.filter((j) => j.status === "queued").length)} />
        <Stat label="Printer free at" value={printerFreeAt <= now ? "Now" : fmtTime(printerFreeAt)} />
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="px-4 py-2 font-medium">Appliance</th>
              <th className="px-4 py-2 font-medium">Patient</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium">Print</th>
              <th className="px-4 py-2 font-medium">Ready</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sorted.map((j) => {
              const e = est.get(j.id)!;
              const label = APPLIANCES[j.appliance as ApplianceKey]?.label ?? j.appliance;
              // Only the head of the queue can start, and only when the printer is free.
              const canAdvance =
                j.status === "queued" ? !printerBusy && j.id === firstQueuedId : j.status !== "ready";
              return (
                <tr key={j.id} className={j.status === "ready" ? "text-slate-500" : ""}>
                  <td className="px-4 py-2 font-medium">
                    {label}
                    <div className="text-xs font-normal text-slate-500">
                      {j.printMinutes} min print + {j.postMinutes} min wash &amp; cure
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <Link href={`/patients/${j.patient.id}`} className="text-blue-700 hover:underline">
                      {j.patient.lastName}, {j.patient.firstName}
                    </Link>
                  </td>
                  <td className="px-4 py-2">
                    <StatusBadge status={j.status} />
                    {e.overdue && <span className="ml-2 text-xs text-red-700">overdue</span>}
                  </td>
                  <td className="px-4 py-2 text-slate-600">
                    {j.status === "queued" ? "starts " : ""}
                    {fmtTime(e.printStart)}–{fmtTime(e.printEnd)}
                  </td>
                  <td className="px-4 py-2 font-medium">{fmtTime(e.readyAt)}</td>
                  <td className="px-4 py-2 text-right">
                    {canAdvance && (
                      <form action={advancePrintJob.bind(null, j.id)}>
                        <button className="rounded-md border border-slate-300 px-3 py-1 text-xs hover:bg-slate-100">
                          {ADVANCE_LABEL[j.status]}
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="font-medium">{value}</div>
    </div>
  );
}

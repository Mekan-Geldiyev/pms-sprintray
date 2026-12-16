import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";

export default function Home() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Patients</h1>
        <p className="mt-1 text-sm text-slate-600">
          Open a patient, paste a clinical note, and PrintChart finds treatment your printer can make.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading patients…</p>}>
        <PatientList />
      </Suspense>
    </div>
  );
}

async function PatientList() {
  await connection();
  const patients = await db.patient.findMany({
    orderBy: { lastName: "asc" },
    include: {
      _count: { select: { notes: true } },
      opportunities: {
        where: { status: { in: ["pending", "accepted"] } },
        select: { status: true, printJob: { select: { appointment: { select: { id: true } } } } },
      },
    },
  });

  if (patients.length === 0) {
    return (
      <p className="text-sm text-slate-600">
        No patients yet. Run <code className="font-mono">npm run db:setup</code> to seed demo data.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-slate-500">
          <tr>
            <th className="px-4 py-2 font-medium">Name</th>
            <th className="px-4 py-2 font-medium">DOB</th>
            <th className="px-4 py-2 font-medium">Notes</th>
            <th className="px-4 py-2 font-medium">To review</th>
            <th className="px-4 py-2 font-medium">Accepted</th>
            <th className="px-4 py-2 font-medium">Unscheduled</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {patients.map((p) => {
            const pending = p.opportunities.filter((o) => o.status === "pending").length;
            const accepted = p.opportunities.filter((o) => o.status === "accepted").length;
            const unscheduled = p.opportunities.filter(
              (o) => o.status === "accepted" && !o.printJob?.appointment,
            ).length;
            return (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="px-4 py-2">
                  <Link href={`/patients/${p.id}`} className="font-medium text-blue-700 hover:underline">
                    {p.lastName}, {p.firstName}
                  </Link>
                </td>
                <td className="px-4 py-2 text-slate-600">{p.dateOfBirth.toISOString().slice(0, 10)}</td>
                <td className="px-4 py-2 text-slate-600">{p._count.notes}</td>
                <td className="px-4 py-2">{pending > 0 ? <Badge tone="amber">{pending}</Badge> : "—"}</td>
                <td className="px-4 py-2">{accepted > 0 ? <Badge tone="green">{accepted}</Badge> : "—"}</td>
                <td className="px-4 py-2">{unscheduled > 0 ? <Badge tone="amber">{unscheduled}</Badge> : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Badge({ tone, children }: { tone: "amber" | "green"; children: React.ReactNode }) {
  const cls = tone === "amber" ? "bg-amber-100 text-amber-900" : "bg-green-100 text-green-900";
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

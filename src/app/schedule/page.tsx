import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { APPLIANCES, CHAIRS, CLINIC_CLOSE_MIN, CLINIC_OPEN_MIN, type ApplianceKey } from "@/lib/config";
import { estimateQueue } from "@/lib/queue";
import { seatInfo } from "@/lib/booking";
import { addDays, atMinute, dayKey, fmtDay, fmtMinute, isDayKey, minuteOfDay } from "@/lib/time";
import { fmtTime } from "@/lib/format";

const PX_PER_MIN = 1.2;
const GRID_H = (CLINIC_CLOSE_MIN - CLINIC_OPEN_MIN) * PX_PER_MIN;
const MIN = 60_000;

export default function SchedulePage({ searchParams }: PageProps<"/schedule">) {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading schedule…</p>}>
      <Schedule searchParams={searchParams} />
    </Suspense>
  );
}

type Block = {
  key: string;
  lane: string;
  start: Date;
  end: Date;
  title: string;
  sub: string;
  href?: string;
  tone: "slate" | "green" | "red" | "blue" | "purple";
};

const TONES: Record<Block["tone"], string> = {
  slate: "bg-slate-100 border-slate-300 text-slate-800",
  green: "bg-green-100 border-green-400 text-green-950",
  red: "bg-red-100 border-red-400 text-red-950",
  blue: "bg-blue-100 border-blue-400 text-blue-950",
  purple: "bg-purple-100 border-purple-300 text-purple-950",
};

async function Schedule({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const now = new Date();
  const today = dayKey(now);
  const sp = await searchParams;
  const day = isDayKey(sp.date) ? sp.date : today;
  const dayStart = atMinute(day, 0);
  const dayEnd = atMinute(addDays(day, 1), 0);

  const [appts, jobs] = await Promise.all([
    db.appointment.findMany({
      where: { startsAt: { gte: dayStart, lt: dayEnd } },
      include: { patient: { select: { id: true, firstName: true, lastName: true } }, printJob: true },
      orderBy: { startsAt: "asc" },
    }),
    db.printJob.findMany({
      include: { patient: { select: { id: true, firstName: true, lastName: true } } },
    }),
  ]);

  const est = estimateQueue(jobs, now);
  const readyEst = new Map([...est].map(([id, e]) => [id, e.readyAt]));
  const blocks: Block[] = [];
  let atRiskCount = 0;

  for (const a of appts) {
    const end = new Date(a.startsAt.getTime() + a.durationMin * MIN);
    const name = `${a.patient.firstName} ${a.patient.lastName}`;
    let tone: Block["tone"] = "slate";
    let sub = name;
    if (a.printJob) {
      const info = seatInfo(a.printJob, readyEst, now);
      const atRisk = !!info && a.startsAt < info.earliest && a.startsAt > now;
      if (atRisk) atRiskCount++;
      tone = atRisk ? "red" : "green";
      sub = atRisk ? `${name} · at risk: ready ~${info!.readyAt ? fmtTime(info!.readyAt) : "?"}` : `${name} · printed`;
    }
    blocks.push({
      key: a.id,
      lane: a.chair,
      start: a.startsAt,
      end,
      title: a.title,
      sub,
      href: `/patients/${a.patient.id}`,
      tone,
    });
  }

  for (const j of jobs) {
    const e = est.get(j.id);
    if (!e) continue;
    const label = APPLIANCES[j.appliance as ApplianceKey]?.label ?? j.appliance;
    const who = `${j.patient.firstName} ${j.patient.lastName}`;
    if (e.printEnd > e.printStart) {
      blocks.push({
        key: `${j.id}-p`,
        lane: "Printer",
        start: e.printStart,
        end: e.printEnd,
        title: label,
        sub: `${who} · ${j.status === "queued" ? "queued" : j.status === "printing" ? "printing" : "printed"}`,
        href: "/print-queue",
        tone: "blue",
      });
    }
    const postStart = e.printEnd;
    const postEnd = j.status === "ready" ? (j.readyAt ?? e.readyAt) : e.readyAt;
    if (postEnd > postStart) {
      blocks.push({
        key: `${j.id}-c`,
        lane: "Wash & cure",
        start: postStart,
        end: postEnd,
        title: label,
        sub: `ready ${fmtTime(postEnd)}`,
        href: "/print-queue",
        tone: "purple",
      });
    }
  }

  const lanes = [...CHAIRS, "Printer", "Wash & cure"];
  const hours = Array.from(
    { length: (CLINIC_CLOSE_MIN - CLINIC_OPEN_MIN) / 60 + 1 },
    (_, i) => CLINIC_OPEN_MIN + i * 60,
  );
  const nowMin = day === today ? minuteOfDay(now) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Day schedule</h1>
          <p className="mt-1 text-sm text-slate-600">
            {fmtDay(day)}. Chairs next to the printer: green visits seat a printed appliance, and
            only slots the printer can make are bookable.
          </p>
        </div>
        <nav className="flex gap-2 text-sm">
          <Link href={`/schedule?date=${addDays(day, -1)}`} className="rounded border border-slate-300 bg-white px-3 py-1 hover:bg-slate-100">
            ← Prev
          </Link>
          <Link href="/schedule" className="rounded border border-slate-300 bg-white px-3 py-1 hover:bg-slate-100">
            Today
          </Link>
          <Link href={`/schedule?date=${addDays(day, 1)}`} className="rounded border border-slate-300 bg-white px-3 py-1 hover:bg-slate-100">
            Next →
          </Link>
        </nav>
      </div>

      {atRiskCount > 0 && (
        <p className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {atRiskCount} seat appointment{atRiskCount > 1 ? "s are" : " is"} at risk: the print queue now
          finishes after the patient is due in the chair.
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <div className="grid min-w-[900px]" style={{ gridTemplateColumns: `64px repeat(${lanes.length}, 1fr)` }}>
          <div className="border-b border-slate-200" />
          {lanes.map((l) => (
            <div
              key={l}
              className={`border-b border-l border-slate-200 px-2 py-2 text-xs font-medium uppercase tracking-wide ${
                l === "Printer" || l === "Wash & cure" ? "bg-blue-50 text-blue-900" : "text-slate-500"
              }`}
            >
              {l}
            </div>
          ))}

          <div className="relative" style={{ height: GRID_H }}>
            {hours.map((h) => (
              <div
                key={h}
                className="absolute right-2 -translate-y-1/2 text-[11px] text-slate-400"
                style={{ top: (h - CLINIC_OPEN_MIN) * PX_PER_MIN }}
              >
                {h < CLINIC_CLOSE_MIN && fmtMinute(h)}
              </div>
            ))}
          </div>

          {lanes.map((lane) => (
            <div key={lane} className="relative border-l border-slate-200" style={{ height: GRID_H }}>
              {hours.map((h) => (
                <div
                  key={h}
                  className="absolute inset-x-0 border-t border-slate-100"
                  style={{ top: (h - CLINIC_OPEN_MIN) * PX_PER_MIN }}
                />
              ))}
              {nowMin !== null && nowMin >= CLINIC_OPEN_MIN && nowMin <= CLINIC_CLOSE_MIN && (
                <div
                  className="absolute inset-x-0 z-10 border-t-2 border-red-500"
                  style={{ top: (nowMin - CLINIC_OPEN_MIN) * PX_PER_MIN }}
                />
              )}
              {blocks
                .filter((b) => b.lane === lane)
                .map((b) => (
                  <BlockView key={b.key} b={b} dayStart={dayStart} />
                ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function BlockView({ b, dayStart }: { b: Block; dayStart: Date }) {
  // Position from minutes since local midnight, clipped to clinic hours.
  const startMin = (b.start.getTime() - dayStart.getTime()) / MIN;
  const endMin = (b.end.getTime() - dayStart.getTime()) / MIN;
  const top = Math.max(startMin, CLINIC_OPEN_MIN);
  const bottom = Math.min(endMin, CLINIC_CLOSE_MIN);
  if (bottom <= top) return null;
  const style = {
    top: (top - CLINIC_OPEN_MIN) * PX_PER_MIN + 1,
    height: (bottom - top) * PX_PER_MIN - 2,
  };
  const body = (
    <>
      <div className="truncate font-medium">{b.title}</div>
      <div className="truncate opacity-80">
        {fmtTime(b.start)}–{fmtTime(b.end)} · {b.sub}
      </div>
    </>
  );
  const cls = `absolute inset-x-1 overflow-hidden rounded border-l-4 px-1.5 py-0.5 text-[11px] leading-tight ${TONES[b.tone]}`;
  return b.href ? (
    <Link href={b.href} className={`${cls} hover:brightness-95`} style={style} title={`${b.title} · ${b.sub}`}>
      {body}
    </Link>
  ) : (
    <div className={cls} style={style}>
      {body}
    </div>
  );
}

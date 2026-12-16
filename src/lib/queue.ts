// Estimates when each print job will be ready, for a practice with one printer.
//
// Model: the printer runs one job at a time, in queue order. Post-processing
// (wash, dry, cure) happens off the printer, so it overlaps with the next print.
// Pure function, no DB access, so the scheduler can reuse it.

export type QueueJob = {
  id: string;
  status: string; // queued | printing | post_processing | ready
  printMinutes: number;
  postMinutes: number;
  queuedAt: Date;
  startedAt: Date | null;
  printDoneAt: Date | null;
  readyAt: Date | null;
};

export type JobEstimate = {
  printStart: Date;
  printEnd: Date;
  readyAt: Date;
  /** True when this time has already passed and the step is overdue to be marked done. */
  overdue: boolean;
};

const MIN = 60_000;
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * MIN);
const later = (a: Date, b: Date) => (a > b ? a : b);

export function estimateQueue(jobs: QueueJob[], now: Date): Map<string, JobEstimate> {
  const out = new Map<string, JobEstimate>();
  let printerFreeAt = now;

  // Jobs already off the printer.
  for (const j of jobs) {
    if (j.status === "ready") {
      const readyAt = j.readyAt ?? now;
      out.set(j.id, {
        printStart: j.startedAt ?? readyAt,
        printEnd: j.printDoneAt ?? readyAt,
        readyAt,
        overdue: false,
      });
    } else if (j.status === "post_processing") {
      const printEnd = j.printDoneAt ?? now;
      const due = addMin(printEnd, j.postMinutes);
      out.set(j.id, {
        printStart: j.startedAt ?? printEnd,
        printEnd,
        readyAt: later(due, now),
        overdue: due < now,
      });
    }
  }

  // The job on the printer now (at most one is expected; handle several anyway).
  for (const j of jobs.filter((j) => j.status === "printing")) {
    const start = j.startedAt ?? now;
    const due = addMin(start, j.printMinutes);
    const printEnd = later(due, printerFreeAt);
    out.set(j.id, {
      printStart: start,
      printEnd,
      readyAt: addMin(printEnd, j.postMinutes),
      overdue: due < now,
    });
    printerFreeAt = printEnd;
  }

  // Waiting jobs, first in first out.
  const queued = jobs
    .filter((j) => j.status === "queued")
    .sort((a, b) => a.queuedAt.getTime() - b.queuedAt.getTime());
  for (const j of queued) {
    const printStart = printerFreeAt;
    const printEnd = addMin(printStart, j.printMinutes);
    out.set(j.id, { printStart, printEnd, readyAt: addMin(printEnd, j.postMinutes), overdue: false });
    printerFreeAt = printEnd;
  }

  return out;
}

export const NEXT_STATUS: Record<string, string | undefined> = {
  queued: "printing",
  printing: "post_processing",
  post_processing: "ready",
};

export const STATUS_LABEL: Record<string, string> = {
  queued: "Queued",
  printing: "Printing",
  post_processing: "Wash & cure",
  ready: "Ready to seat",
};

export const ADVANCE_LABEL: Record<string, string> = {
  queued: "Start print",
  printing: "Print done",
  post_processing: "Mark ready",
};

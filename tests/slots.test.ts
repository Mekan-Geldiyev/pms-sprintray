import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, atMinute, dayKey, minuteOfDay } from "../src/lib/time";
import { checkSlot, findNextSlot } from "../src/lib/slots";
import { estimateQueue } from "../src/lib/queue";

// Practice time zone is America/Los_Angeles (src/lib/config.ts).
const DAY = "2026-12-16";
const at = (h: number, m = 0, day = DAY) => atMinute(day, h * 60 + m);

test("practice-local times convert across DST", () => {
  assert.equal(at(9).toISOString(), "2026-12-16T17:00:00.000Z"); // PST
  assert.equal(atMinute("2026-07-01", 540).toISOString(), "2026-07-01T16:00:00.000Z"); // PDT
  assert.equal(dayKey(at(9)), DAY);
  assert.equal(minuteOfDay(at(9)), 540);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("checkSlot enforces chair, hours, clashes and print readiness", () => {
  const busy = [{ chair: "Chair 1", start: at(9), end: at(10) }];
  assert.match(checkSlot({ chair: "Chair 1", start: at(9, 30), durationMin: 30 }, busy, at(9))!, /already booked/);
  assert.equal(checkSlot({ chair: "Chair 2", start: at(9, 30), durationMin: 30 }, busy, at(9)), null);
  assert.equal(checkSlot({ chair: "Chair 2", start: at(16, 30), durationMin: 30 }, busy, at(9)), null); // ends at close
  assert.match(checkSlot({ chair: "Chair 2", start: at(16, 45), durationMin: 30 }, busy, at(9))!, /clinic hours/);
  assert.match(checkSlot({ chair: "Chair 2", start: at(8, 45), durationMin: 30 }, busy, at(9))!, /won't be ready/);
  assert.match(checkSlot({ chair: "Chair 9", start: at(9), durationMin: 30 }, busy, at(9))!, /Unknown chair/);
});

test("findNextSlot rounds up, prefers the chosen chair, skips busy ones", () => {
  const busy = [{ chair: "Chair 1", start: at(9), end: at(10) }];
  const s = findNextSlot(30, busy, at(9, 7), "Chair 1")!;
  assert.equal(s.chair, "Chair 2");
  assert.equal(minuteOfDay(s.start), 9 * 60 + 15);
  const t = findNextSlot(30, busy, at(10), "Chair 1")!;
  assert.equal(t.chair, "Chair 1");
});

test("findNextSlot rolls over to the next clinic morning", () => {
  const s = findNextSlot(45, [], at(16, 30))!;
  assert.equal(dayKey(s.start), "2026-12-17");
  assert.equal(minuteOfDay(s.start), 8 * 60);
});

test("estimateQueue: one printer FIFO, wash & cure overlaps the next print", () => {
  const now = at(12);
  const job = (id: string, min: number, printMinutes: number, postMinutes: number) => ({
    id, status: "queued", printMinutes, postMinutes,
    queuedAt: new Date(now.getTime() + min * 60_000), startedAt: null, printDoneAt: null, readyAt: null,
  });
  const est = estimateQueue([job("b", 1, 55, 25), job("a", 0, 25, 20)], now);
  assert.equal(est.get("a")!.printEnd.getTime(), at(12, 25).getTime());
  assert.equal(est.get("a")!.readyAt.getTime(), at(12, 45).getTime());
  assert.equal(est.get("b")!.printStart.getTime(), at(12, 25).getTime()); // waits for printer, not for cure
  assert.equal(est.get("b")!.readyAt.getTime(), at(13, 45).getTime());
});

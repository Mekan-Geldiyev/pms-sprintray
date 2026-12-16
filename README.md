# PrintChart

A dental practice management system built around the chairside 3D printer.
Take-home for the SprintRay Summer 2027 internship.

**Thesis:** SprintRay already owns scan → AI design → print. The PMS (schedule + chart)
is the missing link. PrintChart turns diagnosed-but-unscheduled treatment into print jobs,
and only offers same-day slots the printer can actually deliver.

All patient data is synthetic. There is no real PHI in this project.

## What works so far

- Seeded synthetic patients with past clinical notes
- Patient page: paste a clinical note → Claude extracts printable opportunities
  (night guard, same-day crown, sports guard, retainer, surgical guide, denture) with a
  reason, a confidence score and a verbatim quote from the note
- Quotes are checked against the note text; anything Claude can't back with a real quote is dropped
- Accept / dismiss / undo for each opportunity
- "Find printable treatment" on existing notes (e.g. the seeded ones)
- Accepting an opportunity creates a **print job** sized from the appliance table
  (print minutes + wash & cure minutes). Undo removes the job while it's still queued;
  once printing starts it can't be undone.
- **Print queue** page: one printer, first in first out. Jobs move
  queued → printing → wash & cure → ready to seat. Wash & cure runs off the printer,
  so it overlaps with the next print. Each job shows an estimated print window and
  ready time (`src/lib/queue.ts`, a pure function the scheduler reuses).
- **Day schedule** (`/schedule`): chairs side by side with a printer lane and a
  wash & cure lane, with a now-line and day navigation. Seed data fills today and
  tomorrow with ordinary visits so the day looks real.
- **Printer-aware booking**: each accepted print job gets a "Book seat appointment"
  form showing the earliest valid slot. A slot is accepted only if the chair is free,
  it fits clinic hours, and the appliance will be ready (queue estimate + 10 min
  buffer) before the patient sits down. Otherwise the next valid slot is offered as
  one click. Dentures are never seated the day they print.
- **At-risk warnings**: if the queue slips after booking (a print runs long), the
  seat appointment turns red on the schedule and the patient page.

- **Unscheduled treatment** (`/unscheduled`): accepted work with no seat appointment,
  longest waiting first, with phone number, print status and the earliest valid slot.
  Slots are handed out in list order so each row offers a different one, and **Book**
  takes it in one click (re-checked on the server, so a stale suggestion can't
  double-book). A count shows in the nav and on the patient list. This is the list an
  after-hours voice agent would work through.

Booking rules are pure functions in `src/lib/slots.ts`; clinic hours, chairs, seat
durations and the buffer are in `src/lib/config.ts`. Run `npm test` for the unit
tests (time zones, slot rules, queue estimates).

The extraction prompt and the appliance → print-time table are in one file:
[`src/lib/config.ts`](src/lib/config.ts).

## Out of scope (from CLAUDE.md)

After-hours AI voice agent (would call the unscheduled list and book 24/7), real Cloud
Design / RayWare integration, insurance and billing, imaging, auth, HIPAA infrastructure.

## Run it

```bash
npm install
cp .env.example .env    # then set ANTHROPIC_API_KEY
npm run db:setup        # create the SQLite DB and seed synthetic patients
npm run dev
```

`npm run db:setup` can be re-run at any time; the seed clears and re-creates the demo data,
including today's and tomorrow's appointments (re-run it on a new day for a fresh schedule).

## Stack

Next.js 16 (App Router, Cache Components) + TypeScript, Tailwind, Prisma 7 with SQLite
(better-sqlite3 driver adapter), Anthropic TypeScript SDK with structured outputs (Zod).

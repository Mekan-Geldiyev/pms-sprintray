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

## Run it locally

Needs Node 20+ and a Postgres database (a local server, Docker, or a free Neon branch).

```bash
npm install
cp .env.example .env    # set DATABASE_URL and ANTHROPIC_API_KEY
npm run db:setup        # create tables and seed the synthetic practice
npm run dev
```

`npm run db:setup` can be re-run at any time; it replaces all data with fresh demo data
for today. The **Reset demo data** button in the header does the same from the app.

`npm test` runs the unit tests (time zones, booking rules, queue estimates).

## Deploy to Vercel

1. Import the GitHub repo into Vercel (framework: Next.js, defaults are fine).
2. In the project, open **Storage** and add a **Neon** Postgres database. This sets
   `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) for you. Using your own
   Neon project instead? Set `DATABASE_URL` to the pooled string and
   `DATABASE_URL_UNPOOLED` to the direct one, both with `?sslmode=require`.
3. Add `ANTHROPIC_API_KEY` under **Settings → Environment Variables**.
4. Deploy. `vercel.json` runs `npm run vercel-build`, which creates the tables, seeds
   the demo practice **only if the database is empty**, then builds. Redeploys keep data.

**Demo safeguards.** There's no login, so anyone with the link can use the app.
Extraction is capped at 30 notes per hour across the whole app
(`EXTRACTION_HOURLY_LIMIT` in `src/lib/config.ts`) to protect the API key, and notes
are capped at 8,000 characters. The seeded schedule is for the day it was seeded; press
**Reset demo data** before a demo to load today's schedule.

## Stack

Next.js 16 (App Router, Cache Components) + TypeScript, Tailwind, Prisma 7 with Postgres
(`pg` driver adapter; Neon in production), Anthropic TypeScript SDK with structured
outputs (Zod). Started on SQLite per the original plan; moved to Postgres because
Vercel's serverless functions can't keep a SQLite file between requests.

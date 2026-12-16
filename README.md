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

The extraction prompt and the appliance → print-time table are in one file:
[`src/lib/config.ts`](src/lib/config.ts).

## Not built yet (from CLAUDE.md)

Print jobs from accepted opportunities, the day schedule with the printer queue,
same-day slot checking, and the unscheduled-treatment list.

## Run it

```bash
npm install
cp .env.example .env    # then set ANTHROPIC_API_KEY
npm run db:setup        # create the SQLite DB and seed synthetic patients
npm run dev
```

`npm run db:setup` can be re-run at any time; the seed clears and re-creates the demo data.

## Stack

Next.js 16 (App Router, Cache Components) + TypeScript, Tailwind, Prisma 7 with SQLite
(better-sqlite3 driver adapter), Anthropic TypeScript SDK with structured outputs (Zod).

# Project: PrintChart (working name) - SprintRay PMS take-home

## Context
Take-home for SprintRay Summer 2027 internship. Due Monday EOD.
They want: a live link/demo + my thinking (what I built, what I left out, why) + a pitch.
Judged on judgment and how far the idea goes, not polish.

## Core idea
A dental PMS built around the 3D printer. SprintRay already owns scan -> AI design -> print.
The PMS (schedule + chart) is the missing link. Thesis: turn diagnosed-but-unscheduled
treatment into print jobs, and only offer same-day slots the printer can actually deliver.

## MVP scope (build this, nothing else)
1. Seeded fake patients (synthetic data only, no real PHI).
2. Patient page: paste a clinical note -> Claude API extracts printable opportunities
   (night guard, same-day crown, sports guard, retainer, surgical guide, denture)
   with reason + confidence + source quote from the note. Clinician accepts/dismisses.
3. Accepted opportunity -> creates a print job with an estimated print/cure time per appliance type.
4. Day schedule view: printer queue shown next to chair schedule. Booking a same-day
   appointment checks if print time fits before the seat time; if not, offer next valid slot.
5. "Unscheduled treatment" list: accepted opportunities with no appointment booked.

## Out of scope (mention in writeup, don't build)
After-hours AI voice agent (would call the unscheduled list + book 24/7),
real Cloud Design / RayWare integration, insurance & billing, imaging, auth, HIPAA infra.

## Stack
Next.js (App Router) + TypeScript, SQLite via Prisma, Tailwind, Anthropic SDK
for note extraction (structured JSON output). Deploy to Vercel for a live link.
Read ANTHROPIC_API_KEY from env; never commit keys.

## Rules
- One flow working end to end beats breadth.
- Keep the extraction prompt + appliance->print-time table in one config file so it's easy to show.
- Commit often; I'll record a demo video at the end.

// Synthetic demo data. Every name, date, phone number and note here is made
// up; there is no real patient data in this project.
//
// Used by `npm run db:setup` (prisma/seed.ts) and by the "Reset demo data"
// button, so a deployed demo can be refreshed to "today" at any time.

import type { PrismaClient } from "@/generated/prisma/client";
import { addDays, atMinute, dayKey } from "./time";

type SeedPatient = {
  firstName: string;
  lastName: string;
  dob: string;
  phone: string;
  chartSummary: string;
  notes: { daysAgo: number; author: string; body: string }[];
};

const patients: SeedPatient[] = [
  {
    firstName: "Maya",
    lastName: "Okafor",
    dob: "1988-03-14",
    phone: "(555) 010-2231",
    chartSummary: "Adult recall patient. History of clenching. No major restorations.",
    notes: [
      {
        daysAgo: 21,
        author: "Dr. Patel",
        body: "Recall exam. Pt reports waking with sore jaw muscles most mornings and partner hears grinding at night. Generalized wear facets on canines and anterior teeth, mild abfractions #12, #13. Recommended night guard; pt wants to think about cost. Prophy completed, OHI reviewed. RTC 6 months.",
      },
    ],
  },
  {
    firstName: "Daniel",
    lastName: "Reyes",
    dob: "1975-11-02",
    phone: "(555) 010-4410",
    chartSummary: "Large amalgams on posteriors. Root canal #30 completed last month.",
    notes: [
      {
        daysAgo: 30,
        author: "Dr. Chen",
        body: "RCT #30 completed, temp filling placed. Tooth needs full-coverage crown to protect against fracture. Pt asked if it can be done in one visit. Also noted fractured mesiolingual cusp on #19 under an old MOD amalgam, asymptomatic, recommend crown.",
      },
    ],
  },
  {
    firstName: "Sofia",
    lastName: "Lindqvist",
    dob: "2009-06-21",
    phone: "(555) 010-7782",
    chartSummary: "Teen. Ortho completed 8 months ago. Plays club soccer and lacrosse.",
    notes: [
      {
        daysAgo: 12,
        author: "Dr. Patel",
        body: "Teen recall with mom present. Ortho debond 8 months ago; pt admits she lost her upper retainer at camp and has not worn one in ~2 months. Slight relapse, minor rotation #8. Plays lacrosse three times a week and currently uses a boil-and-bite guard that is chewed through. Discussed custom sports guard and new retainer with mom.",
      },
    ],
  },
  {
    firstName: "Harold",
    lastName: "Brennan",
    dob: "1951-01-30",
    phone: "(555) 010-3305",
    chartSummary: "Edentulous maxilla, wears complete upper denture (~9 years old). Partial lower.",
    notes: [
      {
        daysAgo: 45,
        author: "Dr. Chen",
        body: "Pt presents with cracked upper complete denture, midline fracture repaired at home with glue. Denture is 9 yrs old, poor retention, sore spots on ridge. Recommend new maxillary complete denture. Lower partial fits OK. Also discussed implant at #30 site; pt interested, wants to talk to his daughter first.",
      },
    ],
  },
  {
    firstName: "Priya",
    lastName: "Raman",
    dob: "1992-09-09",
    phone: "(555) 010-9021",
    chartSummary: "Healthy adult, minimal restorative history.",
    notes: [
      {
        daysAgo: 7,
        author: "Dr. Patel",
        body: "Routine recall. No caries detected, gingiva healthy, BOP minimal. Bitewings taken. Pt has no complaints. Continue current home care. RTC 6 months.",
      },
    ],
  },
  {
    firstName: "Marcus",
    lastName: "Whitfield",
    dob: "1983-04-17",
    phone: "(555) 010-6640",
    chartSummary: "Missing #19 (extracted 4 months ago). Socket graft placed at extraction.",
    notes: [
      {
        daysAgo: 16,
        author: "Dr. Chen",
        body: "Post-op check of #19 extraction site, graft healed well. CBCT taken, adequate bone width and height. Plan implant placement #19 with guided surgery. Pt also reports clenching during work stress; declined night guard today.",
      },
    ],
  },
  {
    firstName: "Elena",
    lastName: "Kowalski",
    dob: "1968-12-05",
    phone: "(555) 010-1187",
    chartSummary: "Multiple crowns. Sensitive to cold on lower left.",
    notes: [
      {
        daysAgo: 3,
        author: "Dr. Patel",
        body: "Pt c/o sharp pain on biting, lower left, for 2 weeks. Cracked tooth #20 confirmed with transillumination and bite test, crack does not appear to extend subgingivally. Recommend crown #20 asap to prevent propagation. Pt wants it done before travel in 3 weeks.",
      },
    ],
  },
  {
    firstName: "Tomás",
    lastName: "Ibarra",
    dob: "2001-07-28",
    phone: "(555) 010-5523",
    chartSummary: "New patient. Former ortho patient.",
    notes: [],
  },
];

// Background chair schedule (non-print visits), relative to "today" in the
// practice time zone: [day offset, chair, start "HH:MM", minutes, last name, title].
const schedule: [number, string, string, number, string, string][] = [
  [0, "Chair 1", "08:00", 60, "Raman", "Hygiene recall"],
  [0, "Chair 1", "09:30", 30, "Kowalski", "Limited exam"],
  [0, "Chair 1", "11:00", 60, "Brennan", "Denture consult"],
  [0, "Chair 1", "13:30", 90, "Whitfield", "Implant consult"],
  [0, "Chair 1", "15:30", 60, "Ibarra", "New patient exam"],
  [0, "Chair 2", "08:30", 90, "Whitfield", "SRP quadrants 1-2"],
  [0, "Chair 2", "10:30", 60, "Okafor", "Composite #12"],
  [0, "Chair 2", "13:00", 120, "Reyes", "Buildup #19"],
  [0, "Chair 2", "15:30", 45, "Lindqvist", "Hygiene recall"],
  [0, "Chair 3", "08:00", 120, "Brennan", "Extraction #30"],
  [0, "Chair 3", "10:30", 60, "Raman", "Whitening consult"],
  [0, "Chair 3", "14:00", 90, "Kowalski", "Crown prep #20"],
  [1, "Chair 1", "08:00", 60, "Okafor", "Hygiene recall"],
  [1, "Chair 1", "10:00", 90, "Reyes", "Crown prep #19"],
  [1, "Chair 2", "09:00", 60, "Ibarra", "Hygiene recall"],
  [1, "Chair 3", "13:00", 60, "Whitfield", "Post-op check"],
];

function hhmm(s: string): number {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

/** Wipe all data and recreate the demo practice, with appointments for today and tomorrow. */
export async function seedDemo(db: PrismaClient): Promise<{ patients: number; appointments: number }> {
  // Children first (also covered by cascades, but explicit is clearer).
  await db.appointment.deleteMany();
  await db.printJob.deleteMany();
  await db.opportunity.deleteMany();
  await db.clinicalNote.deleteMany();
  await db.patient.deleteMany();

  for (const p of patients) {
    await db.patient.create({
      data: {
        firstName: p.firstName,
        lastName: p.lastName,
        dateOfBirth: new Date(p.dob),
        phone: p.phone,
        chartSummary: p.chartSummary,
        notes: {
          create: p.notes.map((n) => ({
            body: n.body,
            author: n.author,
            createdAt: daysAgo(n.daysAgo),
          })),
        },
      },
    });
  }
  const byLast = new Map((await db.patient.findMany()).map((p) => [p.lastName, p.id]));
  const today = dayKey(new Date());
  for (const [day, chair, start, durationMin, last, title] of schedule) {
    await db.appointment.create({
      data: {
        patientId: byLast.get(last)!,
        chair,
        startsAt: atMinute(addDays(today, day), hhmm(start)),
        durationMin,
        title,
      },
    });
  }
  return { patients: patients.length, appointments: schedule.length };
}

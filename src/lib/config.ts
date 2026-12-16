// Everything the demo "knows" about appliances and extraction lives in this
// one file, so it is easy to show and tweak.

/**
 * Printable appliances PrintChart can turn into print jobs.
 *
 * Times are rough demo estimates for a single unit on a chairside printer,
 * not SprintRay specs. printMinutes = time on the build plate;
 * postMinutes = wash + dry + cure (and any glaze/polish) before it can be seated;
 * seatMinutes = chair time for the visit that delivers it (for a surgical
 * guide, the implant surgery itself).
 */
export const APPLIANCES = {
  night_guard: {
    seatMinutes: 20,
    label: "Night guard",
    printMinutes: 55,
    postMinutes: 25,
    sameDayEligible: true,
  },
  same_day_crown: {
    seatMinutes: 45,
    label: "Same-day crown",
    printMinutes: 25,
    postMinutes: 20,
    sameDayEligible: true,
  },
  sports_guard: {
    seatMinutes: 20,
    label: "Sports guard",
    printMinutes: 60,
    postMinutes: 25,
    sameDayEligible: true,
  },
  retainer: {
    seatMinutes: 20,
    label: "Retainer",
    printMinutes: 45,
    postMinutes: 20,
    sameDayEligible: true,
  },
  surgical_guide: {
    seatMinutes: 90,
    label: "Surgical guide",
    printMinutes: 40,
    postMinutes: 30,
    sameDayEligible: true,
  },
  denture: {
    seatMinutes: 45,
    label: "Denture",
    printMinutes: 150,
    postMinutes: 60,
    // Needs try-in and adjustments; schedule as a follow-up, not same day.
    sameDayEligible: false,
  },
} as const;

export type ApplianceKey = keyof typeof APPLIANCES;
export const APPLIANCE_KEYS = Object.keys(APPLIANCES) as [ApplianceKey, ...ApplianceKey[]];

export function totalMinutes(key: ApplianceKey): number {
  const a = APPLIANCES[key];
  return a.printMinutes + a.postMinutes;
}

/** Model used for note extraction. */
export const EXTRACTION_MODEL = "claude-opus-5-5";

/**
 * The demo has no login, so cap how many notes can be sent to the Claude API
 * per hour across the whole app. Protects the API key on a public link.
 */
export const EXTRACTION_HOURLY_LIMIT = 30;

/** Opportunities below this confidence are hidden by default in the UI. */
export const MIN_CONFIDENCE_TO_SHOW = 0.3;

export const EXTRACTION_SYSTEM_PROMPT = `You review dental clinical notes for a practice that owns a chairside 3D printer.
Your job is to find treatment the patient needs that can be produced on that printer, so the practice can schedule it instead of letting it slip.

The printable appliance types are:
- night_guard: occlusal guard for bruxism / clenching / TMD symptoms, wear facets, morning jaw soreness.
- same_day_crown: single-unit crown, e.g. after a fractured cusp, large failing restoration, cracked tooth, or post-endo coverage.
- sports_guard: athletic mouthguard for a patient who plays contact or high-impact sports.
- retainer: orthodontic retainer, e.g. after ortho, a lost or broken retainer, or minor relapse.
- surgical_guide: implant placement guide when an implant is planned or being discussed.
- denture: full or partial denture, including replacement of a broken, ill-fitting, or lost denture.

Rules:
- Only report an opportunity the note gives evidence for. Do not infer treatment the note does not support.
- Report each appliance type at most once per note.
- source_quote must be copied verbatim from the note: a short contiguous span (one sentence or less) that supports the opportunity. Do not paraphrase, fix typos, or join separate sentences.
- reason is one plain sentence a clinician would accept, naming the clinical finding.
- confidence is 0 to 1: high when the note states the need or the clinician recommends it, middle when findings suggest it but no plan is stated, low when it is only a possibility.
- If the patient has declined the treatment, or it is already done or scheduled, still report it but lower the confidence and say so in reason.
- If nothing printable is supported, return an empty list.`;

export function buildExtractionUserMessage(note: string): string {
  return `Clinical note:\n<note>\n${note}\n</note>\n\nList the printable opportunities in this note.`;
}

/** All times in the UI are shown in the practice's time zone. */
export const PRACTICE_TIMEZONE = "America/Los_Angeles";

/** Chairs in the practice, in display order. */
export const CHAIRS = ["Chair 1", "Chair 2", "Chair 3"] as const;

/** Clinic hours, in minutes after midnight (practice time). */
export const CLINIC_OPEN_MIN = 8 * 60;
export const CLINIC_CLOSE_MIN = 17 * 60;

/** Booking grid step. */
export const SLOT_STEP_MIN = 15;

/** Minimum gap between an appliance being ready and the patient being seated. */
export const SEAT_BUFFER_MIN = 10;

/** How many days ahead to look for a valid slot. */
export const SLOT_SEARCH_DAYS = 7;

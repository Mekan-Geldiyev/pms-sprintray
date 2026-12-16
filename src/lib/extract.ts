import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import {
  APPLIANCE_KEYS,
  EXTRACTION_MODEL,
  EXTRACTION_SYSTEM_PROMPT,
  buildExtractionUserMessage,
  type ApplianceKey,
} from "./config";

const ExtractionSchema = z.object({
  opportunities: z.array(
    z.object({
      appliance: z.enum(APPLIANCE_KEYS),
      reason: z.string(),
      confidence: z.number(),
      source_quote: z.string(),
    }),
  ),
});

export type ExtractedOpportunity = {
  appliance: ApplianceKey;
  reason: string;
  confidence: number;
  sourceQuote: string;
};

export type ExtractionResult =
  | { ok: true; opportunities: ExtractedOpportunity[]; droppedUnquoted: number }
  | { ok: false; error: string };

// Reads ANTHROPIC_API_KEY from the environment.
const client = new Anthropic();

/** Collapse whitespace and quote styles so a verbatim quote still matches. */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

export async function extractOpportunities(note: string): Promise<ExtractionResult> {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return { ok: false, error: "No Anthropic API key configured. Set ANTHROPIC_API_KEY in .env and restart." };
  }
  let response;
  try {
    response = await client.beta.messages.parse({
      model: EXTRACTION_MODEL,
      max_tokens: 16000,
      // Short notes, simple extraction: medium effort is plenty.
      output_config: {
        effort: "medium",
        format: betaZodOutputFormat(ExtractionSchema),
      },
      // If a safety classifier declines, retry on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: EXTRACTION_SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildExtractionUserMessage(note) }],
    });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      return { ok: false, error: "Anthropic API key is missing or invalid (set ANTHROPIC_API_KEY)." };
    }
    if (error instanceof Anthropic.RateLimitError) {
      return { ok: false, error: "Rate limited by the Anthropic API. Try again in a moment." };
    }
    if (error instanceof Anthropic.APIError) {
      return { ok: false, error: `Anthropic API error ${error.status ?? ""}: ${error.message}` };
    }
    // Most likely no credentials configured at all.
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }

  if (response.stop_reason === "refusal") {
    return { ok: false, error: "The model declined to process this note." };
  }
  if (response.stop_reason === "max_tokens") {
    return { ok: false, error: "The response was cut off. Try a shorter note." };
  }
  const parsed = response.parsed_output;
  if (!parsed) {
    return { ok: false, error: "Could not parse the model's response." };
  }

  // Guard against invented evidence: keep only opportunities whose quote
  // really appears in the note. One per appliance type.
  const haystack = normalize(note);
  const seen = new Set<ApplianceKey>();
  const opportunities: ExtractedOpportunity[] = [];
  let droppedUnquoted = 0;
  for (const o of parsed.opportunities) {
    if (seen.has(o.appliance)) continue;
    if (!o.source_quote.trim() || !haystack.includes(normalize(o.source_quote))) {
      droppedUnquoted++;
      continue;
    }
    seen.add(o.appliance);
    opportunities.push({
      appliance: o.appliance,
      reason: o.reason,
      confidence: Math.min(1, Math.max(0, o.confidence)),
      sourceQuote: o.source_quote.trim(),
    });
  }
  opportunities.sort((a, b) => b.confidence - a.confidence);
  return { ok: true, opportunities, droppedUnquoted };
}

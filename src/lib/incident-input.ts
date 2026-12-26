import { z } from "zod";
import { isCountryCode } from "./countries";
import { ATTACK_TYPES_BY_CATEGORY, SECTORS } from "./labels";

// Validation for everything a reviewer can type into an incident.
// Empty text means "unknown" and is stored as null, never as a guess.

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .nullable()
    .transform((value) => (value ? value : null));

const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }, "Each source needs a full web address starting with https://");

const precision = z.enum(["DAY", "MONTH", "YEAR", "UNKNOWN"]);
const severity = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);

export const incidentInput = z
  .object({
    title: z.string().trim().min(5, "The title needs at least 5 characters.").max(200),
    summary: z.string().trim().min(20, "The summary needs at least 20 characters.").max(4000),
    category: z.enum(["USING_AI", "ON_AI"]),
    attackType: z.enum([
      "DEEPFAKE_FRAUD",
      "VOICE_CLONING",
      "AI_PHISHING",
      "AI_MALWARE",
      "AUTOMATED_DISINFORMATION",
      "PROMPT_INJECTION",
      "JAILBREAK",
      "DATA_POISONING",
      "MODEL_THEFT",
      "AI_SUPPLY_CHAIN",
      "OTHER",
    ]),
    sector: z.enum(SECTORS).nullable(),
    impact: optionalText(4000),
    protectionAdvice: optionalText(4000),
    peopleAffected: z.number().int().min(0).max(10_000_000_000).nullable(),
    financialLossUsd: z.bigint().min(BigInt(0)).max(BigInt("1000000000000000")).nullable(),
    safetyImpact: z.enum([
      "UNKNOWN",
      "NONE",
      "WELLBEING_RISK",
      "PHYSICAL_HARM_OR_ESSENTIAL_SERVICE",
      "DEATH_OR_CRITICAL_INFRASTRUCTURE",
    ]),
    /** Used only when all three severity factors are unknown. */
    severityOverride: severity.nullable(),
    severityOverrideReason: optionalText(500),
    confidence: z.enum(["LOW", "MEDIUM", "HIGH"]),
    occurredAt: z.date().nullable(),
    occurredAtPrecision: precision,
    geoScope: z.enum(["COUNTRY", "GLOBAL", "UNKNOWN"]),
    countries: z.array(z.string().refine(isCountryCode, "Unknown country.")).max(60),
    sources: z
      .array(
        z.object({
          url: httpUrl,
          title: z.string().trim().min(1, "Each source needs a title.").max(300),
          publisher: optionalText(200),
        }),
      )
      .max(30),
    timeline: z
      .array(
        z.object({
          date: z.date(),
          precision,
          description: z.string().trim().min(3, "Each timeline entry needs a description.").max(500),
        }),
      )
      .max(50),
  })
  .superRefine((value, ctx) => {
    const allowed: readonly string[] = ATTACK_TYPES_BY_CATEGORY[value.category];
    if (!allowed.includes(value.attackType))
      ctx.addIssue({ code: "custom", message: "This attack type does not belong to the chosen category." });
    if (value.geoScope === "COUNTRY" && value.countries.length === 0)
      ctx.addIssue({ code: "custom", message: "Choose at least one country, or set the scope to Global or Unknown." });
    if (new Set(value.sources.map((s) => s.url)).size !== value.sources.length)
      ctx.addIssue({ code: "custom", message: "The same source address is listed twice." });
  })
  .transform((value) => ({
    ...value,
    countries: value.geoScope === "COUNTRY" ? [...new Set(value.countries)].sort() : [],
    occurredAtPrecision: value.occurredAt ? value.occurredAtPrecision : ("UNKNOWN" as const),
    occurredAt: value.occurredAtPrecision === "UNKNOWN" ? null : value.occurredAt,
  }));

export type IncidentInput = z.output<typeof incidentInput>;
export type IncidentInputRaw = z.input<typeof incidentInput>;

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Read the incident form. Throws a ZodError with a plain message when something is wrong. */
export function parseIncidentForm(form: FormData): IncidentInput {
  const people = text(form, "peopleAffected").replace(/[,\s]/g, "");
  const loss = text(form, "financialLossUsd").replace(/[,\s$]/g, "");
  if (people !== "" && !/^\d{1,11}$/.test(people))
    throw new z.ZodError([{ code: "custom", message: "People affected must be a whole number, or empty if unknown.", path: ["peopleAffected"] }]);
  if (loss !== "" && !/^\d{1,16}$/.test(loss))
    throw new z.ZodError([{ code: "custom", message: "Financial loss must be a whole number of US dollars, or empty if unknown.", path: ["financialLossUsd"] }]);

  const sources: IncidentInputRaw["sources"] = [];
  const urls = form.getAll("sourceUrl").map(String);
  const titles = form.getAll("sourceTitle").map(String);
  const publishers = form.getAll("sourcePublisher").map(String);
  urls.forEach((url, i) => {
    if (url.trim() === "") return; // an empty row is simply left out
    sources.push({ url, title: titles[i] ?? "", publisher: publishers[i] ?? "" });
  });

  const timeline: IncidentInputRaw["timeline"] = [];
  const dates = form.getAll("timelineDate").map(String);
  const descriptions = form.getAll("timelineDescription").map(String);
  dates.forEach((raw, i) => {
    const description = descriptions[i] ?? "";
    if (raw.trim() === "" && description.trim() === "") return;
    const date = parseDate(raw);
    if (!date)
      throw new z.ZodError([{ code: "custom", message: "Each timeline entry needs a date.", path: ["timeline"] }]);
    timeline.push({ date, precision: "DAY", description });
  });

  const sector = text(form, "sector");
  const override = text(form, "severityOverride");
  return incidentInput.parse({
    title: text(form, "title"),
    summary: text(form, "summary"),
    category: text(form, "category"),
    attackType: text(form, "attackType"),
    sector: sector === "" ? null : sector,
    impact: text(form, "impact"),
    protectionAdvice: text(form, "protectionAdvice"),
    peopleAffected: people === "" ? null : Number(people),
    financialLossUsd: loss === "" ? null : BigInt(loss),
    safetyImpact: text(form, "safetyImpact") || "UNKNOWN",
    severityOverride: override === "" ? null : override,
    severityOverrideReason: text(form, "severityOverrideReason"),
    confidence: text(form, "confidence") || "LOW",
    occurredAt: parseDate(text(form, "occurredAt")),
    occurredAtPrecision: text(form, "occurredAtPrecision") || "UNKNOWN",
    geoScope: text(form, "geoScope") || "UNKNOWN",
    countries: form.getAll("countries").map(String).filter(Boolean),
    sources,
    timeline,
  });
}

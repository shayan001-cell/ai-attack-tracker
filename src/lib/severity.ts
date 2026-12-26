// Severity rules, published on the Methodology page.
// An incident takes the HIGHEST level reached by any one of three factors.
// A factor that is unknown does not count.

export type SeverityLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type SafetyImpactLevel =
  | "UNKNOWN"
  | "NONE"
  | "WELLBEING_RISK"
  | "PHYSICAL_HARM_OR_ESSENTIAL_SERVICE"
  | "DEATH_OR_CRITICAL_INFRASTRUCTURE";

const ORDER: SeverityLevel[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

export const SEVERITY_LABEL: Record<SeverityLevel, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  CRITICAL: "Critical",
};

export const SAFETY_LABEL: Record<SafetyImpactLevel, string> = {
  UNKNOWN: "Unknown",
  NONE: "None",
  WELLBEING_RISK: "Risk to wellbeing, no physical harm",
  PHYSICAL_HARM_OR_ESSENTIAL_SERVICE: "Physical harm, or an essential service disrupted",
  DEATH_OR_CRITICAL_INFRASTRUCTURE: "Death, or a threat to life or critical infrastructure",
};

export function severityFromPeople(people: number | null): SeverityLevel | null {
  if (people === null) return null;
  if (people >= 1_000_000) return "CRITICAL";
  if (people >= 10_000) return "HIGH";
  if (people >= 100) return "MEDIUM";
  return "LOW";
}

export function severityFromLoss(usd: bigint | number | null): SeverityLevel | null {
  if (usd === null) return null;
  const value = BigInt(usd);
  if (value >= BigInt(50_000_000)) return "CRITICAL";
  if (value >= BigInt(1_000_000)) return "HIGH";
  if (value >= BigInt(10_000)) return "MEDIUM";
  return "LOW";
}

export function severityFromSafety(safety: SafetyImpactLevel): SeverityLevel | null {
  switch (safety) {
    case "UNKNOWN":
      return null;
    case "NONE":
      return "LOW";
    case "WELLBEING_RISK":
      return "MEDIUM";
    case "PHYSICAL_HARM_OR_ESSENTIAL_SERVICE":
      return "HIGH";
    case "DEATH_OR_CRITICAL_INFRASTRUCTURE":
      return "CRITICAL";
  }
}

/** The level the rules give, or null when all three factors are unknown. */
export function computeSeverity(factors: {
  peopleAffected: number | null;
  financialLossUsd: bigint | number | null;
  safetyImpact: SafetyImpactLevel;
}): SeverityLevel | null {
  const levels = [
    severityFromPeople(factors.peopleAffected),
    severityFromLoss(factors.financialLossUsd),
    severityFromSafety(factors.safetyImpact),
  ].filter((level): level is SeverityLevel => level !== null);
  if (levels.length === 0) return null;
  return levels.reduce((a, b) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a));
}

/** High and Critical incidents need two different reviewers. */
export function requiredApprovals(severity: SeverityLevel | null): number {
  return severity === "HIGH" || severity === "CRITICAL" ? 2 : 1;
}

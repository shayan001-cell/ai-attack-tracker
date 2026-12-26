// Plain-language labels for stored values.

export const STATUS_LABEL = {
  NEW: "New",
  IN_REVIEW: "In review",
  VERIFIED: "Verified",
  REJECTED: "Rejected",
  MERGED: "Merged",
} as const;

export const CATEGORY_LABEL = {
  USING_AI: "Attack using AI",
  ON_AI: "Attack on an AI system",
} as const;

export const ATTACK_TYPE_LABEL = {
  DEEPFAKE_FRAUD: "Deepfake fraud",
  VOICE_CLONING: "Voice cloning",
  AI_PHISHING: "AI phishing",
  AI_MALWARE: "AI-written malware",
  AUTOMATED_DISINFORMATION: "Automated disinformation",
  PROMPT_INJECTION: "Prompt injection",
  JAILBREAK: "Jailbreak",
  DATA_POISONING: "Data poisoning",
  MODEL_THEFT: "Model theft",
  AI_SUPPLY_CHAIN: "AI supply-chain compromise",
  OTHER: "Other",
} as const;

/** Which attack types belong to which category. OTHER fits both. */
export const ATTACK_TYPES_BY_CATEGORY = {
  USING_AI: ["DEEPFAKE_FRAUD", "VOICE_CLONING", "AI_PHISHING", "AI_MALWARE", "AUTOMATED_DISINFORMATION", "OTHER"],
  ON_AI: ["PROMPT_INJECTION", "JAILBREAK", "DATA_POISONING", "MODEL_THEFT", "AI_SUPPLY_CHAIN", "OTHER"],
} as const;

export const CONFIDENCE_LABEL = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" } as const;

export const ORIGIN_LABEL = {
  AI: "Drafted by AI",
  PUBLIC: "Reported by the public",
  MANUAL: "Entered by a reviewer",
} as const;

export const GEO_SCOPE_LABEL = {
  COUNTRY: "Specific countries",
  GLOBAL: "Global",
  UNKNOWN: "Unknown",
} as const;

export const PRECISION_LABEL = {
  DAY: "Exact day",
  MONTH: "Month only",
  YEAR: "Year only",
  UNKNOWN: "Unknown",
} as const;

export const SECTORS = [
  "Finance",
  "Healthcare",
  "Government",
  "Education",
  "Technology",
  "Media",
  "Retail",
  "Energy",
  "Transport",
  "Telecommunications",
  "Manufacturing",
  "Individuals",
  "Other",
] as const;

/** Fields a reviewer can edit, with the label shown in the change history. */
export const FIELD_LABEL: Record<string, string> = {
  title: "Title",
  summary: "Summary",
  category: "Category",
  attackType: "Attack type",
  sector: "Sector",
  impact: "Impact",
  protectionAdvice: "How to protect yourself",
  peopleAffected: "People affected",
  financialLossUsd: "Financial loss (USD)",
  safetyImpact: "Safety impact",
  severity: "Severity",
  severityOverrideReason: "Reason for the severity level",
  confidence: "Confidence",
  occurredAt: "Date of the incident",
  occurredAtPrecision: "Date precision",
  geoScope: "Geographic scope",
  countries: "Affected countries",
  sources: "Sources",
  timeline: "Timeline",
};

/** Plain names for the actions recorded in the audit log. */
export const ACTION_LABEL: Record<string, string> = {
  "incident.create": "Incident created",
  "incident.sample_seed": "Sample incident loaded",
  "incident.start_review": "Moved to In review",
  "incident.edit": "Incident edited",
  "incident.approve": "Approved",
  "incident.verify": "Verified and published",
  "incident.reject": "Rejected",
  "incident.merge": "Merged into another incident",
  "incident.sources_merged_in": "Sources added from a merged duplicate",
  "incident.reopen": "Reopened for review",
  "invite.create": "Invitation created",
  "invite.revoke": "Invitation cancelled",
  "invite.accept": "Invitation accepted",
  "user.first_admin_setup": "First admin account created",
  "user.role_change": "Role changed",
  "user.enable": "Account enabled",
  "user.disable": "Account disabled",
};

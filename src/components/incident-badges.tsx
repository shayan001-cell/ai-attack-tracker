import { STATUS_LABEL } from "@/lib/labels";
import { SEVERITY_LABEL, type SeverityLevel } from "@/lib/severity";
import { Badge } from "./ui";

export function SeverityBadge({ severity }: { severity: SeverityLevel | null }) {
  if (!severity) return <Badge>Severity not set</Badge>;
  const tone = severity === "CRITICAL" || severity === "HIGH" ? "bad" : severity === "MEDIUM" ? "warn" : "neutral";
  return <Badge tone={tone}>{SEVERITY_LABEL[severity]} severity</Badge>;
}

export function StatusBadge({ status }: { status: keyof typeof STATUS_LABEL }) {
  const tone = status === "VERIFIED" ? "good" : status === "REJECTED" ? "bad" : status === "IN_REVIEW" ? "warn" : "neutral";
  return <Badge tone={tone}>{STATUS_LABEL[status]}</Badge>;
}

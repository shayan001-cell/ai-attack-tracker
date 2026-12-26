import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import type { IncidentInputRaw } from "@/lib/incident-input";
import { PermissionError } from "@/lib/permissions";
import { getPublicIncidentBySlug, listPublicIncidents } from "@/lib/public-incidents";
import {
  APPROVAL_CHECKS,
  approveIncident,
  createIncident,
  editIncident,
  getIncidentForReview,
  listAudit,
  listQueue,
  mergeIncident,
  rejectIncident,
  reopenIncident,
  startReview,
} from "@/lib/review";
import { computeSeverity, requiredApprovals } from "@/lib/severity";
import { UserError } from "@/lib/users";
import { makeActor, resetDatabase } from "./helpers";

const ALL_CHECKS = APPROVAL_CHECKS.map((c) => c.key);

function input(overrides: Partial<IncidentInputRaw> = {}): IncidentInputRaw {
  return {
    title: "Chatbot tricked by hidden text",
    summary: "A support chatbot followed hidden text on a web page and showed a misleading link.",
    category: "ON_AI",
    attackType: "PROMPT_INJECTION",
    sector: "Retail",
    impact: "",
    protectionAdvice: "",
    peopleAffected: 50,
    financialLossUsd: null,
    safetyImpact: "NONE",
    severityOverride: null,
    severityOverrideReason: "",
    confidence: "MEDIUM",
    occurredAt: null,
    occurredAtPrecision: "UNKNOWN",
    geoScope: "COUNTRY",
    countries: ["US"],
    sources: [{ url: "https://example.org/report", title: "Report", publisher: "Example" }],
    timeline: [],
    ...overrides,
  };
}

const HIGH = { peopleAffected: 25_000 };

async function publicSlugs() {
  return (await listPublicIncidents({ take: 100 })).map((i) => i.slug);
}

beforeEach(async () => {
  await resetDatabase();
  process.env.DEMO_MODE = "false";
});
afterEach(() => {
  delete process.env.DEMO_MODE;
});

describe("severity rules", () => {
  it("takes the highest level from any one factor and ignores unknown factors", () => {
    expect(computeSeverity({ peopleAffected: 50, financialLossUsd: null, safetyImpact: "UNKNOWN" })).toBe("LOW");
    expect(computeSeverity({ peopleAffected: 50, financialLossUsd: 20_000, safetyImpact: "NONE" })).toBe("MEDIUM");
    expect(computeSeverity({ peopleAffected: 10_000, financialLossUsd: 5, safetyImpact: "NONE" })).toBe("HIGH");
    expect(computeSeverity({ peopleAffected: 1, financialLossUsd: 50_000_000, safetyImpact: "NONE" })).toBe("CRITICAL");
    expect(computeSeverity({ peopleAffected: null, financialLossUsd: null, safetyImpact: "DEATH_OR_CRITICAL_INFRASTRUCTURE" })).toBe("CRITICAL");
    expect(computeSeverity({ peopleAffected: null, financialLossUsd: null, safetyImpact: "UNKNOWN" })).toBeNull();
  });

  it("needs two approvals for High and Critical only", () => {
    expect([requiredApprovals("LOW"), requiredApprovals("MEDIUM"), requiredApprovals("HIGH"), requiredApprovals("CRITICAL")]).toEqual([1, 1, 2, 2]);
  });
});

describe("only reviewers can use the review tools", () => {
  it("refuses signed-out callers and staff without two-factor", async () => {
    const reviewer = await makeActor("REVIEWER");
    const incident = await createIncident(reviewer, input());
    const noTwoFactor = await makeActor("REVIEWER", { twoFactorEnabled: false });
    for (const actor of [null, noTwoFactor]) {
      await expect(createIncident(actor, input())).rejects.toThrow(PermissionError);
      await expect(approveIncident(actor, incident.id, { confirmed: ALL_CHECKS })).rejects.toThrow(PermissionError);
      await expect(editIncident(actor, incident.id, input({ title: "Changed title" }), { reason: "x y z" })).rejects.toThrow(PermissionError);
      await expect(rejectIncident(actor, incident.id, "reason")).rejects.toThrow(PermissionError);
      await expect(reopenIncident(actor, incident.id, "reason")).rejects.toThrow(PermissionError);
      await expect(listQueue(actor, "NEW")).rejects.toThrow(PermissionError);
      await expect(listAudit(actor)).rejects.toThrow(PermissionError);
      await expect(getIncidentForReview(actor, incident.id)).rejects.toThrow(PermissionError);
    }
    expect((await prisma.incident.findUniqueOrThrow({ where: { id: incident.id } })).status).toBe("NEW");
  });
});

describe("nothing is published without approval", () => {
  it("keeps New and In review incidents off the public site", async () => {
    const reviewer = await makeActor("REVIEWER");
    const incident = await createIncident(reviewer, input());
    expect(incident.status).toBe("NEW");
    expect(await publicSlugs()).toEqual([]);
    await startReview(reviewer, incident.id);
    expect(await publicSlugs()).toEqual([]);
    expect(await getPublicIncidentBySlug(incident.slug)).toBeNull();
  });

  it("publishes a Low incident after one approval", async () => {
    const reviewer = await makeActor("REVIEWER");
    const incident = await createIncident(reviewer, input());
    const result = await approveIncident(reviewer, incident.id, { confirmed: ALL_CHECKS });
    expect(result).toMatchObject({ published: true, approvals: 1, approvalsNeeded: 1 });
    expect(await publicSlugs()).toEqual([incident.slug]);
  });

  it("refuses approval unless every confirmation is ticked", async () => {
    const reviewer = await makeActor("REVIEWER");
    const incident = await createIncident(reviewer, input());
    await expect(approveIncident(reviewer, incident.id, { confirmed: ALL_CHECKS.slice(1) })).rejects.toThrow(/Tick every/);
    await expect(approveIncident(reviewer, incident.id, { confirmed: [] })).rejects.toThrow(UserError);
    expect(await publicSlugs()).toEqual([]);
  });

  it("refuses approval without a source or without a severity", async () => {
    const reviewer = await makeActor("REVIEWER");
    const noSource = await createIncident(reviewer, input({ sources: [] }));
    await expect(approveIncident(reviewer, noSource.id, { confirmed: ALL_CHECKS })).rejects.toThrow(/source/);
    const noSeverity = await createIncident(reviewer, input({ peopleAffected: null, safetyImpact: "UNKNOWN" }));
    await expect(approveIncident(reviewer, noSeverity.id, { confirmed: ALL_CHECKS })).rejects.toThrow(/severity/);
    expect(await publicSlugs()).toEqual([]);
  });
});

describe("High and Critical need two different reviewers", () => {
  it("stays unpublished after one approval and publishes after a second person approves", async () => {
    const first = await makeActor("REVIEWER");
    const second = await makeActor("ADMIN");
    const incident = await createIncident(first, input(HIGH));
    expect(incident.severity).toBe("HIGH");

    const one = await approveIncident(first, incident.id, { confirmed: ALL_CHECKS });
    expect(one).toMatchObject({ published: false, approvals: 1, approvalsNeeded: 2 });
    expect(await publicSlugs()).toEqual([]);

    await expect(approveIncident(first, incident.id, { confirmed: ALL_CHECKS })).rejects.toThrow(/already approved/);
    expect(await publicSlugs()).toEqual([]);

    const two = await approveIncident(second, incident.id, { confirmed: ALL_CHECKS });
    expect(two).toMatchObject({ published: true, approvals: 2 });
    expect(await publicSlugs()).toEqual([incident.slug]);
  });

  it("cancels earlier approvals when the text is edited", async () => {
    const first = await makeActor("REVIEWER");
    const second = await makeActor("REVIEWER");
    const incident = await createIncident(first, input(HIGH));
    await approveIncident(first, incident.id, { confirmed: ALL_CHECKS });
    await editIncident(second, incident.id, input({ ...HIGH, summary: "A corrected summary that is long enough to pass." }), { reason: "Fixed the summary" });

    const afterEdit = await approveIncident(second, incident.id, { confirmed: ALL_CHECKS });
    expect(afterEdit).toMatchObject({ published: false, approvals: 1, approvalsNeeded: 2 });
    expect(await publicSlugs()).toEqual([]);
    const final = await approveIncident(first, incident.id, { confirmed: ALL_CHECKS });
    expect(final.published).toBe(true);
  });

  it("applies the rule when an edit raises a Low incident to Critical", async () => {
    const first = await makeActor("REVIEWER");
    const incident = await createIncident(first, input());
    await editIncident(first, incident.id, input({ financialLossUsd: BigInt(60_000_000) }), { reason: "Loss confirmed" });
    const result = await approveIncident(first, incident.id, { confirmed: ALL_CHECKS });
    expect(result).toMatchObject({ published: false, approvalsNeeded: 2 });
  });
});

describe("editing", () => {
  it("raises the version, saves a revision and records before and after in the audit log", async () => {
    const reviewer = await makeActor("REVIEWER");
    const incident = await createIncident(reviewer, input());
    const result = await editIncident(reviewer, incident.id, input({ title: "A clearer title for this" }), {
      reason: "Clearer title",
      publicNote: "Title clarified",
    });
    expect(result).toMatchObject({ version: 2, changed: ["title"] });
    const revisions = await prisma.incidentRevision.findMany({ where: { incidentId: incident.id }, orderBy: { version: "asc" } });
    expect(revisions.map((r) => r.version)).toEqual([1, 2]);
    expect(revisions[1]).toMatchObject({ reason: "Clearer title", publicNote: "Title clarified", changedById: reviewer.id });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "incident.edit" } });
    expect(log).toMatchObject({ actorId: reviewer.id, reason: "Clearer title" });
    expect(log.before).toMatchObject({ title: "Chatbot tricked by hidden text" });
    expect(log.after).toMatchObject({ title: "A clearer title for this" });
  });

  it("needs a reason and a real change", async () => {
    const reviewer = await makeActor("REVIEWER");
    const incident = await createIncident(reviewer, input());
    await expect(editIncident(reviewer, incident.id, input({ title: "Another title here" }), { reason: " " })).rejects.toThrow(/reason/);
    await expect(editIncident(reviewer, incident.id, input(), { reason: "No change" })).rejects.toThrow(/Nothing was changed/);
  });

  it("removes the AI-filled mark from a field once a person edits it", async () => {
    const reviewer = await makeActor("REVIEWER");
    const incident = await createIncident(reviewer, input());
    await prisma.incident.update({ where: { id: incident.id }, data: { aiFilledFields: ["title", "summary"] } });
    await editIncident(reviewer, incident.id, input({ title: "A human-written title" }), { reason: "Rewrote title" });
    expect((await prisma.incident.findUniqueOrThrow({ where: { id: incident.id } })).aiFilledFields).toEqual(["summary"]);
  });

  it("asks for a reason when the reviewer picks a severity with all facts unknown", async () => {
    const reviewer = await makeActor("REVIEWER");
    const unknown = { peopleAffected: null, safetyImpact: "UNKNOWN" as const };
    await expect(createIncident(reviewer, input({ ...unknown, severityOverride: "HIGH" }))).rejects.toThrow(/explain why/);
    const incident = await createIncident(reviewer, input({ ...unknown, severityOverride: "HIGH", severityOverrideReason: "Named in a regulator warning" }));
    expect(incident).toMatchObject({ severity: "HIGH", severityOverrideReason: "Named in a regulator warning" });
  });

  it("ignores a reviewer's override when the rules give a level", async () => {
    const reviewer = await makeActor("REVIEWER");
    const incident = await createIncident(reviewer, input({ ...HIGH, severityOverride: "LOW", severityOverrideReason: "Trying to avoid a second review" }));
    expect(incident.severity).toBe("HIGH");
  });

  it("rejects bad input", async () => {
    const reviewer = await makeActor("REVIEWER");
    await expect(createIncident(reviewer, input({ sources: [{ url: "javascript:alert(1)", title: "x", publisher: "" }] }))).rejects.toThrow();
    await expect(createIncident(reviewer, input({ countries: ["XX"] }))).rejects.toThrow();
    await expect(createIncident(reviewer, input({ category: "USING_AI" }))).rejects.toThrow();
    await expect(createIncident(reviewer, input({ title: "abc" }))).rejects.toThrow();
  });
});

describe("reject, merge and reopen", () => {
  it("rejects with a reason and keeps the record", async () => {
    const reviewer = await makeActor("REVIEWER");
    const incident = await createIncident(reviewer, input());
    await expect(rejectIncident(reviewer, incident.id, "")).rejects.toThrow(/reason/);
    await rejectIncident(reviewer, incident.id, "Not an AI-related attack");
    expect((await prisma.incident.findUniqueOrThrow({ where: { id: incident.id } })).status).toBe("REJECTED");
    expect(await publicSlugs()).toEqual([]);
    await expect(approveIncident(reviewer, incident.id, { confirmed: ALL_CHECKS })).rejects.toThrow(UserError);
  });

  it("merges a duplicate and copies its sources into an unpublished target", async () => {
    const reviewer = await makeActor("REVIEWER");
    const target = await createIncident(reviewer, input());
    const duplicate = await createIncident(reviewer, input({ sources: [{ url: "https://example.org/second", title: "Second", publisher: "" }] }));
    await expect(mergeIncident(reviewer, duplicate.id, duplicate.id, "Same thing")).rejects.toThrow(/itself/);
    const result = await mergeIncident(reviewer, duplicate.id, target.id, "Same event");
    expect(result.copiedSources).toBe(1);
    const merged = await prisma.incident.findUniqueOrThrow({ where: { id: duplicate.id } });
    expect(merged).toMatchObject({ status: "MERGED", mergedIntoId: target.id });
    const updated = await prisma.incident.findUniqueOrThrow({ where: { id: target.id }, include: { sources: true } });
    expect(updated.sources.map((s) => s.url).sort()).toEqual(["https://example.org/report", "https://example.org/second"]);
    expect(updated.version).toBe(2);
    expect(await publicSlugs()).toEqual([]);
  });

  it("adds nothing to a published incident when a duplicate is merged into it", async () => {
    const reviewer = await makeActor("REVIEWER");
    const target = await createIncident(reviewer, input());
    await approveIncident(reviewer, target.id, { confirmed: ALL_CHECKS });
    const duplicate = await createIncident(reviewer, input({ sources: [{ url: "https://example.org/unreviewed", title: "Unreviewed", publisher: "" }] }));
    const result = await mergeIncident(reviewer, duplicate.id, target.id, "Same event");
    expect(result.copiedSources).toBe(0);
    const published = await getPublicIncidentBySlug(target.slug);
    expect(published?.sources.map((s) => s.url)).toEqual(["https://example.org/report"]);
    expect(await publicSlugs()).toEqual([target.slug]);
  });

  it("takes a reopened incident off the public site until it is approved again", async () => {
    const reviewer = await makeActor("REVIEWER");
    const incident = await createIncident(reviewer, input());
    await approveIncident(reviewer, incident.id, { confirmed: ALL_CHECKS });
    expect(await publicSlugs()).toEqual([incident.slug]);
    await reopenIncident(reviewer, incident.id, "A reader reported an error");
    expect(await publicSlugs()).toEqual([]);
    const again = await approveIncident(reviewer, incident.id, { confirmed: ALL_CHECKS });
    expect(again.published).toBe(true);
  });
});

describe("audit log", () => {
  it("records who did what, when and why for a whole review", async () => {
    const first = await makeActor("REVIEWER");
    const second = await makeActor("REVIEWER");
    const incident = await createIncident(first, input(HIGH));
    await startReview(first, incident.id);
    await approveIncident(first, incident.id, { confirmed: ALL_CHECKS, note: "Checked both sources" });
    await approveIncident(second, incident.id, { confirmed: ALL_CHECKS });
    await reopenIncident(second, incident.id, "Reader reported an error");

    const { rows, total } = await listAudit(first, { entityType: "Incident" });
    expect(total).toBe(rows.length);
    expect(rows.map((r) => r.action).reverse()).toEqual([
      "incident.create",
      "incident.start_review",
      "incident.approve",
      "incident.approve",
      "incident.verify",
      "incident.reopen",
    ]);
    expect(rows.every((r) => r.entityId === incident.id && r.createdAt instanceof Date)).toBe(true);
    expect(rows.find((r) => r.action === "incident.reopen")).toMatchObject({ actorId: second.id, reason: "Reader reported an error" });
    expect(rows.filter((r) => r.action === "incident.approve").map((r) => r.actorId).sort()).toEqual([first.id, second.id].sort());
  });
});

describe("sample and real data stay apart in the review tools", () => {
  it("hides real incidents in demo mode and sample incidents in normal mode", async () => {
    const reviewer = await makeActor("REVIEWER");
    const real = await createIncident(reviewer, input());
    process.env.DEMO_MODE = "true";
    const sample = await createIncident(reviewer, input({ title: "A sample incident title" }));
    expect(sample.isSample).toBe(true);
    expect((await listQueue(reviewer, "NEW")).map((i) => i.id)).toEqual([sample.id]);
    expect(await getIncidentForReview(reviewer, real.id)).toBeNull();
    await expect(approveIncident(reviewer, real.id, { confirmed: ALL_CHECKS })).rejects.toThrow(/not found/);
    await expect(mergeIncident(reviewer, sample.id, real.id, "Mixing data")).rejects.toThrow(/not found/);
    process.env.DEMO_MODE = "false";
    expect((await listQueue(reviewer, "NEW")).map((i) => i.id)).toEqual([real.id]);
  });
});

import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "./audit";
import { prisma } from "./db";
import { isDemoMode } from "./env";
import { incidentInput, type IncidentInput, type IncidentInputRaw } from "./incident-input";
import { assertCan, type Actor } from "./permissions";
import { computeSeverity, requiredApprovals, type SeverityLevel } from "./severity";
import { UserError } from "./users";

// The review workflow. Status flow: New -> In review -> Verified, Rejected or Merged.
// Every function checks the reviewer role itself and writes to the audit log.
// Nothing here is reachable by the public: public pages use public-incidents.ts.

type Tx = Prisma.TransactionClient;
type Status = "NEW" | "IN_REVIEW" | "VERIFIED" | "REJECTED" | "MERGED";

/** What a reviewer must confirm before approving. All must be ticked. */
export const APPROVAL_CHECKS = [
  { key: "sourcesChecked", label: "I opened the sources and the summary matches what they say." },
  { key: "noExploit", label: "It contains no working exploit, malicious prompt or step-by-step attack instructions." },
  { key: "noPersonalData", label: "It contains no personal data about victims." },
  { key: "noUnprovenAccusation", label: "It makes no unproven accusation against a named person or group." },
] as const;

const contentInclude = {
  countries: true,
  sources: { orderBy: { createdAt: "asc" } },
  timeline: { orderBy: { date: "asc" } },
} satisfies Prisma.IncidentInclude;

type IncidentWithContent = Prisma.IncidentGetPayload<{ include: typeof contentInclude }>;

/** A plain, JSON-safe copy of an incident's content, stored with every revision. */
export function snapshotOf(incident: IncidentWithContent) {
  return {
    title: incident.title,
    summary: incident.summary,
    category: incident.category,
    attackType: incident.attackType,
    sector: incident.sector,
    impact: incident.impact,
    protectionAdvice: incident.protectionAdvice,
    peopleAffected: incident.peopleAffected,
    financialLossUsd: incident.financialLossUsd === null ? null : incident.financialLossUsd.toString(),
    safetyImpact: incident.safetyImpact,
    severity: incident.severity,
    severityOverrideReason: incident.severityOverrideReason,
    confidence: incident.confidence,
    occurredAt: incident.occurredAt ? incident.occurredAt.toISOString().slice(0, 10) : null,
    occurredAtPrecision: incident.occurredAtPrecision,
    geoScope: incident.geoScope,
    countries: incident.countries.map((c) => c.countryCode).sort(),
    sources: incident.sources.map((s) => ({ url: s.url, title: s.title, publisher: s.publisher })),
    timeline: incident.timeline.map((t) => ({
      date: t.date.toISOString().slice(0, 10),
      description: t.description,
    })),
  };
}

export type IncidentSnapshot = ReturnType<typeof snapshotOf>;

function changedFields(before: IncidentSnapshot, after: IncidentSnapshot): (keyof IncidentSnapshot)[] {
  return (Object.keys(after) as (keyof IncidentSnapshot)[]).filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
}

function pick(snapshot: IncidentSnapshot, keys: (keyof IncidentSnapshot)[]) {
  return Object.fromEntries(keys.map((key) => [key, snapshot[key]])) as Prisma.InputJsonObject;
}

function requireReason(reason: string): string {
  const clean = reason.trim();
  if (clean.length < 3) throw new UserError("Give a reason. It is recorded in the audit log.");
  if (clean.length > 1000) throw new UserError("Keep the reason under 1,000 characters.");
  return clean;
}

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70)
    .replace(/-+$/, "");
  return `${base || "incident"}-${randomBytes(3).toString("hex")}`;
}

/** Lock the incident row for this transaction and load it. Sample and real data never mix. */
async function lockIncident(tx: Tx, id: string): Promise<IncidentWithContent> {
  await tx.$queryRaw`SELECT id FROM "Incident" WHERE id = ${id} FOR UPDATE`;
  const incident = await tx.incident.findUnique({ where: { id }, include: contentInclude });
  if (!incident || incident.isSample !== isDemoMode()) throw new UserError("Incident not found.");
  return incident;
}

function resolveSeverity(input: IncidentInput): { severity: SeverityLevel | null; reason: string | null } {
  const computed = computeSeverity(input);
  if (computed) return { severity: computed, reason: null };
  if (!input.severityOverride) return { severity: null, reason: null };
  if (!input.severityOverrideReason)
    throw new UserError(
      "People affected, financial loss and safety impact are all unknown, so explain why you chose this severity.",
    );
  return { severity: input.severityOverride, reason: input.severityOverrideReason };
}

async function writeContent(tx: Tx, id: string, input: IncidentInput, existing?: IncidentWithContent) {
  const { severity, reason } = resolveSeverity(input);
  await tx.incident.update({
    where: { id },
    data: {
      title: input.title,
      summary: input.summary,
      category: input.category,
      attackType: input.attackType,
      sector: input.sector,
      impact: input.impact,
      protectionAdvice: input.protectionAdvice,
      peopleAffected: input.peopleAffected,
      financialLossUsd: input.financialLossUsd,
      safetyImpact: input.safetyImpact,
      severity,
      severityOverrideReason: reason,
      confidence: input.confidence,
      occurredAt: input.occurredAt,
      occurredAtPrecision: input.occurredAtPrecision,
      geoScope: input.geoScope,
    },
  });

  await tx.incidentCountry.deleteMany({ where: { incidentId: id } });
  if (input.countries.length > 0)
    await tx.incidentCountry.createMany({
      data: input.countries.map((countryCode) => ({ incidentId: id, countryCode })),
    });

  // Keep existing source rows (and their link to the collected item) when the address is unchanged.
  const keep = new Map((existing?.sources ?? []).map((s) => [s.url, s]));
  const wanted = new Set(input.sources.map((s) => s.url));
  await tx.incidentSource.deleteMany({ where: { incidentId: id, url: { notIn: [...wanted] } } });
  for (const source of input.sources) {
    const current = keep.get(source.url);
    if (current)
      await tx.incidentSource.update({
        where: { id: current.id },
        data: { title: source.title, publisher: source.publisher },
      });
    else await tx.incidentSource.create({ data: { incidentId: id, ...source } });
  }

  await tx.timelineEvent.deleteMany({ where: { incidentId: id } });
  if (input.timeline.length > 0)
    await tx.timelineEvent.createMany({ data: input.timeline.map((t) => ({ incidentId: id, ...t })) });
}

async function saveRevision(
  tx: Tx,
  incidentId: string,
  version: number,
  snapshot: IncidentSnapshot,
  actorId: string | null,
  reason: string,
  publicNote: string | null,
) {
  await tx.incidentRevision.create({
    data: { incidentId, version, snapshot, changedById: actorId, reason, publicNote },
  });
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export const QUEUE_STATUSES: Status[] = ["NEW", "IN_REVIEW", "VERIFIED", "REJECTED", "MERGED"];

export async function getQueueCounts(actor: Actor | null) {
  assertCan(actor, "REVIEWER");
  const rows = await prisma.incident.groupBy({
    by: ["status"],
    where: { isSample: isDemoMode() },
    _count: { _all: true },
  });
  const counts = Object.fromEntries(QUEUE_STATUSES.map((s) => [s, 0])) as Record<Status, number>;
  for (const row of rows) counts[row.status] = row._count._all;
  return counts;
}

export const QUEUE_PAGE_SIZE = 25;

export async function listQueue(actor: Actor | null, status: Status, page = 1) {
  assertCan(actor, "REVIEWER");
  const incidents = await prisma.incident.findMany({
    where: { status, isSample: isDemoMode() },
    orderBy: status === "NEW" || status === "IN_REVIEW" ? { createdAt: "asc" } : { updatedAt: "desc" },
    take: QUEUE_PAGE_SIZE,
    skip: (Math.max(1, page) - 1) * QUEUE_PAGE_SIZE,
    select: {
      id: true,
      title: true,
      status: true,
      attackType: true,
      severity: true,
      origin: true,
      version: true,
      createdAt: true,
      updatedAt: true,
      approvals: { select: { incidentVersion: true, decision: true } },
    },
  });
  return incidents.map(({ approvals, ...incident }) => ({
    ...incident,
    approvalCount: approvals.filter((a) => a.incidentVersion === incident.version && a.decision === "APPROVE").length,
    approvalsNeeded: requiredApprovals(incident.severity),
  }));
}

export async function getIncidentForReview(actor: Actor | null, id: string) {
  assertCan(actor, "REVIEWER");
  const incident = await prisma.incident.findUnique({
    where: { id },
    include: {
      countries: true,
      sources: {
        orderBy: { createdAt: "asc" },
        include: {
          source: { select: { name: true, creditLine: true, licence: true } },
          rawItem: {
            select: { id: true, title: true, excerpt: true, url: true, publishedAt: true, fetchedAt: true },
          },
        },
      },
      timeline: { orderBy: { date: "asc" } },
      approvals: { orderBy: { createdAt: "asc" }, include: { reviewer: { select: { name: true } } } },
      revisions: { orderBy: { version: "desc" }, include: { changedBy: { select: { name: true } } } },
      mergedInto: { select: { id: true, title: true } },
      reports: { where: { type: "NEW_INCIDENT" }, select: { description: true, sourceUrls: true, createdAt: true } },
    },
  });
  if (!incident || incident.isSample !== isDemoMode()) return null;
  const currentApprovals = incident.approvals.filter(
    (a) => a.incidentVersion === incident.version && a.decision === "APPROVE",
  );
  return {
    incident,
    currentApprovals,
    approvalsNeeded: requiredApprovals(incident.severity),
    actorHasApproved: currentApprovals.some((a) => a.reviewerId === actor.id),
  };
}

export async function getIncidentHistory(actor: Actor | null, id: string) {
  assertCan(actor, "REVIEWER");
  return prisma.auditLog.findMany({
    where: { entityType: "Incident", entityId: id },
    orderBy: { createdAt: "desc" },
    include: { actor: { select: { name: true } } },
    take: 200,
  });
}

export async function listMergeTargets(actor: Actor | null, excludeId: string) {
  assertCan(actor, "REVIEWER");
  return prisma.incident.findMany({
    where: {
      id: { not: excludeId },
      isSample: isDemoMode(),
      status: { in: ["NEW", "IN_REVIEW", "VERIFIED"] },
    },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: { id: true, title: true, status: true },
  });
}

// ---------------------------------------------------------------------------
// Changing
// ---------------------------------------------------------------------------

/** A reviewer adds an incident by hand. It still goes through review like any other. */
export async function createIncident(actor: Actor | null, raw: IncidentInputRaw | IncidentInput) {
  assertCan(actor, "REVIEWER");
  const input = incidentInput.parse(raw);
  return prisma.$transaction(async (tx) => {
    const created = await tx.incident.create({
      data: {
        slug: slugify(input.title),
        title: input.title,
        summary: input.summary,
        category: input.category,
        attackType: input.attackType,
        origin: "MANUAL",
        status: "NEW",
        isSample: isDemoMode(),
        aiFilledFields: [],
      },
    });
    await writeContent(tx, created.id, input);
    const incident = await tx.incident.findUniqueOrThrow({ where: { id: created.id }, include: contentInclude });
    const snapshot = snapshotOf(incident);
    await saveRevision(tx, incident.id, 1, snapshot, actor.id, "Created by a reviewer", null);
    await writeAudit(
      { actorId: actor.id, action: "incident.create", entityType: "Incident", entityId: incident.id, after: snapshot },
      tx,
    );
    return incident;
  });
}

export async function startReview(actor: Actor | null, id: string) {
  assertCan(actor, "REVIEWER");
  return prisma.$transaction(async (tx) => {
    const incident = await lockIncident(tx, id);
    if (incident.status !== "NEW") throw new UserError("Only a New incident can be taken into review.");
    await tx.incident.update({ where: { id }, data: { status: "IN_REVIEW" } });
    await writeAudit(
      {
        actorId: actor.id,
        action: "incident.start_review",
        entityType: "Incident",
        entityId: id,
        before: { status: "NEW" },
        after: { status: "IN_REVIEW" },
      },
      tx,
    );
  });
}

/**
 * Edit an incident. Any change raises the version, which cancels earlier approvals,
 * so two reviewers always approve exactly the same text.
 */
export async function editIncident(
  actor: Actor | null,
  id: string,
  raw: IncidentInputRaw | IncidentInput,
  options: { reason: string; publicNote?: string | null },
) {
  assertCan(actor, "REVIEWER");
  const input = incidentInput.parse(raw);
  const reason = requireReason(options.reason);
  const publicNote = options.publicNote?.trim() ? options.publicNote.trim().slice(0, 500) : null;

  return prisma.$transaction(async (tx) => {
    const before = await lockIncident(tx, id);
    if (before.status !== "NEW" && before.status !== "IN_REVIEW")
      throw new UserError("Reopen this incident before editing it.");
    const beforeSnapshot = snapshotOf(before);

    await writeContent(tx, id, input, before);
    const middle = await tx.incident.findUniqueOrThrow({ where: { id }, include: contentInclude });
    const afterSnapshot = snapshotOf(middle);
    const changed = changedFields(beforeSnapshot, afterSnapshot);
    if (changed.length === 0) throw new UserError("Nothing was changed.");

    const version = before.version + 1;
    await tx.incident.update({
      where: { id },
      data: {
        version,
        status: "IN_REVIEW",
        // A field a person has edited is no longer marked as AI-filled.
        aiFilledFields: before.aiFilledFields.filter((field) => !changed.includes(field as keyof IncidentSnapshot)),
      },
    });
    await saveRevision(tx, id, version, afterSnapshot, actor.id, reason, publicNote);
    await writeAudit(
      {
        actorId: actor.id,
        action: "incident.edit",
        entityType: "Incident",
        entityId: id,
        before: { version: before.version, status: before.status, ...pick(beforeSnapshot, changed) },
        after: { version, status: "IN_REVIEW", ...pick(afterSnapshot, changed) },
        reason,
      },
      tx,
    );
    return { version, changed };
  });
}

/**
 * Record one reviewer's approval. The incident is published only when enough
 * different reviewers have approved the current version: one, or two for High and Critical.
 */
export async function approveIncident(
  actor: Actor | null,
  id: string,
  options: { confirmed: string[]; note?: string | null },
) {
  assertCan(actor, "REVIEWER");
  const missing = APPROVAL_CHECKS.filter((check) => !options.confirmed.includes(check.key));
  if (missing.length > 0) throw new UserError("Tick every confirmation before approving.");
  const note = options.note?.trim() ? options.note.trim().slice(0, 1000) : null;

  return prisma.$transaction(async (tx) => {
    const incident = await lockIncident(tx, id);
    if (incident.status !== "NEW" && incident.status !== "IN_REVIEW")
      throw new UserError("Only a New or In review incident can be approved.");
    if (!incident.severity) throw new UserError("Set the severity before approving.");
    if (incident.sources.length === 0) throw new UserError("Add at least one source before approving.");

    const existing = await tx.approval.findUnique({
      where: {
        incidentId_reviewerId_incidentVersion: {
          incidentId: id,
          reviewerId: actor.id,
          incidentVersion: incident.version,
        },
      },
    });
    if (existing) throw new UserError("You have already approved this version. Another reviewer must approve it.");

    if (incident.status === "NEW") {
      await tx.incident.update({ where: { id }, data: { status: "IN_REVIEW" } });
      await writeAudit(
        {
          actorId: actor.id,
          action: "incident.start_review",
          entityType: "Incident",
          entityId: id,
          before: { status: "NEW" },
          after: { status: "IN_REVIEW" },
        },
        tx,
      );
    }

    await tx.approval.create({
      data: { incidentId: id, reviewerId: actor.id, incidentVersion: incident.version, decision: "APPROVE", note },
    });
    const approvers = await tx.approval.findMany({
      where: { incidentId: id, incidentVersion: incident.version, decision: "APPROVE" },
      select: { reviewerId: true },
    });
    const count = new Set(approvers.map((a) => a.reviewerId)).size;
    const needed = requiredApprovals(incident.severity);
    await writeAudit(
      {
        actorId: actor.id,
        action: "incident.approve",
        entityType: "Incident",
        entityId: id,
        after: { version: incident.version, approvals: count, approvalsNeeded: needed, confirmed: options.confirmed },
        reason: note,
      },
      tx,
    );

    const published = count >= needed;
    if (published) {
      await tx.incident.update({
        where: { id },
        data: { status: "VERIFIED", publishedAt: incident.publishedAt ?? new Date() },
      });
      await writeAudit(
        {
          actorId: actor.id,
          action: "incident.verify",
          entityType: "Incident",
          entityId: id,
          before: { status: "IN_REVIEW" },
          after: { status: "VERIFIED", version: incident.version, approvals: count },
        },
        tx,
      );
    }
    return { published, approvals: count, approvalsNeeded: needed };
  });
}

export async function rejectIncident(actor: Actor | null, id: string, reasonRaw: string) {
  assertCan(actor, "REVIEWER");
  const reason = requireReason(reasonRaw);
  return prisma.$transaction(async (tx) => {
    const incident = await lockIncident(tx, id);
    if (incident.status !== "NEW" && incident.status !== "IN_REVIEW")
      throw new UserError("Only a New or In review incident can be rejected.");
    await tx.incident.update({ where: { id }, data: { status: "REJECTED" } });
    await writeAudit(
      {
        actorId: actor.id,
        action: "incident.reject",
        entityType: "Incident",
        entityId: id,
        before: { status: incident.status },
        after: { status: "REJECTED" },
        reason,
      },
      tx,
    );
  });
}

/**
 * Mark an incident as a duplicate of another. Its source links are copied to the
 * target only while the target is still unpublished, so nothing is added to a
 * published incident without going through approval.
 */
export async function mergeIncident(actor: Actor | null, id: string, targetId: string, reasonRaw: string) {
  assertCan(actor, "REVIEWER");
  const reason = requireReason(reasonRaw);
  if (id === targetId) throw new UserError("An incident cannot be merged into itself.");
  return prisma.$transaction(async (tx) => {
    // Lock both rows in a fixed order so two merges can never deadlock.
    const [firstId, secondId] = [id, targetId].sort();
    const first = await lockIncident(tx, firstId);
    const second = await lockIncident(tx, secondId);
    const incident = first.id === id ? first : second;
    const target = first.id === id ? second : first;

    if (incident.status !== "NEW" && incident.status !== "IN_REVIEW")
      throw new UserError("Only a New or In review incident can be merged.");
    if (target.status === "MERGED" || target.status === "REJECTED")
      throw new UserError("Choose a target that is New, In review or Verified.");

    let copiedSources = 0;
    if (target.status !== "VERIFIED") {
      const have = new Set(target.sources.map((s) => s.url));
      const extra = incident.sources.filter((s) => !have.has(s.url));
      if (extra.length > 0) {
        for (const s of extra)
          await tx.incidentSource.create({
            data: {
              incidentId: target.id,
              url: s.url,
              title: s.title,
              publisher: s.publisher,
              licenceNote: s.licenceNote,
              sourceId: s.sourceId,
              rawItemId: s.rawItemId,
            },
          });
        copiedSources = extra.length;
        const version = target.version + 1;
        await tx.incident.update({ where: { id: target.id }, data: { version } });
        const updated = await tx.incident.findUniqueOrThrow({ where: { id: target.id }, include: contentInclude });
        const note = `Sources added from a merged duplicate: ${incident.title}`;
        await saveRevision(tx, target.id, version, snapshotOf(updated), actor.id, note, null);
        await writeAudit(
          {
            actorId: actor.id,
            action: "incident.sources_merged_in",
            entityType: "Incident",
            entityId: target.id,
            before: { version: target.version },
            after: { version, addedSources: extra.map((s) => s.url), fromIncidentId: id },
            reason,
          },
          tx,
        );
      }
    }

    await tx.incident.update({ where: { id }, data: { status: "MERGED", mergedIntoId: target.id } });
    await writeAudit(
      {
        actorId: actor.id,
        action: "incident.merge",
        entityType: "Incident",
        entityId: id,
        before: { status: incident.status },
        after: { status: "MERGED", mergedIntoId: target.id, copiedSources },
        reason,
      },
      tx,
    );
    return { copiedSources, targetId: target.id };
  });
}

/**
 * Send a Verified or Rejected incident back to review. A reopened incident
 * leaves the public site until it is approved again.
 */
export async function reopenIncident(actor: Actor | null, id: string, reasonRaw: string) {
  assertCan(actor, "REVIEWER");
  const reason = requireReason(reasonRaw);
  return prisma.$transaction(async (tx) => {
    const incident = await lockIncident(tx, id);
    if (incident.status !== "VERIFIED" && incident.status !== "REJECTED")
      throw new UserError("Only a Verified or Rejected incident can be reopened.");
    const version = incident.version + 1;
    await tx.incident.update({ where: { id }, data: { status: "IN_REVIEW", version } });
    await saveRevision(tx, id, version, snapshotOf(incident), actor.id, `Reopened for review: ${reason}`, null);
    await writeAudit(
      {
        actorId: actor.id,
        action: "incident.reopen",
        entityType: "Incident",
        entityId: id,
        before: { status: incident.status, version: incident.version },
        after: { status: "IN_REVIEW", version },
        reason,
      },
      tx,
    );
  });
}

// ---------------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------------

export const AUDIT_PAGE_SIZE = 50;

export async function listAudit(
  actor: Actor | null,
  filters: { entityType?: string; action?: string; page?: number } = {},
) {
  assertCan(actor, "REVIEWER");
  const where: Prisma.AuditLogWhereInput = {};
  if (filters.entityType) where.entityType = filters.entityType;
  if (filters.action) where.action = { startsWith: filters.action };
  const page = Math.max(1, filters.page ?? 1);
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: AUDIT_PAGE_SIZE,
      skip: (page - 1) * AUDIT_PAGE_SIZE,
      include: { actor: { select: { name: true } } },
    }),
    prisma.auditLog.count({ where }),
  ]);
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)) };
}

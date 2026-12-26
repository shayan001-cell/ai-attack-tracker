import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./db";

type Db = Prisma.TransactionClient | typeof prisma;

export type AuditEntry = {
  /** null means the system itself. */
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  reason?: string | null;
};

/** Append one row to the audit log. Rows are never updated or deleted. */
export async function writeAudit(entry: AuditEntry, db: Db = prisma) {
  await db.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      before: entry.before,
      after: entry.after,
      reason: entry.reason ?? null,
    },
  });
}

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./db";
import { isDemoMode } from "./env";

/**
 * THE ONLY PLACE public pages, the JSON API, CSV export and RSS may read incidents.
 *
 * Two rules are enforced here and nowhere else:
 *  1. Only incidents a reviewer has verified are returned.
 *  2. Sample data and real data are never mixed: demo mode returns only sample
 *     rows, and normal mode returns only real rows.
 */
export function publicIncidentWhere(extra: Prisma.IncidentWhereInput = {}): Prisma.IncidentWhereInput {
  return {
    AND: [extra, { status: "VERIFIED", isSample: isDemoMode(), publishedAt: { not: null } }],
  };
}

export async function countPublicIncidents(extra: Prisma.IncidentWhereInput = {}) {
  return prisma.incident.count({ where: publicIncidentWhere(extra) });
}

export async function listPublicIncidents(
  args: { where?: Prisma.IncidentWhereInput; take?: number; skip?: number } = {},
) {
  return prisma.incident.findMany({
    where: publicIncidentWhere(args.where),
    orderBy: { publishedAt: "desc" },
    take: Math.min(args.take ?? 20, 100),
    skip: args.skip ?? 0,
    include: { countries: true },
  });
}

export async function getPublicIncidentBySlug(slug: string) {
  return prisma.incident.findFirst({
    where: publicIncidentWhere({ slug }),
    include: { countries: true, sources: true, timeline: { orderBy: { date: "asc" } } },
  });
}

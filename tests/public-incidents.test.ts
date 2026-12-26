import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { countPublicIncidents, getPublicIncidentBySlug, listPublicIncidents } from "@/lib/public-incidents";
import { resetDatabase } from "./helpers";

const STATUSES = ["NEW", "IN_REVIEW", "VERIFIED", "REJECTED", "MERGED"] as const;

async function seed() {
  for (const isSample of [false, true]) {
    for (const status of STATUSES) {
      await prisma.incident.create({
        data: {
          slug: `${isSample ? "sample" : "real"}-${status.toLowerCase()}`,
          status,
          isSample,
          category: "ON_AI",
          attackType: "PROMPT_INJECTION",
          title: `${status} ${isSample ? "sample" : "real"}`,
          summary: "Test",
          origin: "MANUAL",
          publishedAt: status === "VERIFIED" ? new Date() : null,
        },
      });
    }
  }
}

beforeEach(async () => {
  await resetDatabase();
  await seed();
});
afterEach(() => {
  delete process.env.DEMO_MODE;
});

describe("public incident queries", () => {
  it("returns only verified, real incidents in normal mode", async () => {
    process.env.DEMO_MODE = "false";
    const list = await listPublicIncidents({ take: 100 });
    expect(list.map((i) => i.slug)).toEqual(["real-verified"]);
    expect(await countPublicIncidents()).toBe(1);
  });

  it("returns only verified sample incidents in demo mode, never real ones", async () => {
    process.env.DEMO_MODE = "true";
    const list = await listPublicIncidents({ take: 100 });
    expect(list.map((i) => i.slug)).toEqual(["sample-verified"]);
  });

  it("does not reveal unverified or sample incidents by direct address", async () => {
    process.env.DEMO_MODE = "false";
    for (const status of STATUSES.filter((s) => s !== "VERIFIED"))
      expect(await getPublicIncidentBySlug(`real-${status.toLowerCase()}`)).toBeNull();
    expect(await getPublicIncidentBySlug("sample-verified")).toBeNull();
    expect(await getPublicIncidentBySlug("real-verified")).not.toBeNull();
  });

  it("cannot be widened by a caller's own filter", async () => {
    process.env.DEMO_MODE = "false";
    const list = await listPublicIncidents({ where: { OR: [{ status: "NEW" }, { isSample: true }] }, take: 100 });
    expect(list).toEqual([]);
  });
});

// Inserts clearly labelled SAMPLE incidents for demo mode. Run: npm run seed:sample
// Sample rows have isSample = true and are shown only when DEMO_MODE="true".
// They are invented for demonstration and describe no real person or organisation.
import "dotenv/config";
import { prisma } from "../src/lib/db";

const samples = [
  {
    slug: "sample-voice-clone-payment-request",
    category: "USING_AI",
    attackType: "VOICE_CLONING",
    title: "[SAMPLE] Cloned executive voice used to request an urgent payment",
    summary:
      "Sample record. A finance employee received a phone call that imitated a senior manager's voice and asked for an urgent transfer.",
    impact: "Sample record. One company, one fraudulent transfer.",
    protectionAdvice: "Confirm payment requests through a second, known channel before acting.",
    sector: "Finance",
    severity: "MEDIUM",
    peopleAffected: 1,
    financialLossUsd: BigInt(240000),
    safetyImpact: "NONE",
    confidence: "MEDIUM",
    status: "VERIFIED",
    country: "GB",
  },
  {
    slug: "sample-prompt-injection-support-bot",
    category: "ON_AI",
    attackType: "PROMPT_INJECTION",
    title: "[SAMPLE] Hidden instructions in a web page redirect a support chatbot",
    summary:
      "Sample record. Text hidden in a web page caused a customer-support assistant to show visitors a misleading link.",
    impact: "Sample record. Visitors to one support site over two days.",
    protectionAdvice: "Treat content fetched by an AI assistant as untrusted, and limit what it can do.",
    sector: "Retail",
    severity: "LOW",
    peopleAffected: 60,
    financialLossUsd: null,
    safetyImpact: "NONE",
    confidence: "HIGH",
    status: "VERIFIED",
    country: "US",
  },
  {
    slug: "sample-draft-awaiting-review",
    category: "ON_AI",
    attackType: "DATA_POISONING",
    title: "[SAMPLE] Unreviewed draft about a poisoned training dataset",
    summary: "Sample record. This draft has not been reviewed and must never appear publicly.",
    impact: null,
    protectionAdvice: null,
    sector: "Technology",
    severity: "HIGH",
    peopleAffected: null,
    financialLossUsd: null,
    safetyImpact: "UNKNOWN",
    confidence: "LOW",
    status: "NEW",
    country: null,
  },
] as const;

async function main() {
  for (const s of samples) {
    const verified = s.status === "VERIFIED";
    const data = {
      category: s.category,
      attackType: s.attackType,
      title: s.title,
      summary: s.summary,
      impact: s.impact,
      protectionAdvice: s.protectionAdvice,
      sector: s.sector,
      severity: s.severity,
      peopleAffected: s.peopleAffected,
      financialLossUsd: s.financialLossUsd,
      safetyImpact: s.safetyImpact,
      confidence: s.confidence,
      status: s.status,
      origin: "MANUAL",
      isSample: true,
      geoScope: s.country ? "COUNTRY" : "UNKNOWN",
      publishedAt: verified ? new Date() : null,
    } as const;
    await prisma.incident.upsert({
      where: { slug: s.slug },
      update: data,
      create: {
        slug: s.slug,
        ...data,
        countries: s.country ? { create: { countryCode: s.country } } : undefined,
      },
    });
  }
  console.log(`Seeded ${samples.length} sample incidents (isSample = true).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

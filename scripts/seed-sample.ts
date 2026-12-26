// Inserts clearly labelled SAMPLE incidents for demo mode. Run: npm run seed:sample
// Sample rows have isSample = true and are shown only when DEMO_MODE="true".
import "dotenv/config";
import { prisma } from "../src/lib/db";
import { seedSampleData } from "../src/lib/sample-data";

seedSampleData()
  .then((count) => console.log(`Sample data ready (${count} sample incidents, isSample = true).`))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migrations need a direct connection. Hosted databases such as Neon also give a
// pooled address for the running app, so prefer the direct one here when it exists.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url },
});

import "dotenv/config";

// Tests need their own database so they can delete rows freely.
// Set TEST_DATABASE_URL, for example postgresql://user:pass@localhost:5432/aat_test
const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Set TEST_DATABASE_URL to a throwaway PostgreSQL database before running tests.");
if (url === process.env.DATABASE_URL)
  throw new Error("TEST_DATABASE_URL must not be the same database as DATABASE_URL.");
process.env.DATABASE_URL = url;
process.env.BETTER_AUTH_SECRET ??= "test-secret-test-secret-test-secret-1234";
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";

import "dotenv/config";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (testDatabaseUrl === undefined || testDatabaseUrl.length === 0) {
  throw new Error(
    "TEST_DATABASE_URL environment variable is required for integration tests",
  );
}

// Route handlers and their Prisma singleton must use the same database as fixtures.
process.env.DATABASE_URL = testDatabaseUrl;

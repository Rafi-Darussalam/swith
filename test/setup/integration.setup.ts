const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (testDatabaseUrl === undefined || testDatabaseUrl.length === 0) {
  throw new Error(
    "TEST_DATABASE_URL must be set when running integration tests."
  );
}

process.env.DATABASE_URL = testDatabaseUrl;

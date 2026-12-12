import "dotenv/config";

import { beforeAll } from "vitest";

beforeAll(() => {
  const connectionString = process.env.TEST_DATABASE_URL;

  if (connectionString === undefined || connectionString.length === 0) {
    throw new Error(
      "TEST_DATABASE_URL environment variable is required for integration tests",
    );
  }
});

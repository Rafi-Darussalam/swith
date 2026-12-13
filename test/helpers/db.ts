import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";

let cachedClient: PrismaClient | undefined;

export const getTestPrisma = () => {
  if (cachedClient !== undefined) {
    return cachedClient;
  }

  const connectionString = process.env.TEST_DATABASE_URL;

  if (connectionString === undefined || connectionString.length === 0) {
    throw new Error("TEST_DATABASE_URL environment variable is not set");
  }

  const adapter = new PrismaPg({
    connectionString,
  });

  cachedClient = new PrismaClient({
    adapter,
  });

  return cachedClient;
};

export const resetRateLimitBuckets = async () => {
  const client = getTestPrisma();

  await client.$executeRaw`TRUNCATE TABLE "rate_limit_buckets" RESTART IDENTITY CASCADE`;
};

export const disconnectTestPrisma = async () => {
  if (cachedClient === undefined) {
    return;
  }

  await cachedClient.$disconnect();
  cachedClient = undefined;
};

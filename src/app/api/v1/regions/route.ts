import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

export const revalidate = 3600;

export const GET = async () => {
  const regions = await prisma.regency.findMany({
    where: {
      isActive: true,
    },
    orderBy: {
      name: "asc",
    },
    select: {
      id: true,
      name: true,
      districts: {
        where: {
          isActive: true,
        },
        orderBy: {
          name: "asc",
        },
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  return NextResponse.json(
    { data: regions },
    {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  );
};

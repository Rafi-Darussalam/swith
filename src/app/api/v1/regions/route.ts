import { NextResponse } from "next/server";

import { toHttpErrorResponse } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export const GET = async (): Promise<NextResponse> => {
  try {
    const regencies = await prisma.regency.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        districts: {
          where: { isActive: true },
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return NextResponse.json(
      { data: regencies },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
        },
      }
    );
  } catch (error) {
    return toHttpErrorResponse(error, "api.regions.get");
  }
};

import type { NextRequest } from "next/server";
import { connection, NextResponse } from "next/server";

import {
  PublicListingsValidationError,
  getPublicListings,
  publicListingsQuerySchema,
} from "@/features/listing/public-listings";

export const GET = async (request: NextRequest) => {
  await connection();

  const rawParams = Object.fromEntries(
    request.nextUrl.searchParams.entries(),
  );
  const parsed = publicListingsQuerySchema.safeParse(rawParams);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Parameter pencarian, filter, atau cursor tidak valid.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const result = await getPublicListings(parsed.data);

    return NextResponse.json(result, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    });
  } catch (error) {
    if (error instanceof PublicListingsValidationError) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: error.message,
          },
        },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Terjadi kesalahan pada server.",
        },
      },
      { status: 500 },
    );
  }
};

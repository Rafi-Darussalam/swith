import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import {
  PublicListingsValidationError,
  getPublicListings,
  publicListingsQuerySchema,
} from "@/features/listing/public-listings";

const extractSearchParams = (searchParams: URLSearchParams) => {
  const getParam = (key: string) => {
    const value = searchParams.get(key);

    return value === null || value === "" ? undefined : value;
  };

  return {
    page: getParam("page"),
    limit: getParam("limit"),
    type: getParam("type"),
    category: getParam("category"),
    regencyId: getParam("regencyId"),
    districtId: getParam("districtId"),
    q: getParam("q"),
    sort: getParam("sort"),
  };
};

export const GET = async (request: NextRequest) => {
  const rawParams = extractSearchParams(request.nextUrl.searchParams);
  const parsed = publicListingsQuerySchema.safeParse(rawParams);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Parameter pencarian atau paginasi tidak valid.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const result = await getPublicListings(parsed.data);

    return NextResponse.json(result, { status: 200 });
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

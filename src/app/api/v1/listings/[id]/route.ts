import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import {
  getPublicListingDetail,
  listingIdSchema,
} from "@/features/listing/public-listing-detail";

export const GET = async (
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) => {
  const { id } = await context.params;
  const parsedId = listingIdSchema.safeParse(id);

  if (!parsedId.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Format ID barang tidak valid.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const detail = await getPublicListingDetail(parsedId.data);

    if (detail === null) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Barang tidak ditemukan atau sudah tidak tersedia.",
          },
        },
        { status: 404 },
      );
    }

    return NextResponse.json({ data: detail }, { status: 200 });
  } catch {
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

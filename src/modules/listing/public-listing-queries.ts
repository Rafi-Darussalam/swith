import type { Prisma } from "@/generated/prisma/client";
import type { ListingCategory, ListingType } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

export interface PublicListingCursorPosition {
  createdAt: string;
  id: string;
}

export interface PublicListingsQueryParams {
  cursor: PublicListingCursorPosition | undefined;
  limit: number;
  type: ListingType | undefined;
  category: ListingCategory | undefined;
  regencyId: string | undefined;
  districtId: string | undefined;
  q: string | undefined;
}

interface PublicListingCursorRow {
  id: string;
  createdAtCursor: string;
}

export const findActiveRegencyById = async (id: string) =>
  await prisma.regency.findFirst({
    where: { id, isActive: true },
    select: { id: true },
  });

export const findActiveDistrictById = async (
  id: string,
  regencyId?: string,
) => {
  const where: Prisma.DistrictWhereInput = {
    id,
    isActive: true,
  };

  if (regencyId !== undefined && regencyId !== "") {
    where.regencyId = regencyId;
  }

  return await prisma.district.findFirst({
    where,
    select: { id: true },
  });
};

export const findPublicListings = async ({
  cursor,
  limit,
  type,
  category,
  regencyId,
  districtId,
  q,
}: PublicListingsQueryParams) => {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`status = 'active'::"ListingStatus"`,
  ];

  if (type !== undefined) {
    conditions.push(
      Prisma.sql`listing_type = ${type}::"ListingType"`,
    );
  }

  if (category !== undefined) {
    conditions.push(
      Prisma.sql`category = ${category}::"ListingCategory"`,
    );
  }

  if (regencyId !== undefined) {
    conditions.push(Prisma.sql`regency_id = ${regencyId}`);
  }

  if (districtId !== undefined) {
    conditions.push(Prisma.sql`district_id = ${districtId}`);
  }

  const trimmedQuery = q?.trim();

  if (trimmedQuery !== undefined && trimmedQuery !== "") {
    conditions.push(
      Prisma.sql`(
        position(lower(${trimmedQuery}) in lower(title)) > 0
        OR position(lower(${trimmedQuery}) in lower(description)) > 0
      )`,
    );
  }

  if (cursor !== undefined) {
    conditions.push(
      Prisma.sql`(
        created_at < ${cursor.createdAt}::timestamptz
        OR (
          created_at = ${cursor.createdAt}::timestamptz
          AND id < ${cursor.id}::uuid
        )
      )`,
    );
  }

  const cursorRows = await prisma.$queryRaw<PublicListingCursorRow[]>(
    Prisma.sql`
      SELECT
        id::text AS id,
        to_char(
          created_at AT TIME ZONE 'UTC',
          'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
        ) AS "createdAtCursor"
      FROM listings
      WHERE ${Prisma.join(conditions, " AND ")}
      ORDER BY created_at DESC, id DESC
      LIMIT ${limit + 1}
    `,
  );

  const hasNextPage = cursorRows.length > limit;
  const pageRows = cursorRows.slice(0, limit);
  const ids = pageRows.map((row) => row.id);

  if (ids.length === 0) {
    return {
      listings: [],
      hasNextPage: false,
      nextCursorPosition: null,
    };
  }

  const records = await prisma.listing.findMany({
    where: {
      id: { in: ids },
      status: "active",
    },
    select: {
      id: true,
      title: true,
      category: true,
      listingType: true,
      stockQuantity: true,
      unit: true,
      pricePerUnit: true,
      regency: {
        select: { name: true },
      },
      district: {
        select: { name: true },
      },
      photos: {
        orderBy: { sortOrder: "asc" },
        take: 1,
        select: { storageKey: true },
      },
      supplier: {
        select: {
          supplierProfile: {
            select: {
              verificationStatus: true,
              activeSubmission: {
                select: {
                  businessName: true,
                  businessType: true,
                },
              },
            },
          },
        },
      },
    },
  });

  const recordsById = new Map(records.map((record) => [record.id, record]));
  const orderedRecords = pageRows.flatMap((row) => {
    const listing = recordsById.get(row.id);

    return listing === undefined ? [] : [{ listing, cursor: row }];
  });
  const lastRecord = orderedRecords.at(-1);

  return {
    listings: orderedRecords.map((entry) => entry.listing),
    hasNextPage: hasNextPage && lastRecord !== undefined,
    nextCursorPosition:
      lastRecord === undefined
        ? null
        : {
            createdAt: lastRecord.cursor.createdAtCursor,
            id: lastRecord.cursor.id,
          },
  };
};

export const findPublicListingDetailById = async (id: string) =>
  await prisma.listing.findFirst({
    where: {
      id,
      status: "active",
    },
    select: {
      id: true,
      title: true,
      category: true,
      listingType: true,
      description: true,
      stockQuantity: true,
      unit: true,
      pricePerUnit: true,
      regency: {
        select: { name: true },
      },
      district: {
        select: { name: true },
      },
      photos: {
        orderBy: { sortOrder: "asc" },
        select: { storageKey: true },
      },
      supplier: {
        select: {
          supplierProfile: {
            select: {
              verificationStatus: true,
              activeSubmission: {
                select: {
                  businessName: true,
                  businessType: true,
                  regency: {
                    select: { name: true },
                  },
                  district: {
                    select: { name: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

import type { Prisma } from "@/generated/prisma/client";
import type {
  ListingCategory,
  ListingType,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

export interface PublicListingsQueryParams {
  page: number;
  limit: number;
  type: ListingType | undefined;
  category: ListingCategory | undefined;
  regencyId: string | undefined;
  districtId: string | undefined;
  q: string | undefined;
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
  page,
  limit,
  type,
  category,
  regencyId,
  districtId,
  q,
}: PublicListingsQueryParams) => {
  const where: Prisma.ListingWhereInput = {
    status: "active",
  };

  if (type !== undefined) {
    where.listingType = type;
  }

  if (category !== undefined) {
    where.category = category;
  }

  if (regencyId !== undefined && regencyId !== "") {
    where.regencyId = regencyId;
  }

  if (districtId !== undefined && districtId !== "") {
    where.districtId = districtId;
  }

  const trimmedQuery = q?.trim();

  if (trimmedQuery !== undefined && trimmedQuery !== "") {
    where.OR = [
      { title: { contains: trimmedQuery, mode: "insensitive" } },
      { description: { contains: trimmedQuery, mode: "insensitive" } },
    ];
  }

  const skip = (page - 1) * limit;

  return await Promise.all([
    prisma.listing.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: limit,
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
    }),
    prisma.listing.count({ where }),
  ]);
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

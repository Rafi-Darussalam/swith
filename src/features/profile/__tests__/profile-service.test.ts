import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  district: { findFirst: vi.fn() },
  requesterProfile: { upsert: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import {
  normalizeIndonesianWhatsapp,
  requesterProfileSchema,
  supplierProfileSchema,
} from "@/features/profile/schemas";
import {
  saveRequesterProfile,
  submitSupplierProfile,
} from "@/features/profile/service";

const FILE_ID_1 = "0193d801-1122-7a00-8899-aabbccddeeff";

describe("US-103 profile validation & WhatsApp normalization", () => {
  it("normalizes Indonesian WhatsApp formats and rejects invalid numbers", () => {
    expect(normalizeIndonesianWhatsapp("0812-3456-7890")).toBe("6281234567890");
    expect(normalizeIndonesianWhatsapp("+62 812 3456 7890")).toBe(
      "6281234567890"
    );
    expect(normalizeIndonesianWhatsapp("6281234567")).toBe("6281234567");
    expect(normalizeIndonesianWhatsapp("07123456789")).toBe(null);
    expect(normalizeIndonesianWhatsapp("0812345")).toBe(null);
    expect(normalizeIndonesianWhatsapp("081234567890123")).toBe(null);
  });

  it("rejects extra verification fields on requester profile (SR-030)", () => {
    const res = requesterProfileSchema.safeParse({
      name: "UMKM Karya",
      requesterType: "umkm",
      regencyId: "3273",
      districtId: "327306",
      whatsappNumber: "081234567890",
      fileIds: [FILE_ID_1],
    });
    expect(res.success).toBe(false);
  });

  it("rejects duplicate fileIds on supplier profile", () => {
    const res = supplierProfileSchema.safeParse({
      businessName: "CV Konveksi Bandung",
      businessType: "pabrik",
      regencyId: "3273",
      districtId: "327306",
      whatsappNumber: "+62 812-3456-7890",
      payoutChannel: "BCA",
      payoutAccountNumber: "1234567890",
      payoutAccountHolder: "Budi Santoso",
      fileIds: [FILE_ID_1, FILE_ID_1],
    });
    expect(res.success).toBe(false);
  });
});

describe("US-103 profile service rules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks supplier submission when a pending submission already exists", async () => {
    mockPrisma.district.findFirst.mockResolvedValue({ id: "327306" });
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        await callback({
          supplierProfile: {
            upsert: vi.fn().mockResolvedValue({
              id: "prof-1",
              verificationStatus: "pending",
            }),
            findUnique: vi.fn().mockResolvedValue({
              id: "prof-1",
              verificationStatus: "pending",
            }),
          },
          $queryRaw: vi.fn().mockResolvedValue([]),
        })
    );

    await expect(
      submitSupplierProfile("user-1", {
        businessName: "CV Konveksi Bandung",
        businessType: "pabrik",
        regencyId: "3273",
        districtId: "327306",
        whatsappNumber: "6281234567890",
        payoutChannel: "BCA",
        payoutAccountNumber: "1234567890",
        payoutAccountHolder: "Budi Santoso",
        fileIds: [FILE_ID_1],
      })
    ).rejects.toMatchObject({
      code: "PENDING_SUBMISSION_EXISTS",
      httpStatus: 409,
    });
  });

  it("rejects submission if any fileId does not belong to supplier (SR-037)", async () => {
    mockPrisma.district.findFirst.mockResolvedValue({ id: "327306" });
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        await callback({
          supplierProfile: {
            upsert: vi.fn().mockResolvedValue({
              id: "prof-1",
              verificationStatus: "unsubmitted",
            }),
            findUnique: vi.fn().mockResolvedValue({
              id: "prof-1",
              verificationStatus: "unsubmitted",
            }),
          },
          $queryRaw: vi.fn().mockResolvedValue([]),
          verificationFile: {
            findMany: vi.fn().mockResolvedValue([]),
          },
        })
    );

    await expect(
      submitSupplierProfile("user-1", {
        businessName: "CV Konveksi Bandung",
        businessType: "pabrik",
        regencyId: "3273",
        districtId: "327306",
        whatsappNumber: "6281234567890",
        payoutChannel: "BCA",
        payoutAccountNumber: "1234567890",
        payoutAccountHolder: "Budi Santoso",
        fileIds: [FILE_ID_1],
      })
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      httpStatus: 400,
    });
  });

  it("saves requester profile directly and computes completeness on server", async () => {
    mockPrisma.district.findFirst.mockResolvedValue({ id: "327306" });
    mockPrisma.requesterProfile.upsert.mockResolvedValue({ id: "req-1" });

    const output = await saveRequesterProfile("req-user-1", {
      name: "Pengrajin Cicendo",
      requesterType: "pengrajin",
      regencyId: "3273",
      districtId: "327306",
      whatsappNumber: "6281234567890",
    });

    expect(output).toEqual({ id: "req-1", isProfileComplete: true });
  });
});

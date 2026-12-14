import { describe, expect, it } from "vitest";

import {
  decideSupplierVerificationSchema,
  isRequesterProfileComplete,
  normalizeWhatsappNumber,
  requesterProfileSchema,
  supplierProfileSchema,
} from "./profile";

const VALID_UUID = "0193d801-1122-7a00-8899-aabbccddeeff";

describe("profile schemas (US-103, US-104)", () => {
  it("normalizes Indonesian WhatsApp numbers into uniform 62 format", () => {
    expect(normalizeWhatsappNumber("0812-3456-7890")).toBe("6281234567890");
    expect(normalizeWhatsappNumber("+62 812 3456 7890")).toBe("6281234567890");
    expect(normalizeWhatsappNumber("6281234567890")).toBe("6281234567890");
  });

  it("rejects forbidden control fields on strict profile schemas (SR-030, SR-038)", () => {
    const supplierResult = supplierProfileSchema.safeParse({
      name: "CV Konveksi Bandung",
      businessType: "pabrik",
      regencyId: "3273",
      districtId: "327301",
      whatsapp: "081234567890",
      verificationFileIds: ["file-1"],
      verificationStatus: "verified",
    });

    const requesterResult = requesterProfileSchema.safeParse({
      name: "UMKM Jahit Mandiri",
      requesterType: "umkm",
      regencyId: "3273",
      districtId: "327301",
      whatsapp: "081234567890",
      verificationFileIds: ["file-1"],
    });

    expect(supplierResult.success).toBe(false);
    expect(requesterResult.success).toBe(false);
  });

  it("computes requester profile completeness strictly on the server", () => {
    expect(isRequesterProfileComplete(null)).toBe(false);

    expect(
      isRequesterProfileComplete({
        name: "A",
        requesterType: "umkm",
        regencyId: "3273",
        districtId: "327301",
        whatsappNumber: "6281234567890",
      }),
    ).toBe(false);

    expect(
      isRequesterProfileComplete({
        name: "UMKM Kreatif Bandung",
        requesterType: "umkm",
        regencyId: "3273",
        districtId: "327301",
        whatsappNumber: "6281234567890",
      }),
    ).toBe(true);
  });

  it("enforces rejection reason length between 10 and 500 chars (US-104)", () => {
    const tooShort = decideSupplierVerificationSchema.safeParse({
      submissionId: VALID_UUID,
      decision: "reject",
      reason: "Kurang",
    });

    const tooLong = decideSupplierVerificationSchema.safeParse({
      submissionId: VALID_UUID,
      decision: "reject",
      reason: "a".repeat(501),
    });

    const validReject = decideSupplierVerificationSchema.safeParse({
      submissionId: VALID_UUID,
      decision: "reject",
      reason: "Foto tempat usaha buram dan tidak memperlihatkan papan nama.",
    });

    const validApprove = decideSupplierVerificationSchema.safeParse({
      submissionId: VALID_UUID,
      decision: "approve",
    });

    expect(tooShort.success).toBe(false);
    expect(tooLong.success).toBe(false);
    expect(validReject.success).toBe(true);
    expect(validApprove.success).toBe(true);
  });
});

import { describe, expect, it } from "vitest";

import {
  deriveDefaultUserName,
  normalizeEmail,
  PASSWORD_MAX_LENGTH,
  registerSchema,
} from "./auth.schema";

describe("registerSchema (US-101)", () => {
  it("accepts valid pemasok registration and normalizes email", () => {
    const result = registerSchema.safeParse({
      email: "  Pemasok.Bandung@Example.COM  ",
      password: "katasandi-aman-tanpa-simbol",
      role: "pemasok",
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.email).toBe("pemasok.bandung@example.com");
      expect(result.data.role).toBe("pemasok");
    }
  });

  it("accepts valid peminta registration", () => {
    const result = registerSchema.safeParse({
      email: "peminta@example.com",
      password: "password123",
      role: "peminta",
    });

    expect(result.success).toBe(true);
  });

  it("rejects invalid email format (SR-017)", () => {
    const result = registerSchema.safeParse({
      email: "bukan-email",
      password: "password123",
      role: "peminta",
    });

    expect(result.success).toBe(false);
  });

  it("rejects admin or unknown roles (SR-015)", () => {
    const adminAttempt = registerSchema.safeParse({
      email: "admin@example.com",
      password: "password123",
      role: "admin",
    });

    const unknownAttempt = registerSchema.safeParse({
      email: "user@example.com",
      password: "password123",
      role: "superadmin",
    });

    expect(adminAttempt.success).toBe(false);
    expect(unknownAttempt.success).toBe(false);
  });

  it("rejects extra status or verification fields via strict schema (SR-015)", () => {
    const result = registerSchema.safeParse({
      email: "pemasok@example.com",
      password: "password123",
      role: "pemasok",
      verificationStatus: "verified",
    });

    expect(result.success).toBe(false);
  });

  it("enforces password length 8..128 and preserves spaces, case, and unicode (SR-011)", () => {
    const tooShort = registerSchema.safeParse({
      email: "short@example.com",
      password: "1234567",
      role: "peminta",
    });

    expect(tooShort.success).toBe(false);

    const exact64WithUnicodeAndSpaces =
      "  Kata Sandi Rahasia 🚀 1234567890 ABCDEFGHIJKLMNOPQRSTUVWXYZ!  ";

    const valid64 = registerSchema.safeParse({
      email: "unicode@example.com",
      password: exact64WithUnicodeAndSpaces,
      role: "pemasok",
    });

    expect(valid64.success).toBe(true);

    if (valid64.success) {
      expect(valid64.data.password).toBe(exact64WithUnicodeAndSpaces);
    }

    const exact128 = "a".repeat(PASSWORD_MAX_LENGTH);

    const valid128 = registerSchema.safeParse({
      email: "max@example.com",
      password: exact128,
      role: "peminta",
    });

    expect(valid128.success).toBe(true);

    const tooLong = registerSchema.safeParse({
      email: "toolong@example.com",
      password: "a".repeat(PASSWORD_MAX_LENGTH + 1),
      role: "peminta",
    });

    expect(tooLong.success).toBe(false);
  });

  it("normalizes email and derives fallback user name", () => {
    expect(normalizeEmail("  A@X.COM ")).toBe("a@x.com");
    expect(deriveDefaultUserName("budi.umkm@example.com")).toBe("budi.umkm");
  });
});

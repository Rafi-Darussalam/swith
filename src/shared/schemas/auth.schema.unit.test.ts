import { describe, expect, it } from "vitest";

import {
  deriveDefaultUserName,
  loginSchema,
  normalizeEmail,
  PASSWORD_MAX_LENGTH,
  registerFormSchema,
  registerSchema,
  resolvePostLoginRedirect,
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

describe("loginSchema (US-102)", () => {
  it("normalizes email and preserves password verbatim including spaces and unicode (SR-011)", () => {
    const rawPassword = "  Sandi Rahasia 🚀 1234567890 ABC!  ";

    const result = loginSchema.safeParse({
      email: "  Peminta@Example.COM  ",
      password: rawPassword,
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.email).toBe("peminta@example.com");
      expect(result.data.password).toBe(rawPassword);
    }
  });

  it("rejects empty password or password exceeding 128 characters", () => {
    const emptyPassword = loginSchema.safeParse({
      email: "user@example.com",
      password: "",
    });

    const tooLongPassword = loginSchema.safeParse({
      email: "user@example.com",
      password: "a".repeat(PASSWORD_MAX_LENGTH + 1),
    });

    expect(emptyPassword.success).toBe(false);
    expect(tooLongPassword.success).toBe(false);
  });
});

describe("resolvePostLoginRedirect (US-102, SR-009)", () => {
  it("returns role-based default paths when no callbackUrl is given", () => {
    expect(
      resolvePostLoginRedirect({
        role: "pemasok",
        supplierVerificationStatus: "verified",
      })
    ).toBe("/supplier/listings");

    expect(
      resolvePostLoginRedirect({
        role: "pemasok",
        supplierVerificationStatus: "pending",
      })
    ).toBe("/supplier/verification-status");

    expect(
      resolvePostLoginRedirect({
        role: "peminta",
      })
    ).toBe("/listings");

    expect(
      resolvePostLoginRedirect({
        role: "admin",
      })
    ).toBe("/admin/verifications");
  });

  it("ignores external, protocol-relative, and auth-loop callback URLs", () => {
    expect(
      resolvePostLoginRedirect({
        callbackUrl: "https://evil.example/phish",
        role: "peminta",
      })
    ).toBe("/listings");

    expect(
      resolvePostLoginRedirect({
        callbackUrl: "//evil.example/phish",
        role: "peminta",
      })
    ).toBe("/listings");

    expect(
      resolvePostLoginRedirect({
        callbackUrl: "/login",
        role: "peminta",
      })
    ).toBe("/listings");

    expect(
      resolvePostLoginRedirect({
        callbackUrl: "/api/auth/sign-out",
        role: "admin",
      })
    ).toBe("/admin/verifications");
  });

  it("restricts unverified suppliers to verification-status and profile pages", () => {
    expect(
      resolvePostLoginRedirect({
        callbackUrl: "/profile",
        role: "pemasok",
        supplierVerificationStatus: "rejected",
      })
    ).toBe("/profile");

    expect(
      resolvePostLoginRedirect({
        callbackUrl: "/supplier/listings",
        role: "pemasok",
        supplierVerificationStatus: "pending",
      })
    ).toBe("/supplier/verification-status");
  });

  it("allows valid role-matching internal paths and rejects cross-role paths", () => {
    expect(
      resolvePostLoginRedirect({
        callbackUrl: "/listings/item-123?tab=detail",
        role: "peminta",
      })
    ).toBe("/listings/item-123?tab=detail");

    expect(
      resolvePostLoginRedirect({
        callbackUrl: "/admin/verifications",
        role: "peminta",
      })
    ).toBe("/listings");

    expect(
      resolvePostLoginRedirect({
        callbackUrl: "/admin/verifications/sub-1",
        role: "admin",
      })
    ).toBe("/admin/verifications/sub-1");
  });
});


describe("registerFormSchema (US-101 UI)", () => {
  const validForm = {
    email: "user@example.com",
    password: "password123",
    confirmPassword: "password123",
    role: "pemasok" as const,
  };

  it("accepts matching confirmation without changing the API payload contract", () => {
    const result = registerFormSchema.safeParse(validForm);

    expect(result.success).toBe(true);

    if (result.success) {
      const { confirmPassword: _confirmPassword, ...payload } = result.data;
      expect(payload).toEqual({
        email: "user@example.com",
        password: "password123",
        role: "pemasok",
      });
    }
  });

  it("rejects a mismatched password confirmation", () => {
    const result = registerFormSchema.safeParse({
      ...validForm,
      confirmPassword: "different-password",
    });

    expect(result.success).toBe(false);
  });

  it("rejects confirmation as an API payload field", () => {
    const result = registerSchema.safeParse({
      email: "user@example.com",
      password: "password123",
      role: "pemasok",
      confirmPassword: "password123",
    });

    expect(result.success).toBe(false);
  });
});

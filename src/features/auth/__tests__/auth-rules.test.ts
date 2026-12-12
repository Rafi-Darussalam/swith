import { hashPassword, verifyPassword } from "better-auth/crypto";
import { describe, expect, it } from "vitest";

import { resolvePostLoginRedirect } from "@/features/auth/redirect";
import { signInSchema, signUpSchema } from "@/features/auth/schemas";

describe("US-101 auth validation & password handling", () => {
  it("normalizes email and accepts pemasok/peminta roles", () => {
    const result = signUpSchema.safeParse({
      email: "  User.Name@Example.COM  ",
      password: "katasandi aman 123",
      role: "pemasok",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("user.name@example.com");
      expect(result.data.role).toBe("pemasok");
    }
  });

  it("rejects admin role and unexpected status fields (SR-015)", () => {
    const adminAttempt = signUpSchema.safeParse({
      email: "admin@example.com",
      password: "password123",
      role: "admin",
    });
    expect(adminAttempt.success).toBe(false);

    const statusInjection = signUpSchema.safeParse({
      email: "user@example.com",
      password: "password123",
      role: "pemasok",
      verificationStatus: "verified",
    });
    expect(statusInjection.success).toBe(false);
  });

  it("enforces 8..128 password length without trimming or altering spaces/Unicode (SR-011)", async () => {
    const unicodePass = `  Kopi Bandung ☕ ${"a".repeat(90)}  `;
    expect(unicodePass.length).toBeGreaterThan(64);
    expect(unicodePass.length).toBeLessThanOrEqual(128);

    const parsed = signUpSchema.safeParse({
      email: "unicode@example.com",
      password: unicodePass,
      role: "peminta",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.password).toBe(unicodePass);
    }

    expect(
      signUpSchema.safeParse({
        email: "short@example.com",
        password: "1234567",
        role: "peminta",
      }).success
    ).toBe(false);

    expect(
      signUpSchema.safeParse({
        email: "long@example.com",
        password: "a".repeat(129),
        role: "peminta",
      }).success
    ).toBe(false);

    // ADR-007 day-1 check: Better Auth scrypt verifies exact 64..128 Unicode+space password without truncation.
    const hashed = await hashPassword(unicodePass);
    expect(await verifyPassword({ hash: hashed, password: unicodePass })).toBe(
      true
    );
    expect(
      await verifyPassword({ hash: hashed, password: unicodePass.trim() })
    ).toBe(false);
  });

  it("accepts sign-in input and trims email only", () => {
    const parsed = signInSchema.safeParse({
      email: "  Test@Example.com ",
      password: "  secret  ",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("test@example.com");
      expect(parsed.data.password).toBe("  secret  ");
    }
  });
});

describe("US-102 safe post-login redirect (SR-009)", () => {
  it("routes each role to its default page when no target is provided", () => {
    expect(resolvePostLoginRedirect("admin", null)).toBe(
      "/admin/verifications"
    );
    expect(resolvePostLoginRedirect("pemasok", "verified")).toBe(
      "/supplier/listings"
    );
    expect(resolvePostLoginRedirect("pemasok", "pending")).toBe(
      "/supplier/verification-status"
    );
    expect(resolvePostLoginRedirect("peminta", null)).toBe("/listings");
  });

  it("blocks external URLs, protocol-relative URLs, and cross-role paths", () => {
    expect(
      resolvePostLoginRedirect("peminta", null, "https://evil.example/phish")
    ).toBe("/listings");
    expect(
      resolvePostLoginRedirect("peminta", null, "//evil.example/phish")
    ).toBe("/listings");
    expect(
      resolvePostLoginRedirect("peminta", null, "/admin/verifications")
    ).toBe("/listings");
    expect(
      resolvePostLoginRedirect("pemasok", "unsubmitted", "/supplier/listings")
    ).toBe("/supplier/verification-status");
  });

  it("allows valid role-authorized internal paths", () => {
    expect(resolvePostLoginRedirect("peminta", null, "/listings/123")).toBe(
      "/listings/123"
    );
    expect(
      resolvePostLoginRedirect("pemasok", "rejected", "/profile")
    ).toBe("/profile");
    expect(
      resolvePostLoginRedirect("admin", null, "/admin/verifications/abc")
    ).toBe("/admin/verifications/abc");
  });
});

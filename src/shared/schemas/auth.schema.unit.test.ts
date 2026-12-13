import { describe, expect, it } from "vitest";

import {
  PASSWORD_MAX_LENGTH,
  registerFormSchema,
  registerSchema,
} from "./auth.schema";

describe("registerSchema (US-101 API contract)", () => {
  it("accepts both public roles and normalizes email", () => {
    for (const role of ["pemasok", "peminta"] as const) {
      const result = registerSchema.safeParse({
        email: "  User@Example.COM ",
        password: "  Unicode 🚀 password  ",
        role,
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.email).toBe("user@example.com");
        expect(result.data.password).toBe("  Unicode 🚀 password  ");
        expect(result.data.role).toBe(role);
      }
    }
  });

  it("rejects admin, status fields, and unknown payload keys", () => {
    expect(
      registerSchema.safeParse({
        email: "admin@example.com",
        password: "password123",
        role: "admin",
      }).success
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        email: "user@example.com",
        password: "password123",
        role: "peminta",
        verificationStatus: "verified",
      }).success
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        email: "user@example.com",
        password: "password123",
        role: "peminta",
        confirmPassword: "password123",
      }).success
    ).toBe(false);
  });

  it("accepts passwords up to 128 characters without trimming", () => {
    const password = ` ${"a".repeat(PASSWORD_MAX_LENGTH - 2)} `;
    const result = registerSchema.safeParse({
      email: "user@example.com",
      password,
      role: "peminta",
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.password).toBe(password);
    }
  });
});

describe("registerFormSchema (US-101 UI)", () => {
  const validForm = {
    email: "user@example.com",
    password: "password123",
    confirmPassword: "password123",
    role: "pemasok" as const,
  };

  it("accepts a valid form while preserving the shared registration payload", () => {
    const result = registerFormSchema.safeParse(validForm);

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data).toEqual(validForm);
    }
  });

  it("rejects mismatched confirmation without changing the API schema", () => {
    expect(
      registerFormSchema.safeParse({
        ...validForm,
        confirmPassword: "different-password",
      }).success
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        email: validForm.email,
        password: validForm.password,
        role: validForm.role,
      }).success
    ).toBe(true);
  });
});

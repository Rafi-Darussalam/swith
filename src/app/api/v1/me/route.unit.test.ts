import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createMeRouteHandler } from "./handler";
import type { MeUserRecord } from "./handler";

const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

const meResponseSchema = z.object({
  data: z.object({
    id: z.string(),
    email: z.string(),
    name: z.string(),
    role: z.enum(["pemasok", "peminta", "admin"]),
    verificationStatus: z
      .enum(["unsubmitted", "pending", "verified", "rejected"])
      .nullable(),
    isProfileComplete: z.boolean().nullable(),
    defaultRedirectPath: z.string(),
    redirectPath: z.string(),
  }),
});

describe("GET /api/v1/me (US-102, SR-034, SR-054)", () => {
  it("returns 401 with no-store header when session is missing", async () => {
    const { GET } = createMeRouteHandler({
      getSession: () => null,
      findUserById: () => null,
    });

    const response = await GET(new Request("http://localhost:3000/api/v1/me"));
    const json = errorSchema.parse(await response.json());

    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(json.error.code).toBe("UNAUTHENTICATED");
  });

  it("returns unverified supplier identity and forces safe redirect", async () => {
    const supplier: MeUserRecord = {
      id: "user-sup-1",
      email: "pemasok@example.com",
      name: "Pemasok Bandung",
      role: "pemasok",
      supplierProfile: {
        verificationStatus: "pending",
      },
      requesterProfile: null,
    };

    const { GET } = createMeRouteHandler({
      getSession: () => ({ userId: supplier.id }),
      findUserById: () => supplier,
    });

    const response = await GET(
      new Request(
        "http://localhost:3000/api/v1/me?callbackUrl=/supplier/listings",
      ),
    );

    const json = meResponseSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(json.data).toEqual({
      id: "user-sup-1",
      email: "pemasok@example.com",
      name: "Pemasok Bandung",
      role: "pemasok",
      verificationStatus: "pending",
      isProfileComplete: null,
      defaultRedirectPath: "/supplier/verification-status",
      redirectPath: "/supplier/verification-status",
    });
  });

  it("returns requester profile completeness and preserves safe internal callbackUrl", async () => {
    const requester: MeUserRecord = {
      id: "user-req-1",
      email: "peminta@example.com",
      name: "UMKM Jaya",
      role: "peminta",
      supplierProfile: null,
      requesterProfile: {
        name: "UMKM Jaya",
        requesterType: "umkm",
        regencyId: "3273",
        districtId: "327301",
        whatsappNumber: "+6281234567890",
      },
    };

    const { GET } = createMeRouteHandler({
      getSession: () => ({ userId: requester.id }),
      findUserById: () => requester,
    });

    const response = await GET(
      new Request("http://localhost:3000/api/v1/me?callbackUrl=/listings/abc"),
    );

    const json = meResponseSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(json.data.isProfileComplete).toBe(true);
    expect(json.data.verificationStatus).toBeNull();
    expect(json.data.defaultRedirectPath).toBe("/listings");
    expect(json.data.redirectPath).toBe("/listings/abc");
  });

  it("ignores external callbackUrl for admin and returns admin default redirect", async () => {
    const admin: MeUserRecord = {
      id: "user-adm-1",
      email: "admin@example.com",
      name: "Admin Swith",
      role: "admin",
      supplierProfile: null,
      requesterProfile: null,
    };

    const { GET } = createMeRouteHandler({
      getSession: () => ({ userId: admin.id }),
      findUserById: () => admin,
    });

    const response = await GET(
      new Request(
        "http://localhost:3000/api/v1/me?callbackUrl=https://evil.example",
      ),
    );

    const json = meResponseSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(json.data.defaultRedirectPath).toBe("/admin");
    expect(json.data.redirectPath).toBe("/admin");
  });
});

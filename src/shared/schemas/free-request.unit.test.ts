import { describe, expect, it } from "vitest";

import {
  cancelFreeRequestSchema,
  createFreeRequestSchema,
} from "./free-request";

const VALID_LISTING_ID = "0193d801-1122-7a00-8899-aabbccddeeff";

const createValidInput = (overrides: Record<string, unknown> = {}) => ({
  listingId: VALID_LISTING_ID,
  quantity: "5",
  note: "Catatan permintaan",
  ...overrides,
});

describe("createFreeRequestSchema (US501)", () => {
  it("accepts valid input and transforms quantity into a number", () => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ note: "  Mohon kabari sebelum dikirim  " }),
    );

    expect(result.success).toBe(true);

    if (!result.success) {
      return;
    }

    expect(result.data).toEqual({
      listingId: VALID_LISTING_ID,
      quantity: 5,
      note: "Mohon kabari sebelum dikirim",
    });
  });

  it("accepts the quantity boundaries", () => {
    const minimum = createFreeRequestSchema.safeParse(
      createValidInput({ quantity: "1" }),
    );
    const maximum = createFreeRequestSchema.safeParse(
      createValidInput({ quantity: "1000000" }),
    );

    expect(minimum.success).toBe(true);
    expect(maximum.success).toBe(true);
  });

  it("rejects an invalid listing ID", () => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ listingId: "not-a-uuid" }),
    );

    expect(result.success).toBe(false);
  });

  it.each([
    { label: "zero", quantity: "0" },
    { label: "negative", quantity: "-5" },
    { label: "decimal", quantity: "1.5" },
    { label: "scientific notation", quantity: "1e3" },
    { label: "hexadecimal notation", quantity: "0x10" },
    { label: "leading plus sign", quantity: "+5" },
    { label: "surrounding whitespace", quantity: " 5 " },
    { label: "non-ASCII digits", quantity: "٥" },
    { label: "above the maximum", quantity: "1000001" },
    { label: "unsafe integer", quantity: "9007199254740992" },
    { label: "numeric input instead of raw text", quantity: 5 },
  ])("rejects $label quantity input", ({ quantity }) => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ quantity }),
    );

    expect(result.success).toBe(false);
  });

  it("rejects a quantity too large to convert safely", () => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ quantity: "9".repeat(400) }),
    );

    expect(result.success).toBe(false);
  });

  it("accepts an omitted note", () => {
    const input = createValidInput();
    const { note: _note, ...inputWithoutNote } = input;
    const result = createFreeRequestSchema.safeParse(inputWithoutNote);

    expect(result.success).toBe(true);
  });

  it("accepts an explicitly undefined note", () => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ note: undefined }),
    );

    expect(result.success).toBe(true);
  });

  it("accepts an empty note", () => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ note: "" }),
    );

    expect(result.success).toBe(true);
  });

  it("accepts a whitespace-only note as empty after trimming", () => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ note: "   " }),
    );

    expect(result.success).toBe(true);

    if (!result.success) {
      return;
    }

    expect(result.data.note).toBe("");
  });

  it("rejects a one-character note", () => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ note: "A" }),
    );

    expect(result.success).toBe(false);
  });

  it("accepts a two-character note", () => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ note: "OK" }),
    );

    expect(result.success).toBe(true);
  });

  it("accepts a 300-character note", () => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ note: "a".repeat(300) }),
    );

    expect(result.success).toBe(true);
  });

  it("rejects a 301-character note", () => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ note: "a".repeat(301) }),
    );

    expect(result.success).toBe(false);
  });

  it("keeps note content as plain text without interpreting markup or links", () => {
    const plainText = "<b>Info</b> https://example.com";
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ note: plainText }),
    );

    expect(result.success).toBe(true);

    if (!result.success) {
      return;
    }

    expect(result.data.note).toBe(plainText);
  });

  it("rejects arbitrary extra properties", () => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({ unexpectedProperty: "not allowed" }),
    );

    expect(result.success).toBe(false);
  });

  it("rejects mass-assignment and server-controlled properties", () => {
    const result = createFreeRequestSchema.safeParse(
      createValidInput({
        requesterUserId: "requester-1",
        supplierUserId: "supplier-1",
        status: "pending",
        createdAt: "2026-12-15T00:00:00.000Z",
        snapshots: { listing: { title: "Injected title" } },
      }),
    );

    expect(result.success).toBe(false);
  });
});

const VALID_FREE_REQUEST_ID = "0193d801-1122-7a00-8899-aabbccddeeff";

describe("US502 action input schemas", () => {
  it("accepts approval and cancellation with only a valid Free Request ID", async () => {
    const { approveFreeRequestSchema, cancelFreeRequestApprovalSchema } =
      await import("./free-request");

    expect(
      approveFreeRequestSchema.safeParse({
        freeRequestId: VALID_FREE_REQUEST_ID,
      }).success,
    ).toBe(true);
    expect(
      cancelFreeRequestApprovalSchema.safeParse({
        freeRequestId: VALID_FREE_REQUEST_ID,
      }).success,
    ).toBe(true);
  });

  it("rejects invalid Free Request IDs", async () => {
    const {
      approveFreeRequestSchema,
      rejectFreeRequestSchema,
      cancelFreeRequestApprovalSchema,
    } = await import("./free-request");

    for (const schema of [
      approveFreeRequestSchema,
      rejectFreeRequestSchema,
      cancelFreeRequestApprovalSchema,
    ]) {
      expect(schema.safeParse({ freeRequestId: "not-a-uuid" }).success).toBe(
        false,
      );
    }
  });

  it("rejects client-controlled status, actor, ownership, listing, and stock fields", async () => {
    const {
      approveFreeRequestSchema,
      rejectFreeRequestSchema,
      cancelFreeRequestApprovalSchema,
    } = await import("./free-request");

    const injected = {
      freeRequestId: VALID_FREE_REQUEST_ID,
      status: "approved",
      actorUserId: "attacker",
      supplierUserId: "attacker",
      requesterUserId: "attacker",
      listingId: "0193d801-1122-7a00-8899-aabbccddeeff",
      stockQuantity: 999,
    };

    expect(approveFreeRequestSchema.safeParse(injected).success).toBe(false);
    expect(rejectFreeRequestSchema.safeParse(injected).success).toBe(false);
    expect(cancelFreeRequestApprovalSchema.safeParse(injected).success).toBe(
      false,
    );
  });

  it("accepts rejection without a reason", async () => {
    const { rejectFreeRequestSchema } = await import("./free-request");
    const result = rejectFreeRequestSchema.safeParse({
      freeRequestId: VALID_FREE_REQUEST_ID,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.rejectionReason).toBeUndefined();
    }
  });

  it("trims and accepts a valid rejection reason as plain text", async () => {
    const { rejectFreeRequestSchema } = await import("./free-request");
    const plainText = "<b>Konfirmasi</b> https://example.test";

    const result = rejectFreeRequestSchema.safeParse({
      freeRequestId: VALID_FREE_REQUEST_ID,
      rejectionReason: `  ${plainText}  `,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.rejectionReason).toBe(plainText);
    }
  });

  it("normalizes an empty or whitespace-only rejection reason to null", async () => {
    const { rejectFreeRequestSchema } = await import("./free-request");

    for (const rejectionReason of ["", "    ", null]) {
      const result = rejectFreeRequestSchema.safeParse({
        freeRequestId: VALID_FREE_REQUEST_ID,
        rejectionReason,
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.rejectionReason).toBeNull();
      }
    }
  });

  it("rejects rejection reasons shorter than 2 or longer than 300 characters after trim", async () => {
    const { rejectFreeRequestSchema } = await import("./free-request");

    expect(
      rejectFreeRequestSchema.safeParse({
        freeRequestId: VALID_FREE_REQUEST_ID,
        rejectionReason: " A ",
      }).success,
    ).toBe(false);
    expect(
      rejectFreeRequestSchema.safeParse({
        freeRequestId: VALID_FREE_REQUEST_ID,
        rejectionReason: "a".repeat(301),
      }).success,
    ).toBe(false);
    expect(
      rejectFreeRequestSchema.safeParse({
        freeRequestId: VALID_FREE_REQUEST_ID,
        rejectionReason: "a".repeat(300),
      }).success,
    ).toBe(true);
  });

  it("rejects non-string rejection reasons and unknown keys", async () => {
    const { rejectFreeRequestSchema } = await import("./free-request");

    expect(
      rejectFreeRequestSchema.safeParse({
        freeRequestId: VALID_FREE_REQUEST_ID,
        rejectionReason: 123,
      }).success,
    ).toBe(false);
    expect(
      rejectFreeRequestSchema.safeParse({
        freeRequestId: VALID_FREE_REQUEST_ID,
        extra: true,
      }).success,
    ).toBe(false);
  });
});

describe("cancelFreeRequestSchema (US505)", () => {
  it("accepts only a valid Free Request UUID", () => {
    expect(
      cancelFreeRequestSchema.safeParse({
        freeRequestId: VALID_FREE_REQUEST_ID,
      }).success,
    ).toBe(true);
  });

  it("rejects malformed request identifiers", () => {
    for (const freeRequestId of ["", "not-a-uuid", "123", null]) {
      expect(cancelFreeRequestSchema.safeParse({ freeRequestId }).success).toBe(
        false,
      );
    }
  });

  it.each([
    "requesterUserId",
    "actorUserId",
    "status",
    "cancelledAt",
    "listingId",
  ])("rejects client-controlled %s", (property) => {
    expect(
      cancelFreeRequestSchema.safeParse({
        freeRequestId: VALID_FREE_REQUEST_ID,
        [property]: "attacker-controlled",
      }).success,
    ).toBe(false);
  });

  it("rejects any extra property because the schema is strict", () => {
    expect(
      cancelFreeRequestSchema.safeParse({
        freeRequestId: VALID_FREE_REQUEST_ID,
        unexpected: true,
      }).success,
    ).toBe(false);
  });
});

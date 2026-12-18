import { describe, expect, it } from "vitest";

import { ApiClientError } from "@/lib/api-client";
import type { SupplierFreeRequestListItem } from "@/modules/free-request";

import {
  formatSubmittedAt,
  getApprovalBlockReason,
  getContactErrorMessage,
  getRejectionReasonError,
  getRequestFilterCounts,
  getRequesterTypeLabel,
  matchesRequestFilter,
  parseFreeRequestContactPayload,
  REQUEST_STATUS_LABELS,
} from "./supplier-free-requests";

const buildRequest = (
  overrides: Partial<SupplierFreeRequestListItem> = {},
): SupplierFreeRequestListItem => ({
  id: "request-1",
  requester: {
    name: "UMKM Contoh",
    type: "umkm",
    regencyName: "Kota Bandung",
    districtName: "Cicendo",
    verificationLabel: "Peminta belum diverifikasi",
  },
  quantity: 2,
  unit: "karung",
  note: null,
  submittedAt: "2026-12-10T00:00:00.000Z",
  status: "pending",
  ...overrides,
});

describe("supplier free request helpers", () => {
  it("derives request counts and preserves oldest-first order when filtering", () => {
    const requests = [
      buildRequest({ id: "oldest", status: "pending" }),
      buildRequest({ id: "middle", status: "approved" }),
      buildRequest({ id: "newest", status: "rejected" }),
      buildRequest({ id: "latest", status: "cancelled_by_supplier" }),
    ];

    expect(getRequestFilterCounts(requests)).toEqual({
      all: 4,
      pending: 1,
      approved: 1,
      history: 2,
    });

    expect(
      requests
        .filter((request) => matchesRequestFilter(request.status, "all"))
        .map((request) => request.id),
    ).toEqual(["oldest", "middle", "newest", "latest"]);

    expect(
      requests
        .filter((request) => matchesRequestFilter(request.status, "pending"))
        .map((request) => request.id),
    ).toEqual(["oldest"]);

    expect(
      requests
        .filter((request) => matchesRequestFilter(request.status, "approved"))
        .map((request) => request.id),
    ).toEqual(["middle"]);

    expect(
      requests
        .filter((request) => matchesRequestFilter(request.status, "history"))
        .map((request) => request.id),
    ).toEqual(["newest", "latest"]);
  });

  it("provides readable status labels for every request status", () => {
    expect(REQUEST_STATUS_LABELS).toEqual({
      pending: "Menunggu",
      approved: "Disetujui",
      rejected: "Ditolak",
      cancelled: "Dibatalkan",
      expired: "Kedaluwarsa",
      cancelled_by_supplier: "Dibatalkan Pemasok",
    });
  });

  it("maps requester business types with a safe fallback", () => {
    expect(getRequesterTypeLabel("umkm")).toBe("UMKM");
    expect(getRequesterTypeLabel("pengrajin")).toBe("Pengrajin");
    expect(getRequesterTypeLabel("koperasi")).toBe("koperasi");
    expect(getRequesterTypeLabel("   ")).toBe("Lainnya");
  });

  it("blocks approval for closed or out-of-stock listings and insufficient stock", () => {
    const request = buildRequest({ quantity: 5, unit: "karung" });

    expect(
      getApprovalBlockReason(
        { status: "closed", stockQuantity: 10, unit: "karung" },
        request,
      ),
    ).toContain("ditutup");

    expect(
      getApprovalBlockReason(
        { status: "out_of_stock", stockQuantity: 0, unit: "karung" },
        request,
      ),
    ).toContain("habis");

    expect(
      getApprovalBlockReason(
        { status: "active", stockQuantity: 4, unit: "karung" },
        request,
      ),
    ).toBe(
      "Stok tersedia (4 karung) lebih sedikit dari jumlah yang diminta (5 karung).",
    );

    expect(
      getApprovalBlockReason(
        { status: "active", stockQuantity: 5, unit: "karung" },
        request,
      ),
    ).toBeNull();
  });

  it("validates optional rejection reasons between 2 and 300 characters", () => {
    expect(getRejectionReasonError("")).toBeNull();
    expect(getRejectionReasonError("   \n\t ")).toBeNull();
    expect(getRejectionReasonError("x")).toContain("minimal 2 karakter");
    expect(getRejectionReasonError("  ok  ")).toBeNull();
    expect(getRejectionReasonError("x".repeat(301))).toContain(
      "maksimal 300 karakter",
    );
  });

  it("formats submission dates deterministically in Jakarta time", () => {
    const formatted = formatSubmittedAt("2026-12-10T00:00:00.000Z");

    expect(formatted).toContain("2026");
    expect(formatted).toContain("Desember");
    expect(formatted).toContain("07.00");
    expect(formatSubmittedAt("not-a-date")).toBe("not-a-date");
  });

  it("validates contact responses and only accepts safe WhatsApp links", () => {
    expect(
      parseFreeRequestContactPayload({
        data: {
          counterpartyName: "UMKM Contoh",
          whatsappNumber: "6281234567890",
          whatsappUrl: "https://wa.me/6281234567890",
        },
      }),
    ).toEqual({
      counterpartyName: "UMKM Contoh",
      whatsappNumber: "6281234567890",
      whatsappUrl: "https://wa.me/6281234567890",
    });

    expect(() =>
      parseFreeRequestContactPayload({
        data: {
          counterpartyName: "UMKM Contoh",
          whatsappNumber: "6281234567890",
          whatsappUrl: "javascript:alert(1)",
        },
      }),
    ).toThrow(ApiClientError);

    expect(() => parseFreeRequestContactPayload({ data: null })).toThrow(
      ApiClientError,
    );
  });

  it("maps contact API and network errors to safe user messages", () => {
    expect(
      getContactErrorMessage(
        new ApiClientError("Unauthorized", 401, "UNAUTHENTICATED"),
      ),
    ).toContain("login kembali");
    expect(
      getContactErrorMessage(new ApiClientError("Forbidden", 403, "FORBIDDEN")),
    ).toContain("tidak memiliki akses");
    expect(
      getContactErrorMessage(
        new ApiClientError("Conflict", 409, "INVALID_STATE_TRANSITION"),
      ),
    ).toContain("berstatus Disetujui");
    expect(
      getContactErrorMessage(new ApiClientError("Not found", 404, "NOT_FOUND")),
    ).toContain("tidak ditemukan");
    expect(getContactErrorMessage(new Error("network down"))).toContain(
      "gangguan jaringan",
    );
  });
});

import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/modules/listing/actions", () => ({
  createListingAction: vi.fn(),
}));

import { CreateListingForm } from "./create-listing-form";

describe("CreateListingForm", () => {
  it("renders cleanly for an unverified supplier", () => {
    const html = renderToString(
      createElement(CreateListingForm, { isVerifiedSupplier: false }),
    );

    expect(html).toContain("Akun Pemasok Belum Terverifikasi");
  });

  it("renders cleanly for a verified supplier", () => {
    const html = renderToString(
      createElement(CreateListingForm, { isVerifiedSupplier: true }),
    );

    expect(html).toContain("Posting Barang");
  });
});

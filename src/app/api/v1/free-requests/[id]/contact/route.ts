import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeWhatsappNumber } from "@/shared/schemas/profile";

const NO_STORE_CACHE_CONTROL = "no-store, private";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

const jsonError = (code: string, message: string, status: number) =>
  NextResponse.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": NO_STORE_CACHE_CONTROL } },
  );

export const GET = async (
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) => {
  try {
    const session = await auth.api.getSession({ headers: request.headers });

  if (session === null) {
    return jsonError(
      "UNAUTHENTICATED",
      "Silakan login terlebih dahulu.",
      401,
    );
  }

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return jsonError("NOT_FOUND", "Kontak tidak tersedia.", 404);
  }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    });

    if (user?.role !== "peminta" && user?.role !== "pemasok") {
      return jsonError("FORBIDDEN", "Akses kontak tidak diizinkan.", 403);
    }

    const freeRequest = await prisma.freeRequest.findFirst({
      where: {
        id,
        status: "approved",
        OR: [
          { requesterUserId: session.user.id },
          { supplierUserId: session.user.id },
        ],
      },
      select: {
        requesterUserId: true,
        supplierUserId: true,
        requesterWhatsappSnapshot: true,
        listingTitleSnapshot: true,
        supplier: {
          select: {
            supplierProfile: {
              select: {
                activeSubmission: {
                  select: { whatsappNumber: true },
                },
              },
            },
          },
        },
      },
    });

    if (freeRequest === null) {
      return jsonError("NOT_FOUND", "Kontak tidak tersedia.", 404);
    }

    const rawNumber =
      user.role === "peminta"
        ? freeRequest.supplier.supplierProfile?.activeSubmission?.whatsappNumber
        : freeRequest.requesterWhatsappSnapshot;

    if (
      (user.role === "peminta" &&
        freeRequest.requesterUserId !== session.user.id) ||
      (user.role === "pemasok" &&
        freeRequest.supplierUserId !== session.user.id) ||
      rawNumber === null ||
      rawNumber === undefined
    ) {
      return jsonError("NOT_FOUND", "Kontak tidak tersedia.", 404);
    }

    const normalizedNumber = normalizeWhatsappNumber(rawNumber);
    if (!/^\d{10,14}$/u.test(normalizedNumber)) {
      return jsonError(
        "INTERNAL_ERROR",
        "Kontak belum dapat digunakan. Silakan hubungi dukungan.",
        500,
      );
    }

    const message =
      "Halo, saya ingin mengatur pengambilan barang " +
      freeRequest.listingTitleSnapshot +
      " melalui Swith.";
    const whatsappUrl =
      "https://wa.me/" +
      normalizedNumber +
      "?text=" +
      encodeURIComponent(message);

    return NextResponse.json(
      { data: { whatsappUrl } },
      {
        status: 200,
        headers: { "Cache-Control": NO_STORE_CACHE_CONTROL },
      },
    );
  } catch {
    return jsonError(
      "INTERNAL_ERROR",
      "Gagal mengambil kontak. Silakan coba lagi.",
      500,
    );
  }
};

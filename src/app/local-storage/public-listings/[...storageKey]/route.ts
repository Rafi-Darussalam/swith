import { readFile, realpath } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

const MIME_TYPES = {
  jpg: "image/jpeg",
  png: "image/png",
} as const;

interface RouteContext {
  params: Promise<{ storageKey: string[] }>;
}

export const GET = async (_request: Request, context: RouteContext) => {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Foto tidak ditemukan." } },
      { status: 404 },
    );
  }

  const { storageKey } = await context.params;
  const key = storageKey.join("/");

  if (
    storageKey.length !== 2 ||
    storageKey[0] !== "listings" ||
    !/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png)$/iu.test(
      storageKey[1] ?? "",
    )
  ) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Foto tidak ditemukan." } },
      { status: 404 },
    );
  }

  const root = path.resolve(process.cwd(), ".local-storage", "public-listings");
  const target = path.resolve(root, key);

  if (!target.startsWith(`${root}${path.sep}`)) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Foto tidak ditemukan." } },
      { status: 404 },
    );
  }

  try {
    const realRoot = await realpath(root);
    const realTarget = await realpath(target);

    if (!realTarget.startsWith(`${realRoot}${path.sep}`)) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Foto tidak ditemukan." } },
        { status: 404 },
      );
    }

    const bytes = await readFile(realTarget);
    const extension = path
      .extname(target)
      .slice(1)
      .toLowerCase() as keyof typeof MIME_TYPES;

    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": MIME_TYPES[extension],
        "Content-Length": String(bytes.byteLength),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=3600, immutable",
      },
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Foto tidak ditemukan." } },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "STORAGE_UNAVAILABLE",
          message: "Foto tidak dapat dibaca.",
        },
      },
      { status: 500 },
    );
  }
};

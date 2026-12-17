import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";

const LOCAL_STORAGE_ROOT = resolve(process.cwd(), ".local-storage");
const UUID_IMAGE_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png)$/iu;

const notFound = () => new Response(null, { status: 404 });

export const GET = async (
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
) => {
  const { path } = await context.params;

  if (
    path.length !== 3 ||
    path[0] !== "public-listings" ||
    path[1] !== "listings" ||
    !UUID_IMAGE_PATTERN.test(path[2] ?? "")
  ) {
    return notFound();
  }

  const filePath = resolve(LOCAL_STORAGE_ROOT, ...path);
  if (!filePath.startsWith(LOCAL_STORAGE_ROOT + sep)) {
    return notFound();
  }

  try {
    const bytes = await readFile(filePath);
    const contentType = path[2]?.endsWith(".png") ? "image/png" : "image/jpeg";

    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return notFound();
  }
};

import type { NextConfig } from "next";

const getStorageRemotePattern = (
  value: string | undefined,
  usePublicBucketPath = false,
) => {
  if (value === undefined || value.trim().length === 0) {
    return null;
  }

  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }

    const basePath = usePublicBucketPath
      ? "/storage/v1/object/public/public-listings"
      : url.pathname.replace(/\\/+$/u, "");

    return {
      protocol: url.protocol.slice(0, -1) as "https" | "http",
      hostname: url.hostname,
      ...(url.port.length > 0 ? { port: url.port } : {}),
      pathname: basePath + "/**",
    };
  } catch {
    return null;
  }
};

const storageRemotePatterns = [
  getStorageRemotePattern(process.env.PUBLIC_STORAGE_BASE_URL),
  getStorageRemotePattern(process.env.SUPABASE_URL, true),
].filter((pattern): pattern is NonNullable<typeof pattern> => pattern !== null);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      ...storageRemotePatterns,
      {
        protocol: "https",
        hostname: "dglbwolcvkxihpbevsdz.supabase.co",
        pathname: "/storage/v1/object/public/public-listings/**",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

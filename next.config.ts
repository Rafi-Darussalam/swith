import type { NextConfig } from "next";

const resolvePublicStorageBaseUrl = () => {
  const configuredBaseUrl = process.env.PUBLIC_STORAGE_BASE_URL?.trim();

  if (configuredBaseUrl !== undefined && configuredBaseUrl.length > 0) {
    return configuredBaseUrl;
  }

  const supabaseUrl = (
    process.env.SUPABASE_URL ?? process.env.STORAGE_URL
  )?.trim();

  if (supabaseUrl !== undefined && supabaseUrl.length > 0) {
    return `${supabaseUrl.replace(/\/+$/u, "")}/storage/v1/object/public/public-listings`;
  }

  return null;
};

const publicStorageRemotePattern = (() => {
  const baseUrl = resolvePublicStorageBaseUrl();

  if (baseUrl === null) {
    return null;
  }

  try {
    const url = new URL(baseUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }

    return {
      protocol: url.protocol.slice(0, -1) as "https" | "http",
      hostname: url.hostname,
      ...(url.port.length > 0 ? { port: url.port } : {}),
      pathname: url.pathname.replace(/\/+$/u, "") + "/**",
    };
  } catch {
    return null;
  }
})();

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
      ...(publicStorageRemotePattern === null
        ? []
        : [publicStorageRemotePattern]),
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

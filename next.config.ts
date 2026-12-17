import type { NextConfig } from "next";

const publicStorageRemotePattern = (() => {
  const baseUrl = process.env.PUBLIC_STORAGE_BASE_URL;

  if (baseUrl === undefined || baseUrl.length === 0) {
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

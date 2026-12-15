import type { NextConfig } from "next";

const NO_STORE = "no-store, no-cache, must-revalidate, max-age=0";

// Halaman yang dilindungi PIN: tidak boleh di-cache (tombol Back tidak boleh memunculkan data sensitif).
const protectedPaths = [
  "/products",
  "/categories",
  "/inventory",
  "/services",
  "/expenses",
  "/reports",
  "/settings",
  "/backup",
];

const noStoreHeaders = [
  { key: "Cache-Control", value: NO_STORE },
  { key: "Pragma", value: "no-cache" },
  { key: "Expires", value: "0" },
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["firebase-admin", "bcryptjs"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      ...protectedPaths.flatMap((p) => [
        { source: p, headers: noStoreHeaders },
        { source: `${p}/:path*`, headers: noStoreHeaders },
      ]),
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: NO_STORE }] },
    ];
  },
};

export default nextConfig;

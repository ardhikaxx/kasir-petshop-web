import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AURORA VETCARE - Kasir Pet Shop",
    short_name: "Aurora Kasir",
    description: "Sistem Point of Sale, Inventaris, Layanan Jasa, dan Pembukuan Pet Shop Aurora Vetcare",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FAF8F5",
    theme_color: "#8C5647",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}

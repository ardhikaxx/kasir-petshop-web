// Service worker minimal agar aplikasi dapat dipasang (PWA). Semua request tetap lewat jaringan (data kasir selalu terbaru).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

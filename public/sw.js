/* COACHLINE — Service Worker (PWA app shell, Phase 3).
 *
 * Cache terstruktur, versioned:
 *   - SHELL_CACHE: app shell (manifest + ikon + halaman utama)
 *   - DATA_CACHE:  data liga per file (/data/*.json) — stale-while-revalidate
 *   - PAGES_CACHE: runtime cache halaman (navigasi) — network-first
 *
 * Update TIDAK agresif: versi baru menunggu sampai UI game meminta
 * aktivasi lewat message { type: "SKIP_WAITING" }. clients.claim()
 * hanya berjalan setelah aktivasi, supaya sesi pertandingan yang sedang
 * berjalan tidak diganggu.
 */

// Versi cache — naikkan saat app shell berubah agar cache lama dibersihkan.
const VERSION = "v1";
const SHELL_CACHE = `coachline-shell-${VERSION}`;
const DATA_CACHE = `coachline-data-${VERSION}`;
const PAGES_CACHE = `coachline-pages-${VERSION}`;
const ALL_CACHES = [SHELL_CACHE, DATA_CACHE, PAGES_CACHE];

// App shell minimal yang di-precache saat install.
const SHELL_ASSETS = [
  "/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/icon-180.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .catch((err) => {
        // Install gagal sebagian bukan alasan menghentikan SW: runtime
        // cache akan mengisi kekurangan saat halaman dipakai.
        console.warn("[coachline-sw] precache sebagian gagal:", err);
      }),
  );
  // JANGAN skipWaiting di sini — versi baru menunggu persetujuan UI.
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("coachline-") && !ALL_CACHES.includes(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function isDataRequest(url) {
  return url.pathname.startsWith("/data/") && url.pathname.endsWith(".json");
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    /\.(?:js|css|png|jpg|jpeg|webp|avif|svg|woff2?)$/i.test(url.pathname)
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 1) Data liga (/data/*.json): stale-while-revalidate — data besar
  //    (7.977 pemain / 250 klub / 13 liga) tetap bisa dibuka offline
  //    setelah sekali dimuat, dan diperbarui di latar belakang.
  if (isDataRequest(url)) {
    event.respondWith(
      caches.open(DATA_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          const network = fetch(request)
            .then((response) => {
              if (response.ok) cache.put(request, response.clone());
              return response;
            })
            .catch(() => cached);
          return cached || network;
        }),
      ),
    );
    return;
  }

  // 2) Aset statis (JS/CSS hasil build, ikon): cache-first, isi saat miss.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(SHELL_CACHE).then((cache) =>
        cache.match(request).then(
          (cached) =>
            cached ||
            fetch(request).then((response) => {
              if (response.ok) cache.put(request, response.clone());
              return response;
            }),
        ),
      ),
    );
    return;
  }

  // 3) Navigasi / halaman lain: network-first, fallback ke cache.
  //    Halaman pertandingan tidak boleh disajikan basi saat online.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(PAGES_CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => cached || caches.match("/")),
      ),
  );
});

/* Service worker Smart Finance Tracker.
 * - Aset statis (/_next/static, ikon): cache-first.
 * - Halaman (navigasi): network-first, jatuh ke /offline saat tidak ada koneksi.
 * - /api/* dan halaman terautentikasi TIDAK di-cache di sini (tanpa cache publik untuk data keuangan);
 *   data offline hanya disimpan lokal lewat IndexedDB per akun dan dihapus saat keluar. */
const VERSION = "v5"; // naikkan saat ikon/aset tak-berhash berubah agar cache lama dibuang
const STATIC_CACHE = `sft-static-${VERSION}`;
const PAGE_CACHE = `sft-pages-${VERSION}`;
const OFFLINE_URL = "/offline";

/* Simpan halaman /offline beserta seluruh aset /_next/static yang dipakainya, supaya halaman itu
 * benar-benar berfungsi (tombol, gaya) saat tidak ada koneksi. */
async function precacheOffline() {
  const pages = await caches.open(PAGE_CACHE);
  const res = await fetch(new Request(OFFLINE_URL, { cache: "reload" }));
  if (!res.ok) throw new Error("offline page unavailable");
  const html = await res.clone().text();
  await pages.put(OFFLINE_URL, res);
  const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s\\)]+\.(?:js|css)/g) || [])];
  const statics = await caches.open(STATIC_CACHE);
  await Promise.all(assets.map((a) => statics.add(a).catch(() => {})));
}

self.addEventListener("install", (event) => {
  // Tidak langsung mengambil alih: versi baru menunggu sampai pengguna memilih "Muat ulang" (SKIP_WAITING) agar data yang sedang diisi tidak hilang.
  event.waitUntil(precacheOffline());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![STATIC_CACHE, PAGE_CACHE].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

// Background Sync (Chromium): saat koneksi kembali, minta halaman yang terbuka mengosongkan antrean offline.
self.addEventListener("sync", (event) => {
  if (event.tag !== "sft-flush") return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => { cs.forEach((c) => c.postMessage({ type: "FLUSH_QUEUE" })); }),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // lintas-origin langsung ke jaringan

  // Ikon/merek tak-berhash: tampilkan cache lalu perbarui di latar (stale-while-revalidate) supaya ikon baru tidak macet.
  if (url.pathname.startsWith("/icons/") || url.pathname.startsWith("/brand/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      }),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/ocr/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => {
        const cache = await caches.open(PAGE_CACHE);
        return (await cache.match(OFFLINE_URL)) || Response.error();
      }),
    );
  }
});

/* Notifikasi push: payload JSON {title, body, url, tag} dikirim server (Web Push + VAPID). */
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "Smart Finance", body: event.data ? event.data.text() : "" }; }
  event.waitUntil(
    self.registration.showNotification(data.title || "Smart Finance", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag || undefined,
      data: { url: data.url || "/notifikasi" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/notifikasi";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); }
      }
      return self.clients.openWindow(url);
    }),
  );
});

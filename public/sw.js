/* MEDIQUIZ · service worker de producción para GitHub Pages */
const VERSION = "mediquiz-static-v3";
const BASE = new URL("./", self.location.href).pathname;
const SHELL = [
  BASE,
  `${BASE}manifest.webmanifest`,
  `${BASE}offline.html`,
  `${BASE}favicon.svg`,
  `${BASE}icons/icon-192.png`,
  `${BASE}icons/icon-512.png`,
  `${BASE}icons/apple-touch-icon.png`,
  `${BASE}fonts/nunito-latin.woff2`,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(BASE, copy));
          return response;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match(BASE)) || caches.match(`${BASE}offline.html`)),
    );
    return;
  }

  if (url.pathname === `${BASE}favicon.svg` || url.pathname === `${BASE}manifest.webmanifest` || url.pathname === `${BASE}offline.html` || url.pathname.startsWith(`${BASE}assets/`) || url.pathname.startsWith(`${BASE}fonts/`) || url.pathname.startsWith(`${BASE}icons/`)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
  }
});

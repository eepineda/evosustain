/* Evoford News service worker: resilient app shell, network-first pages, offline page fallback. */
"use strict";

const VERSION = "evoford-news-pwa-v113";
const SHELL = VERSION + "-shell";
const STATIC = VERSION + "-static";
const PRECACHE = [\n  "/news/aula-innovacion.html",
  "/news/",
  "/news/offline.html",
  "/news/tu-republica.html",
  "/news/directory.html",
  "/news/startups.html",
  "/news/country-history.html",
  "/news/tu-republica-dominicana.html",
  "/news/premium.html",
  "/news/manifest.webmanifest",
  "/news/academy.webmanifest",
  "/news/assets/app-navigation.css?v=20261123-mobileapp3",
  "/news/assets/app-navigation.js?v=20261123-nav8",
  "/news/assets/academy-mobile.css?v=20261124-academy-mobile1",
  "/news/assets/app-navigation.css?v=20261124-academy-mobile1",
  "/news/assets/app-navigation.js?v=20261124-academy-mobile2",
  "/news/icons/icon-192.svg",
  "/news/icons/icon-512.svg",
  "/news/assets/style.css?v=20261217-menu-case2",
  "/news/assets/news-core.css?v=1",
  "/news/assets/editorial-premium.css?v=20261114-premium5",
  "/news/assets/editorial-subscription-redesign.css?v=20261217-1",
  "/news/assets/home-subscription-banner.css?v=20261217-1",
  "/news/assets/home-newspaper.css?v=20261217-promo-grid-explicit1",
  "/news/assets/home-subscription-banner.js?v=20261217-1",
  "/news/assets/modern-home.css?v=8",
  "/news/assets/home-print.css?v=1",
  "/news/assets/app-shell.css?v=20261122-pwalayout60",
  "/news/assets/news-core.js?v=1",
  "/news/assets/site.js?v=20261122-anchorfix1",
  "/news/assets/ads.js?v=20261202-urlguard1",
  "/news/assets/pwa.js?v=6",
  "/news/assets/pwa.js?v=20261202-pwa1",
  "/news/assets/app-navigation.css?v=20261202-mobile-nav3",
  "/news/assets/app-navigation.js?v=20261209-weeklyedition1",
  "/news/assets/app-navigation.js?v=20261221-tu-republica-pwa1",
  "/news/assets/app-navigation.js?v=20261221-directory-country-globe1",
  "/news/assets/app-navigation.js?v=20261221-startups-country-globe1",
  "/news/assets/academy-access.js?v=20261202-login-speed1",


];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // A single missing optional asset must not prevent the whole PWA update.
    await Promise.allSettled(PRECACHE.map(async path => {
      try {
        const response = await fetch(path, { cache: "reload" });
        if (response && response.ok) await cache.put(path, response);
      } catch (_) {
        // The resource can be fetched on the next online visit.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith("evoford-news-pwa-") && key !== SHELL && key !== STATIC)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith("/news/")) return;
  if (url.pathname.startsWith("/news/admin/") || url.pathname.includes("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const shell = await caches.open(SHELL);
      const pathKey = url.pathname;
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type !== "opaque") {
          // Keep both the exact URL and the path so query-string routes can
          // reopen the last available page when the device is offline.
          await shell.put(request, response.clone());
          await shell.put(pathKey, response.clone());
        }
        return response;
      } catch (_) {
        const exactPage = await shell.match(request);
        if (exactPage) return exactPage;
        const pathPage = await shell.match(pathKey);
        if (pathPage) return pathPage;
        return (await shell.match("/news/")) || (await shell.match("/news/offline.html")) || Response.error();
      }
    })());
    return;
  }

  if (["style", "script", "image", "font"].includes(request.destination) ||
      url.pathname.endsWith(".webmanifest") || url.pathname.endsWith(".svg")) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC);
      const cached = await cache.match(request);
      const shell = await caches.open(SHELL);
      const precached = await shell.match(request);
      const isVersioned = url.searchParams.has("v") || /\.[a-f0-9]{8,}\./i.test(url.pathname);

      if (isVersioned && (cached || precached)) return cached || precached;

      try {
        const response = await fetch(request);
        if (response && response.ok && response.type !== "opaque") {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (_) {
        return cached || precached || Response.error();
      }
    })());
  }
});

// PHASE-18a — Minimal hand-written Service Worker.
// Goals:
//   1. Pre-cache the offline shell.
//   2. NetworkFirst for navigation requests (HTML).
//   3. StaleWhileRevalidate for static assets (/_next/static/*).
//   4. NEVER cache /api/*, /api/sse/*, /api/admin/*, /api/auth/* — always live.
//   5. Provide an offline fallback when navigation fails.
//
// We avoid Workbox to keep zero new deps; Next.js 14 + Edge runtime would
// otherwise need a build-time plugin. PHASE-18a doc explains trade-offs.

// Bump VERSION on every meaningful change to force the activate handler to
// drop the old caches — otherwise users with a stale SW keep getting cached
// HTML/JS bundles that don't match the new server. PHASE-21: bumped after
// splash fallback + Gmail-only refactor.
const VERSION = "v2-2026-05-17";
const STATIC_CACHE = `pld-static-${VERSION}`;
const HTML_CACHE = `pld-html-${VERSION}`;

const OFFLINE_URL = "/offline";
const PRECACHE = [OFFLINE_URL, "/manifest.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(HTML_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((n) => n !== STATIC_CACHE && n !== HTML_CACHE)
            .map((n) => caches.delete(n)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Never intercept cross-origin or non-http(s).
  if (url.origin !== self.location.origin) return;

  // 1. Hard NEVER-cache list — pass straight through to the network.
  if (
    url.pathname.startsWith("/api/sse") ||
    url.pathname.startsWith("/api/admin") ||
    url.pathname.startsWith("/api/auth") ||
    url.pathname.startsWith("/api/notifications")
  ) {
    return;
  }

  // 2. Static assets — StaleWhileRevalidate.
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/fonts/") ||
    url.pathname.endsWith(".woff2") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".svg")
  ) {
    event.respondWith(staleWhileRevalidate(req));
    return;
  }

  // 3. Other /api/* — NetworkFirst short timeout, no cache fallback.
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkOnly(req));
    return;
  }

  // 4. Navigation HTML — NetworkFirst with offline fallback.
  if (req.mode === "navigate" || req.headers.get("accept")?.includes("text/html")) {
    event.respondWith(navigationStrategy(req));
    return;
  }
});

async function staleWhileRevalidate(req) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(req);
  const network = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => cached);
  return cached || network;
}

async function networkOnly(req) {
  return fetch(req);
}

async function navigationStrategy(req) {
  try {
    const res = await fetch(req);
    // Cache successful HTML responses for offline fallback continuity.
    if (res.ok && res.headers.get("content-type")?.includes("text/html")) {
      const cache = await caches.open(HTML_CACHE);
      cache.put(req, res.clone());
    }
    return res;
  } catch {
    const cache = await caches.open(HTML_CACHE);
    return (await cache.match(req)) || (await cache.match(OFFLINE_URL));
  }
}

// Web Push handler — payload shape mirrors the BE notification envelope.
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "Thông báo mới", body: event.data.text() };
  }
  event.waitUntil(
    self.registration.showNotification(payload.title || "Thông báo", {
      body: payload.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: payload.data_json || null,
      tag: payload.notification_id || undefined,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // PHASE-19-sec5: same-origin-only navigation. Push payload data.url could
  // carry an absolute URL — Chrome restricts to http(s) but still off-app.
  // Force to a safe relative path under our origin.
  const raw =
    (event.notification.data && event.notification.data.url) || "/notifications";
  const safe =
    typeof raw === "string" && raw.startsWith("/") && !raw.startsWith("//")
      ? raw
      : "/notifications";
  const target = new URL(safe, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((c) => c.url === target);
      if (existing) return existing.focus();
      return self.clients.openWindow(target);
    }),
  );
});

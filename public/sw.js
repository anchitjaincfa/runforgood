/* Run for Good service worker. Bump VERSION to invalidate every cache. */
const VERSION = "rfg-v1";
const SHELL_CACHE = `${VERSION}-shell`;
const SPOTS_CACHE = `${VERSION}-spots`;
const SHELL_URLS = ["/offline.html", "/manifest.webmanifest", "/icons/icon-192.svg", "/icons/icon-512.svg"];

let savedPaths = new Set();

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL_URLS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("rfg-") && !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

/* The page tells us which listing paths the user has saved: postMessage({type:"saved-paths", paths:["/spots/slug"]}). */
self.addEventListener("message", (event) => {
  const d = event.data;
  if (d && d.type === "saved-paths" && Array.isArray(d.paths)) {
    savedPaths = new Set(d.paths.filter((p) => typeof p === "string" && p.startsWith("/spots/")));
  }
});

function isStaticShell(url) {
  return url.pathname.startsWith("/icons/") || url.pathname.startsWith("/_next/static/") || url.pathname === "/offline.html" || url.pathname === "/manifest.webmanifest";
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  // Network-only for anything that is not a GET (never cache POST/PUT/DELETE) and for the API.
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (isStaticShell(url)) {
    event.respondWith(caches.open(SHELL_CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }

  // Stale-while-revalidate for snapshots of SAVED listings only.
  if (url.pathname.startsWith("/spots/") && savedPaths.has(url.pathname)) {
    event.respondWith(caches.open(SPOTS_CACHE).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => undefined);
      if (hit) { event.waitUntil(net); return hit; }
      return (await net) || (await caches.match("/offline.html")) || Response.error();
    }));
    return;
  }

  // Navigations: network first, offline page as fallback.
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
  }
});

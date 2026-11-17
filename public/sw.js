// Ghiền Thái HRM — service worker tối giản: tĩnh = cache-first, trang = network-first, rớt mạng → /offline
const V = "gt-v1";
const SHELL = ["/offline", "/brand/logo-mark.svg", "/brand/app-icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const url = new URL(r.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/brand/") || /\.(woff2|png|svg|ico)$/.test(url.pathname)) {
    e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(V).then((c) => c.put(r, copy)); } return res; })));
    return;
  }
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).catch(() => caches.match("/offline").then((p) => p || new Response("Mất kết nối", { status: 503 }))));
  }
});

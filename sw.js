// sw.js — PWA cache for A.O.W.I v8.3
const CACHE_VERSION = 'aowi-v8.3';
const CORE = [
  './',
  './index.html?v=8.3',
  './style.css?v=8.3',
  './app.js?v=8.3',
  './icon-192.png',
  './icon-512.png',
  './manifest.json?v=8.3'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_VERSION).then(c => c.addAll(CORE)));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.map(k => k !== CACHE_VERSION && caches.delete(k))))
  );
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin === location.origin) {
    e.respondWith(
      caches.match(e.request).then(res => res || fetch(e.request).then(r => {
        const copy = r.clone();
        caches.open(CACHE_VERSION).then(c => c.put(e.request, copy));
        return r;
      }))
    );
  }
});

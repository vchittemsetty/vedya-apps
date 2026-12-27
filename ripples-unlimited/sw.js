// Offline cache: serve app files from cache, refresh them in the background.
const CACHE = 'ripples-unlimited-v1';
const FILES = ["./", "index.html", "app.css", "app.js", "life.js", "shaders.js", "sound.js", "text.js", "water.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "fonts/baloo-2-devanagari-500-normal.woff2", "fonts/baloo-2-devanagari-700-normal.woff2", "fonts/baloo-2-latin-500-normal.woff2", "fonts/baloo-2-latin-700-normal.woff2", "fonts/baloo-tamma-2-kannada-500-normal.woff2", "fonts/baloo-tamma-2-kannada-700-normal.woff2", "fonts/baloo-tammudu-2-telugu-500-normal.woff2", "fonts/baloo-tammudu-2-telugu-700-normal.woff2", "fonts/baloo-thambi-2-tamil-500-normal.woff2", "fonts/baloo-thambi-2-tamil-700-normal.woff2"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

// Our games share one address, so remove only this game's older caches.
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('ripples-unlimited-v') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then((hit) => {
      const net = fetch(e.request).then((res) => {
        if (res.ok && new URL(e.request.url).origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});

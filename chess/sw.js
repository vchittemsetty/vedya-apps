// Offline cache: serve app files from cache, refresh them in the background.
const CACHE = 'chess-v1';
const FILES = ["./", "app.css", "app.js", "engine.js", "text.js", "service.js", "online.js", "players.js", "players.css", "store.js", "full.js", "index.html", "manifest.webmanifest", "fonts/baloo-2-latin-500-normal.woff2", "fonts/baloo-2-latin-700-normal.woff2", "fonts/baloo-tammudu-2-telugu-500-normal.woff2", "fonts/baloo-tammudu-2-telugu-700-normal.woff2", "icons/icon-192.png", "icons/icon-512.png", "fonts/baloo-2-devanagari-500-normal.woff2", "fonts/baloo-2-devanagari-700-normal.woff2", "fonts/baloo-tamma-2-kannada-500-normal.woff2", "fonts/baloo-tamma-2-kannada-700-normal.woff2", "fonts/baloo-thambi-2-tamil-500-normal.woff2", "fonts/baloo-thambi-2-tamil-700-normal.woff2", "languages.css", "words.js", "thinker.js", "pieces/wp.svg", "pieces/wn.svg", "pieces/wb.svg", "pieces/wr.svg", "pieces/wq.svg", "pieces/wk.svg", "pieces/bp.svg", "pieces/bn.svg", "pieces/bb.svg", "pieces/br.svg", "pieces/bq.svg", "pieces/bk.svg"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

// Our games share one address, so remove only this game's older caches.
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('chess-v') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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

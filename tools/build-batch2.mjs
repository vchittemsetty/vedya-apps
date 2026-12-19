// Adds the generated files (base.css, manifest, service worker, icons) to the batch 2 apps.
// App code (index.html, app.js, app.css, ...) is written by hand in each folder.
// Usage: node tools/build-batch2.mjs   (needs python3 with Pillow for icons)
import { readdirSync, writeFileSync, copyFileSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const APPS = [
  { slug: 'whos-first', name: "Vedya Who's First", short: "Who's First", color: '#0891b2', bg: '#f8fafc', glyph: '1st',
    description: 'Pick a fair, random playing order for any game, for 1 to 12 players. Works offline, no ads.',
    categories: ['games', 'utilities'] },
  { slug: 'code-breaker', name: 'Vedya Code Breaker', short: 'Code Breaker', color: '#4f46e5', bg: '#f8fafc', glyph: '●●',
    description: 'Crack the secret color code using logic, with black and white peg clues. Three levels. Works offline, no ads.',
    categories: ['games', 'puzzle'] },
  { slug: 'hangman', name: 'Vedya Hangman', short: 'Hangman', color: '#0d9488', bg: '#f8fafc', glyph: 'A_',
    description: 'Classic word guessing with over 850 words in 16 categories. Works offline, no ads.',
    categories: ['games', 'education', 'word'] },
  { slug: 'yes-or-no', name: 'Vedya Yes or No', short: 'Yes or No', color: '#ea580c', bg: '#f8fafc', glyph: '?',
    description: "A simple random decision maker for when you can't decide. Works offline, no ads.",
    categories: ['lifestyle', 'utilities'] },
  { slug: 'all-in-one-math', name: 'Vedya All-in-One Math', short: 'Math', color: '#2563eb', bg: '#f8fafc', glyph: '+×',
    description: 'Unlimited addition, subtraction, multiplication and division practice for every age, with a review of every answer. Works offline, no ads.',
    categories: ['education', 'kids'] },
];

for (const a of APPS) {
  const dir = join(root, a.slug);
  copyFileSync(join(root, 'tools', 'base.css'), join(dir, 'base.css'));
  const shots = existsSync(join(dir, 'screenshots')) ? readdirSync(join(dir, 'screenshots')).filter((f) => f.endsWith('.png')).sort() : [];
  const manifest = {
    name: a.name, short_name: a.short, description: a.description,
    id: './', start_url: './', scope: './', display: 'standalone', orientation: 'any',
    background_color: a.bg, theme_color: a.color, categories: a.categories,
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    screenshots: shots.map((f) => {
      const wide = f.startsWith('wide');
      return { src: `screenshots/${f}`, sizes: wide ? '1366x768' : '540x960', type: 'image/png', form_factor: wide ? 'wide' : 'narrow', label: a.short };
    }),
  };
  writeFileSync(join(dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2) + '\n');
  // Cache every app file except screenshots and the Store-only logo.
  const files = ['./', ...readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile() && f !== 'sw.js')];
  execFileSync('python3', [join(root, 'tools', 'make_icons.py'), join(dir, 'icons'), a.color, a.glyph], { stdio: 'inherit' });
  files.push('icons/icon-192.png', 'icons/icon-512.png');
  writeFileSync(join(dir, 'sw.js'), `// Offline cache: serve app files from cache, refresh them in the background.
const CACHE = '${a.slug}-v1';
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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
`);
  console.log(`built ${a.slug} (${files.length} cached files, ${shots.length} screenshots)`);
}

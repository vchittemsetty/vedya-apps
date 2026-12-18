// Builds the four KIDS math apps from src/ into ../<slug>/ (served by GitHub Pages).
// Usage: node build.mjs   (needs python3 with Pillow for icons)
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, 'src');

const APPS = [
  { op: 'addition', slug: 'kids-addition', title: 'KIDS Addition Game', sign: '+', color: '#2563eb', soft: '#bfdbfe',
    tagline: 'Practice adding numbers, one star at a time.', easy: 'Sums up to 10', medium: 'Sums up to 20', hard: 'Two-digit numbers' },
  { op: 'subtraction', slug: 'kids-subtraction', title: 'KIDS Subtraction Game', sign: '−', color: '#db2777', soft: '#fbcfe8',
    tagline: 'Take away and find what is left.', easy: 'Numbers up to 10', medium: 'Numbers up to 20', hard: 'Two-digit numbers' },
  { op: 'multiplication', slug: 'kids-multiplication', title: 'KIDS Multiplication Game', sign: '×', color: '#16a34a', soft: '#bbf7d0',
    tagline: 'Learn your times tables with picture help.', easy: 'Tables 1 to 5', medium: 'Tables 1 to 10', hard: 'Tables 3 to 12' },
  { op: 'division', slug: 'kids-division', title: 'KIDS Division Game', sign: '÷', color: '#7c3aed', soft: '#ddd6fe',
    tagline: 'Share into equal groups and find how many each.', easy: 'Tables 1 to 5', medium: 'Tables 1 to 10', hard: 'Tables 3 to 12' },
];

const fill = (text, vars) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in vars)) throw new Error(`Missing template value ${k}`);
  return vars[k];
});

for (const a of APPS) {
  const out = join(here, '..', a.slug);
  // Screenshots in <slug>/screenshots/ are made separately and kept between builds.
  for (const f of ['index.html', 'sw.js', 'app.js', 'math.js', 'style.css', 'manifest.webmanifest', 'icons']) rmSync(join(out, f), { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const description = `${a.title}: ${a.tagline} Three levels, picture hints, stars and sounds. Works offline, no ads.`;
  const vars = {
    TITLE: a.title, DESCRIPTION: description, COLOR: a.color, SOFT: a.soft, OP: a.op, SIGN: a.sign,
    TAGLINE: a.tagline, EASY: a.easy, MEDIUM: a.medium, HARD: a.hard, SLUG: a.slug,
  };
  writeFileSync(join(out, 'index.html'), fill(readFileSync(join(src, 'index.html'), 'utf8'), vars));
  writeFileSync(join(out, 'sw.js'), fill(readFileSync(join(src, 'sw.js'), 'utf8'), vars));
  for (const f of ['app.js', 'math.js', 'style.css']) copyFileSync(join(src, f), join(out, f));
  writeFileSync(join(out, 'manifest.webmanifest'), JSON.stringify({
    name: a.title,
    short_name: a.title.replace('KIDS ', '').replace(' Game', ''),
    description,
    id: './', start_url: './', scope: './',
    display: 'standalone',
    orientation: 'any',
    background_color: '#f8fafc',
    theme_color: a.color,
    categories: ['education', 'kids', 'games'],
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    screenshots: [
      { src: 'screenshots/wide-1.png', sizes: '1366x768', type: 'image/png', form_factor: 'wide', label: 'Choose a level' },
      { src: 'screenshots/wide-2.png', sizes: '1366x768', type: 'image/png', form_factor: 'wide', label: 'Picture hints after a wrong answer' },
      { src: 'screenshots/narrow-1.png', sizes: '540x960', type: 'image/png', form_factor: 'narrow', label: 'Play on a phone or tablet' },
    ],
  }, null, 2) + '\n');
  execFileSync('python3', [join(here, '..', 'tools', 'make_icons.py'), join(out, 'icons'), a.color, a.sign], { stdio: 'inherit' });
  console.log(`built ${a.slug}`);
}

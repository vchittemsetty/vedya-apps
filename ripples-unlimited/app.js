// Fingers, buttons, words and the clock.
const $ = (id) => document.getElementById(id), KEY = 'ripples-unlimited';
const saved = (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && typeof s === 'object' ? s : {}; } catch { return {}; } })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* storage blocked: choices last until the app closes */ } };
if (!Object.hasOwn(LANGUAGES, saved.lang)) saved.lang = (navigator.languages || [navigator.language || 'en']).map((l) => l.slice(0, 2).toLowerCase()).find((l) => Object.hasOwn(LANGUAGES, l)) || 'en';
if (!SCENES.includes(saved.scene)) saved.scene = 'pond';
if (!saved.times || typeof saved.times !== 'object') saved.times = {};
for (const [s, t] of [['pond', 'day'], ['lake', 'dusk'], ['river', 'day'], ['sea', 'day']]) if (!TIMES.includes(saved.times[s])) saved.times[s] = t;
if (typeof saved.sound !== 'boolean') saved.sound = true;
if (!Number.isInteger(saved.tip) || saved.tip < 1) saved.tip = 1;

const canvas = $('water'); let water = null, life = null, trouble = '';
const sound = Sound(); sound.on = saved.sound;
const t = (k) => TEXT[saved.lang][k];

/* ---- words and buttons ---- */
function segments(box, names, picked, pick) {
  const had = box.contains(document.activeElement);
  box.replaceChildren(...names.map((n) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t(n); b.setAttribute('aria-pressed', String(n === picked)); b.addEventListener('click', () => pick(n)); return b; }));
  if (had) box.querySelector('[aria-pressed=true]').focus();
}
function words() {
  document.documentElement.lang = saved.lang; document.title = 'VMC ' + t('name'); $('name').textContent = t('name');
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  $('menu').setAttribute('aria-label', t('settings')); $('close').setAttribute('aria-label', t('close')); canvas.setAttribute('aria-label', t('water')); $('sorry').textContent = t('sorry');
  segments($('scenes'), SCENES, saved.scene, (s) => { saved.scene = s; save(); sceneNow(); words(); });
  segments($('times'), TIMES, saved.times[saved.scene], (s) => { saved.times[saved.scene] = s; save(); sceneNow(); words(); });
  segments($('sounds'), ['on', 'off'], saved.sound ? 'on' : 'off', (s) => { saved.sound = s === 'on'; sound.on = saved.sound; if (saved.sound) sound.start(); save(); words(); });
  $('how').replaceChildren(...[1, 2, 3, 4, 5, 6].flatMap((i) => { const [a, b] = t('how' + i), d = document.createElement('dt'), e = document.createElement('dd'); d.textContent = a; e.textContent = b; return [d, e]; }));
  tip();
}
for (const [k, v] of Object.entries(LANGUAGES)) { const o = document.createElement('option'); o.value = k; o.textContent = v; o.lang = k; $('lang').append(o); }
$('lang').value = saved.lang; $('lang').addEventListener('change', () => { saved.lang = $('lang').value; save(); words(); });
$('menu').addEventListener('click', () => $('sheet').showModal());
$('close').addEventListener('click', () => $('sheet').close());
$('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) $('sheet').close(); });
window.vedyaBack = () => { if (!$('sheet').open) return false; $('sheet').close(); return true; };

// One quiet hint at a time. Doing it brings the next. 6 means all are learned.
function tip() { $('tip').textContent = saved.tip < 6 ? t('tip' + saved.tip) : ''; $('tip').classList.toggle('on', saved.tip < 6); }
let tipWait = 0;
function learned(n) { if (saved.tip !== n) return; saved.tip = n + 1; save(); $('tip').classList.remove('on'); clearTimeout(tipWait); tipWait = setTimeout(tip, n === 1 ? 900 : 2600); }

/* ---- water ---- */
function happened(what, d) {
  if (what === 'ripple') { sound.drop(d.x / water.size[0]); learned(1); }
  if (what === 'hold') sound.drop(d.x / water.size[0], .5);
  if (what === 'tide') { sound.tide(d.power); learned(3); }
  if (what === 'whirl') learned(4);
  if (what === 'hurricane') learned(5);
  if (what === 'thunder') sound.thunder();
}
function sceneNow() { if (!water) return; const s = SCENES.indexOf(saved.scene), d = TIMES.indexOf(saved.times[saved.scene]); water.show(s, d); life.enter(s, d === 2); sound.ambience(s); }
function fit() { if (water && innerWidth > 0 && innerHeight > 0 && water.resize(innerWidth, innerHeight, devicePixelRatio || 1)) life.people(); }
function begin() {
  // Draw one moment straight away: if this device can't, say so instead of showing nothing.
  try { water = Water(canvas); if (water) { life = Life(water, happened); fit(); sceneNow(); water.clearWater(); ahead(); paint(); } } catch (e) { trouble = String(e); water = life = null; }
  if (!water) { $('sorry').hidden = false; for (const k of ['menu', 'scenes', 'tip']) $(k).hidden = true; return; }
}
let running = true, last = 0, owed = 0, clock = 0, slow = 0, fast = 0, settle = 0;
function ahead(dt = 1 / 60) { water.step(life.now, life.step(dt)); }
function paint() { water.render(life.now, life.things, life.view()); }
function frame(ms) {
  requestAnimationFrame(frame); if (!running || !water || document.hidden) return;
  const dt = Math.min(.1, (ms - last) / 1000 || 0); last = ms; owed = Math.min(owed + dt, .05);
  let n = 0; while (owed >= 1 / 60 - .001 && n < 3) { ahead(); owed -= 1 / 60; n++; }
  if (!n) return; paint();
  let speed = 0; for (const f of life.fingers.values()) { const p = f.path, a = p[Math.max(0, p.length - 4)], b = p[p.length - 1]; if (life.now - b.t < .12 && b.t > a.t) speed = Math.max(speed, Math.hypot(b.x - a.x, b.y - a.y) / (b.t - a.t)); }
  sound.follow(speed, life.storm, life.now);
  // On a phone that can't keep up, draw fewer pixels rather than fewer frames.
  if (++settle > 90) { slow = slow * .97 + (dt > .0225 ? .03 : 0); if (slow > .55 && water.quality > .5) { water.quality *= .82; slow = 0; settle = 0; fit(); } }
}
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); running = false; });
canvas.addEventListener('webglcontextrestored', () => { begin(); running = true; });
let fitWait = 0; addEventListener('resize', () => { clearTimeout(fitWait); fitWait = setTimeout(() => { slow = settle = 0; fit(); }, 120); });

/* ---- fingers ---- */
const place = (e) => { const s = Math.min(innerWidth, innerHeight); return [e.clientX / s, (innerHeight - e.clientY) / s]; };
let quiet = 0;
function touching(yes) { clearTimeout(quiet); if (yes) document.body.classList.add('touching', 'quiet'); else quiet = setTimeout(() => document.body.classList.remove('touching'), 1100); }
canvas.addEventListener('pointerdown', (e) => { if (!life || (e.pointerType === 'mouse' && e.button)) return; sound.start(); try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ } life.down(e.pointerId, ...place(e)); touching(true); });
canvas.addEventListener('pointermove', (e) => { if (!life || !life.fingers.has(e.pointerId)) return; const all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const k of all.length ? all : [e]) life.move(e.pointerId, ...place(k)); if (life.fingers.get(e.pointerId).moved > .3) learned(2); });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => { if (!life) return; sound.start(); life.up(e.pointerId); if (!life.fingers.size) touching(false); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
for (const n of ['touchstart', 'gesturestart', 'dblclick']) canvas.addEventListener(n, (e) => e.preventDefault(), { passive: false });
addEventListener('touchend', () => sound.start(), { passive: true });
// From a keyboard: space for a ripple, arrows for a tide, S for a storm.
canvas.addEventListener('keydown', (e) => {
  if (!life) return; const [w, h] = water.size, dir = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (dir) { sound.start(); life.tide(...dir, w * (.5 - dir[0] * .4), h * (.5 - dir[1] * .4), .9); } else if (e.key === ' ' || e.key === 'Enter') { sound.start(); const x = Math.random() * w; life.ring(x, Math.random() * h); happened('ripple', { x }); }
  else if (e.key.toLowerCase() === 's') { const v = life.vortices[0]; if (v.s < .02) Object.assign(v, { x: w / 2, y: h * .55, s: .05, dir: 1, spin: 0, told: 0 }); v.held = life.now; v.s = Math.min(1, v.s + .12); sound.start(); } else return;
  e.preventDefault();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (life) life.lift(); document.body.classList.remove('touching'); sound.pause(); } else { last = performance.now(); sound.resume(); } });

begin(); words(); setTimeout(() => document.body.classList.add('quiet'), 6000); requestAnimationFrame(frame);

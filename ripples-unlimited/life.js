// Touches become ripples, wakes, tides and storms here, and fish, lilies, leaves and lamps live here. No drawing and no buttons.
function Life(water, on) {
  const size = water.size, TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  let scene = 0, night = false, now = 0, idle = 0, storm = 0, flash = 0, flashWait = 3, tideLevel = 0, tideGoal = 0, tideHold = 0, wet = 0, bolt = [0, 0];
  let fish = [], floats = [];
  const rings = [], tides = [], fingers = new Map(), pushes = [];
  let segs = [];
  const vortices = [0, 1].map(() => ({ x: 0, y: 0, s: 0, w: 0, dir: 1, spin: 0, held: 0, peak: 0, told: 0 }));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---- what fingers do ---- */
  function ring(x, y, force = 1, r = .017, beats = 3.2) { if (rings.length > 19) rings.shift(); rings.push({ x, y, force, r, beats, t: 0 }); }
  function down(id, x, y) { idle = 0; fingers.set(id, { x, y, lx: x, ly: y, path: [{ x, y, t: now }], turn: 0, dir: null, t0: now, still: now, pulse: 0, v: null, moved: 0 }); ring(x, y); on('ripple', { x, y }); }
  function move(id, x, y) {
    const f = fingers.get(id); if (!f) return; idle = 0; f.x = x; f.y = y;
    const last = f.path[f.path.length - 1], dx = x - last.x, dy = y - last.y, d = Math.hypot(dx, dy);
    if (d < .022) return;
    f.still = now; f.moved += d; f.path.push({ x, y, t: now }); while (f.path.length > 90) f.path.shift();
    const a = Math.atan2(dy, dx);
    if (f.dir !== null) {
      let k = a - f.dir; k -= TAU * Math.round(k / TAU);
      if (Math.abs(k) < 1.9) { if (f.turn * k < 0) f.turn *= .55; f.turn += k; if (Math.abs(f.turn) > TAU * .85) wind(f, Math.abs(k)); }
    }
    f.dir = a;
  }
  // Going round and round winds up a whirlpool. Keep going and it becomes a hurricane.
  function wind(f, k) {
    let sum = 0, x = 0, y = 0, n = 0, dir = null;
    for (let i = f.path.length - 1; i > 0 && sum < TAU; i--) { const p = f.path[i], q = f.path[i - 1], a = Math.atan2(p.y - q.y, p.x - q.x); if (dir !== null) { let e = a - dir; e -= TAU * Math.round(e / TAU); sum += Math.abs(e); } dir = a; x += p.x; y += p.y; n++; }
    x /= n; y /= n;
    if (!f.v) {
      f.v = vortices.find((v) => v.s > .02 && Math.hypot(v.x - x, v.y - y) < .4) || vortices.find((v) => v.s <= .02) || vortices.reduce((a, b) => (a.s < b.s ? a : b));
      if (f.v.s <= .02) Object.assign(f.v, { x, y, s: .05, spin: 0, peak: 0, told: 0 }); f.v.dir = Math.sign(f.turn);
    }
    const v = f.v; v.held = now; v.x += (x - v.x) * .05; v.y += (y - v.y) * .05; if (Math.sign(f.turn) !== v.dir) { v.s *= .8; if (v.s < .2) v.dir = Math.sign(f.turn); } else v.s = Math.min(1, v.s + k / TAU * .15);
  }
  function up(id) {
    const f = fingers.get(id); if (!f) return; fingers.delete(id); f.path.push({ x: f.x, y: f.y, t: now });
    const p = f.path.filter((q) => now - q.t < .28); if (p.length < 3 || f.v) return;
    const a = p[0], b = p[p.length - 1], d = Math.hypot(b.x - a.x, b.y - a.y); let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
    const speed = d / Math.max(b.t - a.t, .05); if (d > .26 && speed > 1.25 && d > len * .9) tide((b.x - a.x) / d, (b.y - a.y) / d, a.x, a.y, clamp(speed / 3, .55, 1.15));
  }
  function tide(dx, dy, x, y, power) {
    if (tides.length > 2) tides.shift(); tides.push({ x, y, dx, dy, power, t: 0 }); on('tide', { power });
    if (scene === 3 && Math.abs(dy) > .5) { tideGoal = dy < 0 ? .20 * power + .06 : -.17; tideHold = 7; }
  }
  function lift() { for (const id of [...fingers.keys()]) up(id); }

  /* ---- things that live here ---- */
  function people() {
    const [w, h] = size, area = w * h; fish = []; floats = [];
    const many = (n) => Math.round(n * clamp(area / 2.1, .7, 1.9));
    if (scene === 0) {
      for (let i = 0; i < many(6); i++) fish.push({ x: rnd(.1, w - .1), y: rnd(.1, h - .1), a: rnd(0, TAU), len: rnd(.21, .33), phase: rnd(0, 9), bend: 0, seed: rnd(0, 60), kind: [0, 2, 1, 0, 2, 0][i % 6], v: .1, goal: rnd(0, TAU), fear: 0 });
      const beds = [[0.02, .97], [.97, .11], [.96, .70]]; let k = 0;
      for (const [bx, by] of beds) for (let i = 0; i < (k === 2 ? 2 : 4); i++, k = k) { const r = rnd(.075, .135); put(bx * w + rnd(-.2, .2), by * h + rnd(-.20, .20), r, 0); }
      put(.13 * w, .855 * h, .098, 1); put(.86 * w, .175 * h, .088, 1, 1);
      if (night) for (let i = 0; i < 4; i++) put(rnd(.2, .8) * w, rnd(.2, .8) * h, .062, 3);
    } else if (scene === 1) {
      for (let i = 0; i < 4; i++) put(rnd(.1, .9) * w, rnd(.06, .55) * h, rnd(.030, .042), 2);
      if (night) for (let i = 0; i < 3; i++) put(rnd(.15, .85) * w, rnd(.1, .5) * h, .052, 3);
    } else if (scene === 2) {
      for (let i = 0; i < many(5); i++) fish.push({ x: rnd(.2, w - .2), y: rnd(0, h), a: Math.PI / 2, len: rnd(.13, .19), phase: rnd(0, 9), bend: 0, seed: rnd(0, 60), kind: 3, v: .1, goal: Math.PI / 2, fear: 0 });
      for (let i = 0; i < many(7); i++) put(rnd(.15, .85) * w, rnd(0, 1) * h, rnd(.030, .046), 2);
      if (night) for (let i = 0; i < 5; i++) put(rnd(.25, .75) * w, rnd(0, 1) * h, .056, 3);
    }
    // Lilies start clear of each other.
    for (let n = 0; n < 60; n++) apart(1);
    for (const f of floats) { f.hx = f.x; f.hy = f.y; }
  }
  function put(x, y, r, kind, tone = 0) { floats.push({ x, y, r, kind, tone, a: rnd(0, TAU), seed: Math.random(), vx: 0, vy: 0, w: 0, hx: x, hy: y }); }
  function apart(k) { for (let i = 0; i < floats.length; i++) for (let j = 0; j < i; j++) { const a = floats[i], b = floats[j], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || .001, m = (a.r + b.r) * .93 - d; if (m > 0) { const s = m / d * .5 * k; a.x += dx * s; a.y += dy * s; b.x -= dx * s; b.y -= dy * s; } } }
  // How fast the water moves at a point, near enough for a leaf.
  function flowAt(x, y) {
    let u = 0, v = 0;
    if (scene === 2) { const c = Math.sin(Math.PI * clamp(x / size[0], 0, 1)); v = -.26 * (.45 + .85 * Math.pow(c, .6)); u = -.26 * .22 * Math.sin(y * 2.1 + 1) * c;
      for (let i = 0; i < 24; i += 4) { const dx = x - water.rocks[i], dy = y - water.rocks[i + 1], r = water.rocks[i + 2] * 1.12 + .03, d = Math.hypot(dx, dy); if (d < r * 1.7) { const k = clamp((r * 1.7 - d) / (r * .7), 0, 1), nx = dx / d, ny = dy / d, into = u * nx + v * ny; if (into < 0) { u -= nx * into * k; v -= ny * into * k; } u += nx * k * k * .10 + (Math.sign(dx) || 1) * Math.abs(ny) * k * .07; } } }
    for (const k of vortices) if (k.s > 0) { const dx = x - k.x, dy = y - k.y, r = Math.hypot(dx, dy) + 1e-4, R = .07 + .13 * k.s; if (r < R * 5.5) { const s = k.w * (r / R) * Math.exp(.5 - .5 * Math.pow(r / R, 1.15)); u += -dy / r * s - dx / r * Math.abs(s) * .16; v += dx / r * s - dy / r * Math.abs(s) * .16; } }
    for (const p of pushes) { const dx = x - p.x, dy = y - p.y, g = Math.exp(-(dx * dx + dy * dy) / .02) * p.k; u += p.u * g; v += p.v * g; }
    return [u, v];
  }
  const turnTo = (a, b) => { let k = b - a; return k - TAU * Math.round(k / TAU); };
  function live(dt) {
    const [w, h] = size;
    for (const f of fish) {
      let want = f.goal; if (Math.random() < dt * .35) f.goal = scene === 2 ? Math.PI / 2 + rnd(-.7, .7) : f.a + rnd(-1.3, 1.3);
      const m = .10; if (scene !== 2) { if (f.x < m || f.x > w - m || f.y < m || f.y > h - m) want = f.goal = Math.atan2(h * .5 - f.y, w * .5 - f.x) + rnd(-.2, .2); }
      else { if (f.x < .16) want = Math.PI / 2 - .7; if (f.x > w - .16) want = Math.PI / 2 + .7;
        for (let i = 0; i < 24; i += 4) { const dx = f.x - water.rocks[i], dy = f.y - water.rocks[i + 1]; if (Math.hypot(dx, dy) < water.rocks[i + 2] + .10) want = Math.atan2(dy, dx); } }
      for (const p of fingers.values()) { const dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy); if (d < .34) { f.fear = Math.max(f.fear, 1 - d / .4); want = f.goal = Math.atan2(dy, dx); } }
      for (const r of rings) if (r.t < .05) { const dx = f.x - r.x, dy = f.y - r.y, d = Math.hypot(dx, dy); if (d < .3 && r.force > .5) { f.fear = Math.max(f.fear, 1 - d / .4); want = f.goal = Math.atan2(dy, dx); } }
      f.fear *= Math.exp(-dt * 1.1); const k = clamp(turnTo(f.a, want), -1, 1) * (1 + 5 * f.fear); f.a += k * dt; f.bend += (clamp(-k * .55, -.8, .8) - f.bend) * Math.min(1, dt * 5);
      f.v += ((.045 + .60 * f.fear) - f.v) * Math.min(1, dt * 4); f.phase += dt * (2.6 + 26 * f.v); let [u, v] = flowAt(f.x, f.y);
      if (scene === 2) { u *= .4; v = v * .4 + .085; }
      f.x += (Math.cos(f.a) * f.v + u * .8) * dt; f.y += (Math.sin(f.a) * f.v + v * .8) * dt;
      f.x = clamp(f.x, -.15, w + .15); if (scene === 2) { if (f.y > h + .3) f.y = -.25; if (f.y < -.3) f.y = h + .25; } else f.y = clamp(f.y, -.15, h + .15);
    }
    for (const f of floats) {
      const [u, v] = flowAt(f.x, f.y), e = .03, z = (flowAt(f.x + e, f.y)[1] - flowAt(f.x - e, f.y)[1] - flowAt(f.x, f.y + e)[0] + flowAt(f.x, f.y - e)[0]) / (4 * e), g = Math.min(1, dt * (f.kind < 2 ? 2 : 4));
      f.vx += (u - f.vx) * g; f.vy += (v - f.vy) * g; f.w += (clamp(z, -5, 5) - f.w) * g;
      if (f.kind < 2) { f.vx += (f.hx - f.x) * dt * .25; f.vy += (f.hy - f.y) * dt * .25; } // lilies are rooted, and drift home
      else if (scene !== 2) { f.vx += Math.sin(now * .21 + f.seed * 40) * dt * .010; f.vy += Math.cos(now * .17 + f.seed * 70) * dt * .010; f.w += Math.sin(now * .3 + f.seed * 9) * dt * .1; }
      f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.w * dt;
      if (scene === 2) { if (f.y < -.12) { f.y = h + rnd(.08, .3); f.x = rnd(.25, .75) * w; f.vy = -.2; } f.x = clamp(f.x, .03, w - .03); }
      else { const m = f.kind < 2 ? -.15 : .05; f.x = clamp(f.x, m, w - m); f.y = clamp(f.y, m, h - m); }
    }
    apart(.25);
  }

  /* ---- one sixtieth of a second ---- */
  const buf = { uSegs: 0, uDrops: 0, uSeg: new Float32Array(48), uSegK: new Float32Array(24), uPush: new Float32Array(48), uDrop: new Float32Array(96), uTide: new Float32Array(12), uTideK: new Float32Array(12), uVortex: new Float32Array(8), uTideLevel: 0 };
  function step(dt) {
    now += dt; idle += dt; segs = [];
    for (const f of fingers.values()) {
      const dx = f.x - f.lx, dy = f.y - f.ly, d = Math.hypot(dx, dy), sp = d / dt; f.turn *= Math.exp(-dt * .55);
      if (d > 1e-4) {
        const k = clamp(sp / 1.6, 0, 1); segs.push([f.lx, f.ly, f.x, f.y, .015 + .012 * k, -(.012 + .040 * k), dx / dt * .55, dy / dt * .55, .045 + .02 * k, .30]);
        pushes.push({ x: f.x, y: f.y, u: dx / dt * .22, v: dy / dt * .22, k: 1 }); if (pushes.length > 24) pushes.shift(); f.lx = f.x; f.ly = f.y;
      }
      // Holding still sends out ring after ring.
      if (now - f.still > .42 && now - f.pulse > .62 && !f.v) { f.pulse = now; ring(f.x, f.y, .8, .020, 1.6); if (now - f.t0 > .5) on('hold', f); }
    }
    for (let i = pushes.length - 1; i >= 0; i--) { pushes[i].k *= Math.exp(-dt * 2.4); if (pushes[i].k < .03) pushes.splice(i, 1); }
    // Even when no one touches it, the water is alive.
    if (idle > 5 && Math.random() < dt * .22) ring(rnd(.1, .9) * size[0], rnd(scene === 3 ? .45 : .1, .9) * size[1], .28, .011, 2);
    storm = 0;
    vortices.forEach((v, i) => {
      if (v.s <= 0) return;
      const held = now - v.held < .5; if (!held) v.s -= dt * (v.s > .5 ? .042 : .055); if (v.s <= .01) { v.s = 0; v.w = 0; buf.uVortex.fill(0, i * 4, i * 4 + 4); return; }
      if (!held) { v.x += Math.sin(now * .31 + i * 3) * dt * .012; v.y += Math.cos(now * .23 + i) * dt * .012 + (scene === 2 ? -.02 * dt : 0); }
      v.w = v.dir * (.25 + 1.0 * v.s) * Math.min(1, v.s * 5); v.spin += dt * (.55 + 1.5 * v.s); v.peak = Math.max(v.peak, v.s); storm = Math.max(storm, smooth(.42, .95, v.s));
      if (v.told < 1 && v.s > .10) { v.told = 1; on('whirl', v); } if (v.told < 2 && v.s > .60) { v.told = 2; on('hurricane', v); }
      buf.uVortex.set([v.x, v.y, v.s, v.w], i * 4);
    });
    // Rain and lightning come with the storm.
    if (storm > .05) {
      if (Math.random() < storm * dt * 26) ring(rnd(0, size[0]), rnd(0, size[1]), rnd(.18, .42), .0085, 1);
      flashWait -= dt * storm; if (flashWait < 0) { flashWait = rnd(3.2, 7); const v = vortices[0].s > vortices[1].s ? vortices[0] : vortices[1], a = rnd(0, TAU); bolt = [v.x + Math.cos(a) * rnd(.12, .42), v.y + Math.sin(a) * rnd(.12, .5)]; if (!calm.matches) flash = 1; on('thunder', {}); }
    } else flashWait = Math.min(flashWait, 2);
    flash *= Math.exp(-dt * 5.5); if (flash < .004) flash = 0;
    if ((tideHold -= dt) < 0) tideGoal = 0; tideLevel += (tideGoal - tideLevel) * (1 - Math.exp(-dt * (tideGoal ? 1.1 : .35)));
    const reach = tideLevel + .040 * Math.sin(now * .62) + .035; wet = Math.max(reach, wet + (reach - wet) * dt * .16);

    let n = 0;
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const T = .15, t = r.t / T; if (t > r.beats * 1.6) { rings.splice(i, 1); continue; } if (n < 24) buf.uDrop.set([r.x, r.y, r.r, -r.force * .085 * Math.sin(t * TAU) * Math.exp(-t * .75) - (r.t <= dt * 1.5 ? .10 * r.force : 0)], n++ * 4); }
    buf.uDrops = n; buf.uSegs = Math.min(segs.length, 12);
    segs.slice(0, 12).forEach((s, i) => { buf.uSeg.set(s.slice(0, 4), i * 4); buf.uSegK.set(s.slice(4, 6), i * 2); buf.uPush.set(s.slice(6, 10), i * 4); });
    buf.uTideK.fill(0);
    for (let i = tides.length - 1; i >= 0; i--) { const t = tides[i]; t.t += dt; if (t.t > 1.5) tides.splice(i, 1); }
    // The push travels with the wave, so the wave grows as it goes. Behind it comes a trough.
    tides.forEach((t, i) => { const go = t.t * .272, fade = Math.sin(Math.PI * Math.min(1, t.t / 1.5)); buf.uTide.set([t.x + t.dx * go, t.y + t.dy * go, t.dx, t.dy], i * 4); buf.uTideK.set([.0115 * t.power * fade, .042, .85, t.power * fade], i * 4); });
    buf.uTideLevel = tideLevel;
    live(dt); return buf;
  }
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lamps = new Float32Array(32), spins = new Float32Array(2);
  function view() {
    lamps.fill(0); if (night) floats.filter((f) => f.kind === 3).slice(0, 8).forEach((f, i) => lamps.set([f.x, f.y, .86 + .14 * Math.sin(now * 9 + f.seed * 40) * Math.sin(now * 5.3 + f.seed * 11), 0], i * 4));
    vortices.forEach((v, i) => { spins[i] = v.spin; });
    return { uVortex: buf.uVortex, uSpin: spins, uBolt: bolt, uLamp: lamps, uTideLevel: tideLevel, uWet: wet, storm, flash };
  }
  function enter(s, isNight) { const moved = s !== scene; scene = s; night = isNight; if (moved) calmDown(); people(); }
  function calmDown() { rings.length = tides.length = pushes.length = 0; for (const v of vortices) { v.s = v.w = 0; } buf.uVortex.fill(0); tideLevel = tideGoal = tideHold = wet = flash = 0; }
  return { down, move, up, lift, step, view, enter, people, calmDown, ring, tide, vortices, get now() { return now; }, get storm() { return storm; }, get things() { return { fish, floats }; }, get fingers() { return fingers; } };
}

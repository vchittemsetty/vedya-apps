// The water: a height field for waves, a current that carries things, foam, and the light on top. Knows nothing about buttons or words.
const SCENES = ['pond', 'lake', 'river', 'sea'], TIMES = ['day', 'dusk', 'night'];

function Water(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const wide = gl.getExtension('EXT_color_buffer_float'), half = gl.getExtension('EXT_color_buffer_half_float');
  if (!wide && !half) return null;
  const F = 'precision highp float;';

  /* ---- small helpers ---- */
  const programs = {}, tileUnits = 16;
  let scene = 0, time = 0;
  function build(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s); gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; let unit = 0;
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(p, i), name = a.name.replace('[0]', '');
      u[name] = { at: gl.getUniformLocation(p, a.name), type: a.type, many: a.size > 1, unit: a.type === gl.SAMPLER_2D ? unit++ : 0 };
    }
    return { p, u };
  }
  // Programs that differ by scene are made the first time that scene is shown.
  const VS = { fish: 1, float: 1, light: 1 }, LIT = { water: 1, cloud: 1, float: 1 }, BY_SCENE = { bed: 1, sky: 1, surface: 1, current: 1, foam: 1, water: 1 };
  function program(name) {
    const key = BY_SCENE[name] ? name + scene : name;
    if (programs[key]) return programs[key];
    const head = GLSL.head + `#define SCENE ${scene}\n`;
    const fs = head + (LIT[name] ? GLSL.light : '') + (VS[name] ? GLSL[name + 'FS'] : GLSL[name]);
    return programs[key] = build(VS[name] ? head + GLSL[name + 'VS'] : GLSL.full, fs);
  }
  function set(u, v) {
    if (v === undefined || !u) return;
    switch (u.type) {
      case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); gl.uniform1i(u.at, u.unit); break;
      case gl.INT: gl.uniform1i(u.at, v); break;
      case gl.FLOAT: if (u.many) gl.uniform1fv(u.at, v); else gl.uniform1f(u.at, v); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(u.at, v); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(u.at, v); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(u.at, v); break;
    }
  }
  let common = {};
  function draw(name, target, values, mode = gl.TRIANGLES, count = 3) {
    const g = program(name); gl.useProgram(g.p);
    for (const k in g.u) set(g.u[k], k in values ? values[k] : common[k]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
    gl.viewport(0, 0, target ? target.w : canvas.width, target ? target.h : canvas.height);
    gl.drawArrays(mode, 0, count);
  }
  function target(w, h, float, wrap, mips) {
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, float ? gl.RGBA16F : gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fb, w, h };
  }
  const drop = (t) => { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); } };
  const mip = (t) => { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); };
  const pair = (w, h) => { const p = { a: target(w, h, true), b: target(w, h, true), swap() { [p.a, p.b] = [p.b, p.a]; } }; return p; };

  gl.bindVertexArray(gl.createVertexArray());
  gl.disable(gl.DITHER);

  /* ---- tiles made once ---- */
  const size = [1, 1];
  common = { uSize: size, uTime: 0 };
  const T = 512, N = 1024;
  const waves = target(T, T, true, true, true); draw('waves', waves, {}); mip(waves);
  const lightMap = target(T, T, true, true);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); draw('light', lightMap, { uWaves: waves, uN: N }, gl.POINTS, N * N); gl.disable(gl.BLEND);
  const tile = target(T, T, false, true, true); draw('tile', tile, { uLight: lightMap }); mip(tile); drop(lightMap);

  /* ---- light by time of day ---- */
  const LIGHT = [
    { uSunCol: [1.25, 1.14, .94], uAmb: [.40, .49, .56], uSun: norm([-.42, .55, .72]), uHigh: [.10, .28, .68], uLow: [.55, .72, .86], uSunAt: [.30, .56], uNight: 0, uDusk: 0 },
    { uSunCol: [1.45, .66, .26], uAmb: [.33, .27, .38], uSun: norm([-.62, .45, .60]), uHigh: [.055, .075, .24], uLow: [1.00, .40, .17], uSunAt: [.34, .50], uNight: 0, uDusk: 1 },
    { uSunCol: [.30, .39, .58], uAmb: [.045, .075, .135], uSun: norm([.35, .55, .75]), uHigh: [.004, .010, .034], uLow: [.030, .060, .125], uSunAt: [.64, .40], uNight: 1, uDusk: 0 },
  ];
  const TINT = [
    { uTint: [1.25, .52, .95], uDeep: [.016, .060, .042] },
    { uTint: [2, 1, .9], uDeep: [.008, .038, .050] },
    { uTint: [1.25, .45, .42], uDeep: [.022, .100, .105] },
    { uTint: [.030, .40, .42], uDeep: [.004, .070, .180] },
  ];
  function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l); }

  /* ---- everything sized to the screen ---- */
  let state, slope, vel, div, prs, foam, bed, sky, under, sharp = 0;
  const rocks = new Float32Array(24);
  let quality = 1;
  function resize(cssW, cssH, dpr) {
    const short = Math.min(cssW, cssH), scale = Math.min(dpr, 1320 / short, 2.25) * quality;
    canvas.width = Math.max(2, Math.round(cssW * scale)); canvas.height = Math.max(2, Math.round(cssH * scale));
    const was = size.slice(); size[0] = cssW / short; size[1] = cssH / short;
    const same = state && Math.abs(was[0] - size[0]) + Math.abs(was[1] - size[1]) < 1e-3;
    if (!same) {
      for (const t of [state, vel, prs, foam]) if (t) { drop(t.a); drop(t.b); }
      drop(slope); drop(div);
      const g = (n) => [Math.round(n * size[0]), Math.round(n * size[1])], m = Math.max(...size) > 2.6 ? .75 : 1;
      state = pair(...g(256 * m)); slope = target(...g(256 * m), true); foam = pair(...g(224 * m)); vel = pair(...g(88)); prs = pair(...g(88)); div = target(...g(88), true);
    }
    drop(bed); drop(sky); drop(under);
    bed = target(canvas.width, canvas.height); sky = target(Math.round(canvas.width * .75), Math.round(canvas.height * .75), false, false, true);
    under = target(Math.round(canvas.width * .8), Math.round(canvas.height * .8));
    paint(); return !same;
  }
  // Pictures that stay still until the scene, the time or the screen changes.
  function paint() {
    if (!bed) return;
    // Boulders sit off the middle so there is always open water to play in.
    const [w, h] = size, r = [[.14, .80, .135, 1.3], [.93, .60, .17, 4.1], [.30, .385, .075, 2.2], [.045, .20, .15, 5.2], [.80, .155, .10, 3.4], [.62, .93, .062, 6.1]];
    r.forEach((k, i) => rocks.set([k[0] * w, k[1] * h, k[2] * Math.min(1.25, .8 + .1 * w * h), k[3]], i * 4));
    draw('bed', bed, { uRocks: rocks }); draw('sky', sky, LIGHT[time]); mip(sky);
  }
  function clearWater() {
    for (const t of [state, vel, prs, foam]) for (const k of [t.a, t.b]) { gl.bindFramebuffer(gl.FRAMEBUFFER, k.fb); gl.clear(gl.COLOR_BUFFER_BIT); }
    if (scene === 2) for (let i = 0; i < 40; i++) current(1 / 30, { segs: 0 });
  }
  function show(s, t) { const moved = s !== scene; scene = s; time = t; if (!bed) return; paint(); if (moved) clearWater(); }

  /* ---- moving ---- */
  const FLOW = [[0, 0], [0, 0], [0, -.26], [0, 0]], HOLD = [.55, .5, .55, .5], CALM = [.9935, .9950, .9900, .9915], EDGE = [.02, .02, .12, .12], FROTH = [.25, .30, .9, 1.25], FADE = [.75, .7, .62, .42];
  const NOTHING = { uSegs: 0, uDrops: 0, uSeg: new Float32Array(48), uSegK: new Float32Array(24), uPush: new Float32Array(48), uDrop: new Float32Array(96), uTide: new Float32Array(12), uTideK: new Float32Array(12), uVortex: new Float32Array(8), uTideLevel: 0 };
  function current(dt, f) {
    draw('current', vel.b, { ...NOTHING, ...f, uVel: vel.a, uBed: bed, uDt: dt, uFlow: FLOW[scene], uHold: HOLD[scene] }); vel.swap();
    draw('diverge', div, { uVel: vel.a });
    for (let i = 0; i < 12; i++) { draw('pressure', prs.b, { uP: prs.a, uDiv: div }); prs.swap(); }
    draw('project', vel.b, { uP: prs.a, uVel: vel.a }); vel.swap();
  }
  // One sixtieth of a second.
  function step(now, f) {
    const dt = 1 / 60; common = { uSize: size, uTime: now };
    const all = { ...NOTHING, ...f }; current(dt, all);
    for (let i = 0; i < 2; i++) { draw('surface', state.b, { ...all, uState: state.a, uVel: vel.a, uBed: bed, uDt: dt / 2, uCalm: CALM[scene], uEdge: EDGE[scene] }); state.swap(); }
    draw('slope', slope, { uState: state.a });
    draw('foam', foam.b, { ...all, uFoam: foam.a, uVel: vel.a, uSlope: slope, uBed: bed, uTile: tile, uDt: dt, uFade: FADE[scene], uFroth: FROTH[scene] }); foam.swap();
  }
  // things: { fish: [{x,y,a,len,phase,bend,seed,kind}], floats: [{x,y,a,r,kind,seed,tone}], lamps }
  const blend = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); };
  function render(now, things, f) {
    common = { uSize: size, uTime: now, ...LIGHT[time], ...TINT[scene], ...(scene === 3 && time === 2 ? { uAmb: [.018, .034, .070], uSunCol: [.16, .21, .32] } : {}), uStorm: f.storm, uFlash: f.flash, uSlope: slope, uTile: tile, uWaves: waves, uShade: [0, 0] };
    draw('plain', under, { uTex: bed }); blend();
    const dark = [.022, -.030];
    for (const k of things.floats) draw('float', under, { uAt: [k.x, k.y, k.a, k.r], uLook: [k.kind, k.seed, k.tone || 0, 0], uSlopeV: slope, uShade: dark }, gl.TRIANGLE_STRIP, 4);
    for (const s of [[.018, -.026], [0, 0]]) for (const k of things.fish) draw('fish', under, { uAt: [k.x, k.y, k.a, k.len], uLook: [k.phase, k.bend, k.seed, k.kind], uShade: s }, gl.TRIANGLE_STRIP, 46);
    gl.disable(gl.BLEND);
    draw('water', null, { ...f, uUnder: under, uBed: bed, uSky: sky, uVel: vel.a, uFoam: foam.a });
    blend();
    for (const k of things.floats) draw('float', null, { uAt: [k.x, k.y, k.a, k.r], uLook: [k.kind, k.seed, k.tone || 0, 0], uSlopeV: slope }, gl.TRIANGLE_STRIP, 4);
    if (f.storm > 0) draw('cloud', null, f);
    gl.disable(gl.BLEND);
  }
  return { gl, size, rocks, resize, show, step, render, clearWater, get quality() { return quality; }, set quality(q) { quality = q; } };
}

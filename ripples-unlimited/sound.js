// All sound is made on the spot: moving water, drops that fall in tune, wind and thunder.
function Sound() {
  let ac = null, out, wind, windF, swish, swishF, bed, on = true, noise, waveT = 0, lastDrop = 0;
  const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
  function start() {
    if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { ac = new AC(); } catch { return; }
    out = ac.createGain(); out.gain.value = 0; const lim = ac.createDynamicsCompressor(); out.connect(lim).connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 5, ac.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * .985 + (Math.random() * 2 - 1) * .12; d[i] = b; }
    const cut = Math.floor(ac.sampleRate * .3); for (let i = 0; i < cut; i++) { const k = i / cut; d[i] = d[i] * k + d[d.length - cut + i] * (1 - k); }
    [swish, swishF] = hiss('bandpass', 700, .8); [wind, windF] = hiss('bandpass', 300, 1.6);
    if (on) out.gain.setTargetAtTime(.8, ac.currentTime, .6); ambience(scene);
    ac.resume().catch(() => {});
  }
  function hiss(type, f, q, rate = 1) { const s = ac.createBufferSource(), g = ac.createGain(), k = ac.createBiquadFilter(); s.buffer = noise; s.loop = true; s.loopEnd = 4.7; s.playbackRate.value = rate; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k).connect(g).connect(out); s.start(0, Math.random() * 4); return [g, k, s]; }
  let scene = 0;
  // Pond: barely there. Lake: a breath of wind. River: babbling. Sea: long slow waves.
  const AIR = [[['bandpass', 420, .7, .10, 1], ['bandpass', 1500, 2, .035, 1.2]], [['lowpass', 260, .4, .16, .7]], [['lowpass', 520, .3, .30, 1], ['bandpass', 1250, 1.1, .20, 1.3], ['bandpass', 2600, 1.6, .10, 1.6]], [['lowpass', 420, .3, .42, .8], ['highpass', 1500, .3, .22, 1.2]]];
  function ambience(s) {
    scene = s; if (!ac) return; const t = ac.currentTime;
    if (bed) for (const [g, , src] of bed) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .5); src.stop(t + 3); }
    bed = AIR[s].map(([type, f, q, v, r]) => { const h = hiss(type, f, q, r); h.level = v; h[0].gain.setTargetAtTime(v, t, 1); return h; });
  }
  function drop(x, soft = 1) {
    if (!ac || ac.state !== 'running' || ac.currentTime - lastDrop < .04) return; const t = lastDrop = ac.currentTime, f = NOTES[Math.min(7, Math.max(0, Math.floor(x * 8)))] * (Math.random() < .3 ? .5 : 1);
    const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(f * .72, t); o.frequency.exponentialRampToValueAtTime(f * 1.28, t + .075); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.26 * soft, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + .24); o.connect(g).connect(out); o.start(t); o.stop(t + .3);
    const b = ac.createOscillator(), h = ac.createGain(); b.frequency.value = f; h.gain.setValueAtTime(0, t + .03); h.gain.linearRampToValueAtTime(.045 * soft, t + .06); h.gain.exponentialRampToValueAtTime(.0004, t + 1.7); b.connect(h).connect(out); b.start(t + .03); b.stop(t + 1.8);
  }
  function boom(f, len, v, wait = 0) {
    if (!ac || ac.state !== 'running') return; const t = ac.currentTime + wait, s = ac.createBufferSource(), k = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; k.type = 'lowpass'; k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(60, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + len * .12); g.gain.setTargetAtTime(v * .45, t + len * .15, len * .12); g.gain.setTargetAtTime(0, t + len * .45, len * .18); s.connect(k).connect(g).connect(out); s.start(t, Math.random() * 3); s.stop(t + len * 1.6);
  }
  // Called every frame with how fast fingers move and how strong the storm is.
  function follow(speed, storm, now) {
    if (!ac) return; const t = ac.currentTime; swish.gain.setTargetAtTime(Math.min(.55, speed * .22), t, .08); swishF.frequency.setTargetAtTime(420 + Math.min(1500, speed * 520), t, .1);
    wind.gain.setTargetAtTime(storm * 1.5, t, .5); windF.frequency.setTargetAtTime(230 + storm * 330 + 130 * Math.sin(now * .9) * storm + 70 * Math.sin(now * 2.3) * storm, t, .25);
    if (scene === 3 && bed) { const k = .5 + .5 * Math.sin(now * .62); bed[1][0].gain.setTargetAtTime(.05 + .34 * k * k * k, t, .3); bed[0][0].gain.setTargetAtTime(.24 + .28 * k, t, .4); }
  }
  return { start, ambience, drop, follow, tide: (p) => boom(950, 3.4, .85 * p), thunder: () => boom(210, 4.2, 1.9, .5 + Math.random() * 1.2),
    set on(v) { on = v; if (ac) out.gain.setTargetAtTime(v ? .8 : 0, ac.currentTime, .15); }, get on() { return on; },
    pause() { if (ac) ac.suspend().catch(() => {}); }, resume() { if (ac && on) ac.resume().catch(() => {}); } };
}

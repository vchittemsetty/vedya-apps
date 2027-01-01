// Paramapada Sopanam screens. Rules live in engine.js, the picture in board.js, words in text.js.
(() => {
  const { GOAL, LADDERS, SNAKES, THROWS, clean, toss, start, step, replay, jump } = Paramapada;
  const KEY = 'paramapada-v1', $ = (id) => document.getElementById(id);
  const COLORS = ['#d8291f', '#1f5fc4', '#1d8a43', '#f2c21a', '#8a3aa8', '#f07d1a'], DARK = [3, 5];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // ---- State ----
  // A game is its settings plus the list of throws. `shown` is how many of them the board has caught up with.
  let lang = deviceLanguage();
  let cfg, throws = [], shown = 0, S, known = false, busy = false, timer = 0, run = 0, note = null, pieces = null;
  // Online: which room this device is in, plus what is true right now.
  let key = '', net = null, link = false, here = [], begun = false, sent = false, ended = 0, awayTimer = 0, canSkip = false;
  // A rated game against anyone also has names, a clock and a result: net.seatKey, and rated = { id, players, done }.
  let rated = null, due = 0, giving = 0, seatKey = '';
  // The switch in service.js. Off, or missing: no logins, and nothing about other players is shown or sent.
  const PLAYERS = !!ONLINE_SERVICE && typeof ONLINE_PLAYERS !== 'undefined' && ONLINE_PLAYERS === true;

  const whole = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d);
  function cleanCfg(c) {
    c = c && typeof c === 'object' ? c : {};
    const mode = c.mode === 'o' ? 'o' : 'l', people = whole(c.people, 1, 6, 1), cpus = Math.max(people < 2 ? 1 : 0, Math.min(6 - people, whole(c.cpus, 0, 5, 1)));
    return { mode, people, cpus, ...clean({ ...c, players: mode === 'o' ? c.players : people + cpus }) };
  }
  cfg = cleanCfg();
  function load() {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged or blocked: start fresh */ }
    if (!d || typeof d !== 'object') return;
    known = true; cfg = cleanCfg(d.cfg); if (Object.keys(LANGUAGES).includes(d.lang)) lang = d.lang;
    if (/^[0-9a-f]{32}$/.test(d.key)) key = d.key;
    const o = d.net;
    if (cfg.mode === 'o') {
      if (ONLINE_SERVICE && o && (key || o.seatKey) && /^[A-Z]{5}$/.test(o.code) && (PLAYERS || !o.seatKey) && Number.isInteger(o.seat) && o.seat >= 0 && o.seat < 6 && Number.isInteger(o.round)) net = { code: o.code, seat: o.seat, round: o.round, ...(/^[0-9a-f]{32}$/.test(o.seatKey) ? { seatKey: o.seatKey } : {}) };
      else cfg = cleanCfg();
    }
    throws = Array.isArray(d.throws) ? d.throws : [];
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ cfg, throws, lang, key, net })); } catch { /* keep playing without saving */ } }

  const words = () => TEXT[lang];
  const fill = (text, marks) => text.replace(/\{(\w)\}/g, (_, k) => marks[k]);
  const random = (n) => { const max = 256 - (256 % n), b = new Uint8Array(1); do crypto.getRandomValues(b); while (b[0] >= max); return b[0] % n; };
  const online = () => cfg.mode === 'o';
  const isCpu = (p) => !online() && p >= cfg.people;
  const mine = () => (online() ? S.turn === net.seat : !isCpu(S.turn));
  const ready = () => !busy && !S.over && !(rated && rated.done) && shown === throws.length && (!online() || (link && begun && !sent && !ended));

  // Shows the whole game so far at once, without playing the throws.
  function catchUp() { run++; busy = false; clearTimeout(timer); const r = replay(cfg, throws); throws = r.moves; shown = throws.length; S = r; note = null; pieces = shown ? throws[shown - 1] : null; tokens(); }

  // ---- Board and tokens ----
  let drawn = '';
  function drawBoard() {
    const box = $('board'), r = box.getBoundingClientRect(), short = innerWidth < 680 && r.height * BoardArt.W < r.width * BoardArt.H, named = Math.min(r.width, r.height * BoardArt.W / BoardArt.H) >= 600, now = lang + short + named; if (drawn === now) return; drawn = now;
    box.classList.toggle('short', short); box.setAttribute('viewBox', `0 0 ${BoardArt.W} ${short ? BoardArt.SHORT : BoardArt.H}`);
    const names = {}; if (named) for (const [k, v] of Object.entries(words().ends)) names[k] = [v[0], v[2]];
    box.innerHTML = BoardArt.draw(named ? names : null, words().topRow) + '<g id="ends-hit">' + [...LADDERS, ...SNAKES].map((j) => { const [x, y] = BoardArt.mid(j.from); return `<rect class="end" data-f="${j.from}" x="${x - 50}" y="${y - 50}" width="100" height="100"/>`; }).join('') + '</g><defs><linearGradient id="lac-body"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".3" stop-color="#fff" stop-opacity=".35"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#200008" stop-opacity=".55"/></linearGradient><radialGradient id="lac-ball" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".4" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#200008" stop-opacity=".6"/></radialGradient></defs><g id="tokens"></g>';
    tokens();
  }
  const spot = (p, n) => {
    if (n === 0) return BoardArt.wait(p);
    const [x, y] = BoardArt.mid(n), same = S.at.map((v, i) => i).filter((i) => S.at[i] === n), i = same.indexOf(p), k = same.length;
    return k < 2 || i < 0 ? [x, y] : [x + (i % 3 - (Math.min(k, 3) - 1) / 2) * 32, y + (k > 3 ? (i < 3 ? -20 : 20) : 0)];
  };
  function tokens() {
    const g = $('tokens'); if (!g || !S) return;
    const list = S.at.map((_, p) => p); while (g.children.length > list.length) g.lastChild.remove();
    for (const p of list) {
      let e = g.children[p];
      if (!e) { g.insertAdjacentHTML('beforeend', `<g class="token"><circle class="halo" cy="2" r="47" fill="none" stroke="#1b1020" stroke-width="7" opacity="0"/>${pawn(p)}<text y="-3" fill="${DARK.includes(p) ? '#1b1020' : '#fff'}">${p + 1}</text></g>`); e = g.children[p]; }
      const [x, y] = spot(p, S.at[p]); e.setAttribute('transform', `translate(${x} ${y})`); e.classList.toggle('now', !S.over && S.turn === p && (!online() || begun));
    }
  }
  const pawn = (p) => `<ellipse cx="5" cy="33" rx="31" ry="11" fill="#1b1020" opacity=".45"/><path d="M-27 27C-27 10-12 8-10-6H10C12 8 27 10 27 27 27 37-27 37-27 27Z" fill="${COLORS[p]}" stroke="#2a0f14" stroke-width="2.500"/><path d="M-27 27C-27 10-12 8-10-6H10C12 8 27 10 27 27 27 37-27 37-27 27Z" fill="url(#lac-body)"/><path d="M-25 20Q0 30 25 20M-15 7Q0 13 15 7" fill="none" stroke="#ffd25e" stroke-width="4"/><circle cy="-15" r="26" fill="${COLORS[p]}" stroke="#2a0f14" stroke-width="2.500"/><circle cy="-15" r="26" fill="url(#lac-ball)"/><circle cy="-15" r="20" fill="none" stroke="#ffe08a" stroke-width="2.500" opacity=".9"/><ellipse cx="-9" cy="-30" rx="10" ry="5" fill="#fff" opacity=".6" transform="rotate(-28 -9 -30)"/>`;
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  async function glide(p, from, to, ms, me) {
    const e = $('tokens').children[p], t0 = performance.now(); if (calm.matches || document.hidden) return true;
    for (;;) {
      const t = Math.min(1, (performance.now() - t0) / ms), k = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      e.setAttribute('transform', `translate(${from[0] + (to[0] - from[0]) * k} ${from[1] + (to[1] - from[1]) * k})`);
      if (t === 1) return true; await frame(); if (me !== run) return false;
    }
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, calm.matches || document.hidden ? Math.min(ms, 60) : ms));

  // ---- Shells and dice ----
  const shell = (up) => `<img src="shell-${up ? 'up' : 'down'}.webp" alt="" width="48" height="64">`;
  const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  const die = (n) => `<svg viewBox="-34 -34 68 72"><defs><linearGradient id="die-g" x2=".6" y2="1"><stop offset="0" stop-color="#fffdf4"/><stop offset="1" stop-color="#ecd3a4"/></linearGradient></defs><rect x="-28" y="-22" width="56" height="56" rx="13" fill="#8a5a2c"/><rect x="-28" y="-28" width="56" height="56" rx="13" fill="url(#die-g)" stroke="#b98a4a" stroke-width="1.500"/>${PIPS[n].map(([x, y]) => `<circle cx="${x * 15}" cy="${y * 15}" r="${n === 1 ? 8 : 5.5}" fill="${n === 1 ? '#c01f2c' : '#3a1420'}"/><path d="M${x * 15 - 3.5} ${y * 15 + 2.5}a4.500 4.500 0 0 0 7 0" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.200"/>`).join('')}</svg>`;
  function drawPieces(n) {
    if (cfg.dice === 'die') { $('pieces').innerHTML = die(n || 6); return; }
    const ups = n === 8 ? 0 : n || 0; $('pieces').innerHTML = [0, 1, 2, 3].map((i) => shell(n === null ? i % 2 : i < ups)).join('');
  }

  // ---- Words on screen ----
  const foe = () => rated.players[1 - net.seat];
  const called = (p) => (rated && p !== net.seat ? foe().name : words().colors[p]);
  function result({ winner, why, change }) {
    const w = words(), n = foe().name, won = winner === net.seat, c = change && change[net.seat];
    if (why === 'early') return w.whyEarly;
    return [why === 'time' ? w.whyTime : why === 'resign' && won ? fill(w.whyGave, { n }) : '', won ? w.win : fill(w.beat, { n }), c ? fill(w.nowRated, { r: c.rating, c: (c.change > 0 ? '+' : c.change < 0 ? '−' : '') + Math.abs(c.change) }) : w.counting].filter(Boolean).join(' ');
  }
  function tick() {
    const on = !!(rated && due && !rated.done); $('clock').hidden = !on; if (!on) return;
    const s = Math.max(0, Math.ceil((due - Date.now()) / 1000)); $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('clock').classList.toggle('low', s <= 20);
  }
  setInterval(tick, 500);
  const tag = (p) => { const w = words(), c = w.colors[p]; if (rated && p !== net.seat) return `${foe().name} (${foe().rating})`; return isCpu(p) ? fill(w.auto, { x: c }) : (online() ? p === net.seat : cfg.people === 1) ? fill(w.you, { x: c }) : c; };
  function tell(last) {
    const w = words(), x = called(last.player), n = last.n, v = last.via;
    if (!n) return fill(w.passed, { x });
    if (last.stayed) return fill(w.stay, { x, n });
    let t = fill(w.threw, { x, n });
    if (v) { const e = w.ends[v.id]; t = fill(v.to > v.from ? w.up : w.down, { x, n, a: e[0], m: e[1], b: e[2], t: v.to }); }
    if (last.to === GOAL) t = fill(S.done[0] === last.player ? w.won : w.place, { x });
    return last.more ? `${t} ${w.again}` : t;
  }
  function draw() {
    const w = words(), me = ready() && mine(); document.body.classList.toggle('rated', !!rated); document.body.classList.toggle('ended', !!(rated && rated.done)); tick();
    $('players').replaceChildren(...S.at.map((n, p) => {
      const li = document.createElement('li'), i = document.createElement('i'), name = document.createElement('span'), b = document.createElement('b');
      i.textContent = p + 1; i.style.background = COLORS[p]; i.style.color = DARK.includes(p) ? '#1b1020' : '#fff'; name.className = 'nm2'; name.textContent = tag(p); b.textContent = S.done.includes(p) ? '★' + (S.done.indexOf(p) + 1) : n;
      li.className = (S.turn === p && !S.over ? 'now' : '') + (online() && link && !here[p] ? ' away' : ''); li.setAttribute('aria-label', `${tag(p)}: ${n}`); li.append(i, name, b); return li;
    }));
    let who;
    if (online() && ended) who = ended === 4001 ? w.elsewhere : w.gone;
    else if (online() && !link) who = w.noLink;
    else if (rated && rated.done && !busy && shown === throws.length) who = result(rated.done);
    else if (online() && !begun) who = w.lobby;
    else if (S.over && !busy) who = fill(w.over, { x: called(S.done[0]) });
    else if (online() && !rated && !here[S.turn] && !busy) who = fill(w.away, { x: w.colors[S.turn] });
    else who = fill(mine() && !busy ? w.yourTurn : w.turn, { x: called(S.turn) });
    $('who').textContent = who; $('who').style.setProperty('--c', COLORS[S.turn]);
    const say = note || (S.last ? tell(S.last) : ''); if ($('say').textContent !== say) $('say').textContent = say;
    $('throw').disabled = !me; $('throw-word').textContent = cfg.dice === 'die' ? w.throwDie : w.throwShells; $('throw').setAttribute('aria-label', cfg.dice === 'die' ? w.throwDie : w.throwShells);
    const r = $('room'); let kind = '';
    if (rated) kind = rated.done ? (busy ? '' : 'find') : link && !ended ? 'give' : ''; else if (S.over && !busy && (!online() || (link && !ended))) kind = 'again'; else if (online() && !ended && !begun) kind = 'code'; else if (online() && !ended && link && canSkip && !here[S.turn] && !busy) kind = 'skip';
    r.hidden = !kind; r.dataset.k = kind; r.textContent = { again: w.playAgain, code: w.showCode, skip: w.skip, find: w.find, give: giving ? w.resignSure : w.resign }[kind] || '';
    $('joined').textContent = fill(w.joined, { n: here.length }); $('begin').hidden = !net || net.seat !== 0 || begun; $('begin').disabled = here.length < 2 || !link; $('wait-begin').hidden = !net || net.seat === 0; $('code-ok').textContent = $('begin').hidden ? w.ok : w.fullClose;
  }
  function drawWords() {
    const w = words();
    document.documentElement.lang = lang; document.querySelectorAll('.lang').forEach((e) => { e.value = lang; e.setAttribute('aria-label', w.lang); });
    document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = w[e.dataset.t]; });
    $('rules').replaceChildren(...[...w.rules, ...(PLAYERS ? [w.ruleAnyone] : [])].map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('ends').replaceChildren(...[...LADDERS, ...SNAKES].map((j) => { const e = w.ends[j.id], li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = `${j.from} → ${j.to}`; s.textContent = `${j.to > j.from ? w.ladder : w.snake}: ${e[0]}, ${e[1]}${e[2] ? ` → ${e[2]}` : ''}`; li.append(b, s); return li; }));
    $('board').setAttribute('aria-label', w.boardName); $('code-in').setAttribute('aria-label', w.code);
    document.querySelectorAll('[data-d]').forEach((e) => e.setAttribute('aria-label', `${w[e.dataset.n]}: ${e.dataset.d > 0 ? w.more : w.fewer}`));
    if (people) people.words(); drawBoard(); drawDialog(); drawFull();
  }

  // ---- Playing ----
  // Plays any throws the board hasn't shown yet, then lets a computer player throw if it's their turn.
  async function pump() {
    if (busy) return;
    if (shown < throws.length) {
      const me = run, n = throws[shown], p = S.turn, from = S.at[p], quick = !mine(); busy = true; note = null; draw();
      if (n) { $('pieces').classList.add('rolling'); await sleep(quick ? 450 : 650); if (me !== run) return; $('pieces').classList.remove('rolling'); }
      pieces = n; drawPieces(n); if (n) $('say').textContent = fill(words().threw, { x: called(p), n });
      const past = { ...S, at: [...S.at], done: [...S.done] }; step(cfg, past, n); const last = past.last; await sleep(250); if (me !== run) return;
      for (let i = from + 1; i <= last.land; i++) if (!(await glide(p, spot(p, i - 1), spot(p, i), quick ? 110 : 160, me))) return;
      if (last.via) { await sleep(180); if (me !== run || !(await glide(p, spot(p, last.land), spot(p, last.to), 850, me))) return; }
      if (me !== run) return;
      S = past; shown++; busy = false; tokens(); draw(); watchAway();
      timer = setTimeout(pump, isCpu(S.turn) || shown < throws.length ? 500 : 0); return;
    }
    draw(); if (ready() && isCpu(S.turn)) { throws.push(toss(cfg.dice, random)); save(); pump(); }
  }
  $('throw').addEventListener('click', () => {
    if (!ready() || !mine()) return;
    if (online()) { sent = true; room.send({ t: 'move', round: net.round, n: throws.length, m: 'throw' }); draw(); return; }
    throws.push(toss(cfg.dice, random)); save(); pump();
  });
  // Tap the start of a ladder or snake to read about it.
  $('board').addEventListener('click', (e) => {
    const r = e.target.closest('.end'); if (!r || busy) return; const j = jump[r.dataset.f], w = words(), x = w.ends[j.id];
    note = fill(j.to > j.from ? w.ladderInfo : w.snakeInfo, { f: j.from, t: j.to, a: x[0], m: x[1], b: x[2] }); draw();
  });
  function begin(c) { cfg = c; throws = []; catchUp(); drawPieces(null); save(); draw(); pump(); }

  // ---- Online ----
  // If the player whose turn it is has been away for a while, the others may go on without them.
  function watchAway() { clearTimeout(awayTimer); canSkip = false; if (online() && begun && !S.over && !here[S.turn]) awayTimer = setTimeout(() => { canSkip = true; draw(); }, 12000); }
  const room = Online(ONLINE_SERVICE, 'paramapada', {
    message(d) {
      if (d.t === 'state') {
        const fresh = !net, same = net && net.round === d.round && begun && d.moves.length >= throws.length && throws.every((v, i) => v === d.moves[i]);
        cfg = cleanCfg({ ...cfg, ...d.settings, mode: 'o', players: d.begun ? d.settings.players : d.here.length });
        net = { code: d.code, seat: d.seat, round: d.round, ...(d.players ? { seatKey: net && net.seatKey || seatKey } : {}) };
        rated = d.players ? { id: d.id, players: d.players, done: d.done } : null; due = d.left ? Date.now() + d.left : 0;
        if (fresh) { seatKey = ''; if (rated) people.met(rated.id, foe().name); }
        link = true; here = d.here; sent = false; ended = 0; begun = d.begun;
        throws = d.moves; if (!same) { catchUp(); drawPieces(pieces); }
        if (fresh) { $('dlg').close(); scrollTo(0, 0); }
        if (begun) $('code-dlg').close(); else if (!$('code-dlg').open) showCode();
      } else if (d.t === 'here') {
        // Whoever began the room may have closed the code box: show it again when somebody joins.
        const joined = d.here.length > here.length; here = d.here;
        if (!begun && joined && net.seat === 0 && !document.querySelector('dialog[open]')) showCode();
        if (!begun) { cfg = cleanCfg({ ...cfg, players: here.length }); catchUp(); } } else if (d.t === 'move' && d.round === net.round && d.n === throws.length) { throws.push(d.m); sent = false; giving = 0; if (rated) due = Date.now() + d.left; }
      save(); draw(); watchAway(); pump();
    },
    lost() { link = false; sent = false; draw(); },
    end(why) {
      seatKey = '';
      if (net) { ended = why || 4004; link = false; $('code-dlg').close(); draw(); return; }
      wait(false); $('note').textContent = words()[{ 4003: 'full', 4004: 'noGame' }[why] || 'noService'];
    },
  });
  function wait(on) { $('go').disabled = on; $('note').textContent = on ? words().connecting : ''; }
  function goOnline() {
    const join = chosen('how') === 'join', code = join ? $('code-in').value : '';
    if (join && code.length !== 5) { $('note').textContent = words().typeCode; $('code-in').focus(); return; }
    if (!key) key = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    leaveRoom(); wait(true); room.start({ code, key, settings: chosenRules() });
  }
  function leaveRoom() {
    room.stop(); clearTimeout(awayTimer); const was = online(); net = null; rated = null; due = 0; giving = 0; link = false; here = []; begun = false; sent = false; ended = 0; canSkip = false;
    if (was) { cfg = cleanCfg({ ...cfg, mode: 'l' }); throws = []; catchUp(); }
    save(); draw();
  }
  function showCode() { $('code').textContent = net.code; $('copy').textContent = words().copy; draw(); $('code-dlg').showModal(); }
  // ---- Anyone online, with a login and a rating ----
  const chosenRules = () => ({ dice: chosen('dice'), again: $('dlg').querySelector('[name=again]').checked });
  const people = PLAYERS && Players(ONLINE_SERVICE, 'paramapada', {
    lang: () => lang, settings: chosenRules, canMake: () => !locked(), needFull: openFull,
    describe: (s) => [words()[s.dice], s.again ? words().extra : ''].filter(Boolean).join(', '),
    match(m) { leaveRoom(); $('dlg').close(); seatKey = m.key; room.start({ code: m.code, key: m.key }); },
  });
  $('room').addEventListener('click', () => {
    const k = $('room').dataset.k;
    if (k === 'find') { openNew(); people.open(); } else if (k === 'give') { if (giving) { giving = 0; room.send({ t: 'resign' }); } else { giving = 1; setTimeout(() => { if (giving) { giving = 0; draw(); } }, 4000); draw(); } }
    else if (k === 'code') showCode(); else if (k === 'skip') room.send({ t: 'move', round: net.round, n: throws.length, m: 'pass' });
    else if (online()) room.send({ t: 'again', round: net.round }); else begin(cleanCfg({ ...cfg, first: (cfg.first + 1) % cfg.players }));
  });
  $('begin').addEventListener('click', () => room.send({ t: 'begin' }));
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(net.code); $('copy').textContent = words().copied; } catch { getSelection().selectAllChildren($('code')); }
  });
  $('code-ok').addEventListener('click', () => $('code-dlg').close());
  $('code-in').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); $('note').textContent = ''; });
  $('code-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!$('go').disabled) $('go').click(); } });

  // ---- New game ----
  // Games on one device are free for up to this many players.
  const FREE = 3;
  let pick = { people: 1, cpus: 1 };
  const chosen = (name) => document.querySelector(`[name=${name}]:checked`).value;
  function drawDialog() {
    const w = words(), far = chosen('mode') === 'o', any = chosen('mode') === 'a', join = far && chosen('how') === 'join';
    $('count-box').hidden = far || any; $('how-box').hidden = !far; $('code-box').hidden = !join; $('dice-box').hidden = join; $('rule-box').hidden = join;
    $('people').textContent = pick.people; $('cpus').textContent = pick.cpus;
    document.querySelectorAll('[data-d]').forEach((b) => { const v = { ...pick }; v[b.dataset.n] += Number(b.dataset.d); b.disabled = v.people < 1 || v.cpus < 0 || v.people > 6 || v.cpus > 5 || (v.people + v.cpus > 6 && b.dataset.n === 'cpus') || (v.people === 1 && v.cpus === 0 && b.dataset.n === 'cpus'); });
    // The parts that come with the full game carry a lock until it is owned.
    document.querySelector('[name=how][value=new]').parentElement.classList.toggle('locked', locked());
    const need = needs(); if (need) $('note').textContent = w[need]; else if ([w.needMany, w.needOnline].includes($('note').textContent)) $('note').textContent = '';
    $('go').textContent = need ? w.fullUnlock : join ? w.join : far ? w.getCode : any ? w.find : w.start;
  }
  const locked = () => !full.open;
  const needs = () => { if (!locked()) return ''; const m = chosen('mode'); return m === 'o' ? (chosen('how') === 'new' ? 'needOnline' : '') : m !== 'a' && pick.people + pick.cpus > FREE ? 'needMany' : ''; };

  // ---- The full game ----
  const full = FullGame(STORE, KEY + '-full', () => { drawFull(); drawDialog(); });
  function drawFull(say) {
    const w = words(), ads = full.ads, own = full.owned, price = full.price;
    $('full-open').textContent = own ? (ads ? w.adsHave : w.fullHave) : ads ? w.adsOff : w.fullName; $('full-open').hidden = !own && full.open && !ads; $('full-open').disabled = own && !full.trial;
    $('ft').textContent = ads ? w.adsOff : w.fullName; $('full-trial').hidden = !full.trial;
    $('full-list').replaceChildren(...(ads ? w.adsList : w.fullList).map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('full-buy').hidden = own || !full.sells; $('full-buy').textContent = price ? fill(ads ? w.adsBuy : w.fullBuyFor, { p: price }) : ads ? w.adsOff : w.fullBuy;
    $('full-link').hidden = own || full.sells || !full.link; if (full.link) $('full-link').href = full.link;
    $('full-restore').hidden = own ? !full.trial : full.trial || !full.asks; $('full-restore').textContent = own ? w.fullForget : w.fullRestore; $('full-no').textContent = own ? w.fullClose : w.fullNo;
    $('full-say').textContent = own ? (ads ? w.adsHave : w.fullHave) : say ? w[say] : '';
  }
  const hold = (on) => { for (const id of ['full-buy', 'full-restore']) $(id).disabled = on; };
  function openFull() { drawFull(); $('full-dlg').showModal(); }
  $('full-open').addEventListener('click', openFull);
  $('full-no').addEventListener('click', () => $('full-dlg').close());
  $('full-buy').addEventListener('click', async () => {
    hold(true); drawFull('fullAsk'); const r = await full.buy(); hold(false);
    drawFull({ failed: 'fullFail', waiting: full.ads ? 'adsWait' : 'fullWait' }[r]);
  });
  $('full-restore').addEventListener('click', async () => {
    if (full.owned) { full.forget(); return; }
    hold(true); drawFull('fullAsk'); const ok = await full.restore(); hold(false); drawFull(ok ? 'fullNone' : 'fullFail');
  });
  document.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => {
    pick[b.dataset.n] += Number(b.dataset.d); pick.cpus = Math.min(pick.cpus, 6 - pick.people); if (pick.people + pick.cpus < 2) pick.cpus = 1; drawDialog();
  }));
  function openNew() {
    pick = { people: cfg.people, cpus: cfg.cpus };
    document.querySelector(`[name=mode][value=${rated ? 'a' : cfg.mode}]`).checked = true; document.querySelector(`[name=dice][value=${cfg.dice}]`).checked = true; document.querySelector('[name=again]').checked = cfg.again;
    wait(false); drawDialog(); $('dlg').showModal(); $('go').focus();
  }
  $('new').addEventListener('click', openNew);
  $('dlg').addEventListener('change', () => { $('note').textContent = ''; drawDialog(); });
  $('no').addEventListener('click', () => $('dlg').close());
  // Closing the box while still connecting calls it off.
  $('dlg').addEventListener('close', () => { if (!net && !seatKey) room.stop(); });
  $('go').addEventListener('click', () => {
    if (needs()) { openFull(); return; }
    if (chosen('mode') === 'a') { people.open(); return; }
    if (chosen('mode') === 'o') { goOnline(); return; }
    leaveRoom(); $('dlg').close(); scrollTo(0, 0); begin(cleanCfg({ mode: 'l', ...pick, dice: chosen('dice'), again: document.querySelector('[name=again]').checked }));
  });
  document.querySelectorAll('.lang').forEach((e) => languageList(e, (l) => { lang = l; note = null; save(); drawWords(); draw(); }));
  addEventListener('resize', drawBoard);

  // The Android app's back button: close a box first, then the app.
  window.vedyaBack = () => { const open = [...document.querySelectorAll('dialog[open]')].pop(); if (open) { open.close(); return true; } return false; };

  load(); $('mode-box').hidden = !ONLINE_SERVICE; $('any').hidden = !PLAYERS; catchUp(); drawPieces(pieces); drawWords(); draw(); drawBoard();
  if (net) room.start({ code: net.code, key: net.seatKey || key, resume: true });
  if (known) pump(); else openNew();
  full.check();
})();

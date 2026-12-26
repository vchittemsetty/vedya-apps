// Puli Meka screens. Rules and the computer player live in engine.js, words in text.js.
(() => {
  const { T, G, DRAW_SAME, DRAW_QUIET, boards } = PuliMeka;
  const KEY = 'puli-meka-v1', $ = (id) => document.getElementById(id);

  // ---- Drawing data ----
  const PLACE = {
    twin: ([x, y]) => { const k = y < 0 ? -y : y > 4 ? y - 4 : 0, o = [0, 75, 140][k]; return k ? [200 + Math.sign(x - 2) * o, y < 0 ? -o : 400 + o] : [x * 100, y * 100]; },
    peak: ([x, y]) => { const Y = [0, 300, 420, 540, 660][y]; return y === 0 ? [0, 0] : [x === 0 ? -325 : x === 5 ? 325 : [-300, -100, 100, 300][x - 1] * Y / 660, Y]; },
    bagh: ([x, y]) => [x * 100, y * 100],
  };
  const SLAB = {
    twin: { box: '-60 -205 520 810', path: 'M-8-195H408Q435-195 424-172L346-58H420Q450-58 450-28V428Q450 458 420 458H346L424 572Q435 595 408 595H-8Q-35 595-24 572L54 458H-20Q-50 458-50 428V-28Q-50-58-20-58H54L-24-172Q-35-195-8-195Z' },
    peak: { box: '-385 -62 770 786', path: 'M-30-52H30Q48-52 60-38L362 236Q376 250 376 270V570Q376 584 370 596L332 700Q326 714 310 714H-310Q-326 714-332 700L-370 596Q-376 584-376 570V270Q-376 250-362 236L-60-38Q-48-52-30-52Z' },
    bagh: { box: '-60 -60 520 530', path: 'M-26-50H426Q450-50 450-26V426Q450 450 426 450H-26Q-50 450-50 426V-26Q-50-50-26-50Z' },
  };
  // The pictures come from tools/puli-*.py. The board picture reaches 30 units past its box, for the shadow.
  const ART = { t: 'tiger.webp', g: 'goat.webp' }, SIZE = 78, CALM = matchMedia('(prefers-reduced-motion: reduce)');

  // ---- State ----
  // The whole game is its settings plus a list of moves, so it can be saved, undone or sent to another player.
  let lang = deviceLanguage();
  // The board people know best where each language is spoken. Only the first game starts on it.
  const HOME_BOARD = { ne: 'bagh', hi: 'bagh', ta: 'peak' };
  let cfg, moves = [], record = {}, counted = false, known = false;
  let E, game, at, sel = -1, timer = 0, lesson = -1, passed = null;
  // Online: which room this device is in, plus what is true right now (link, who is here, a move on its way).
  let key = '', net = null, link = false, here = [], sent = false, ended = 0;
  // A rated game against anyone also has names, a clock and a result: net.seatKey, and rated = { id, players, done }.
  let rated = null, due = 0, giving = 0;
  // The switch in service.js. Off, or missing: no logins, and nothing about other players is shown or sent.
  const PLAYERS = !!ONLINE_SERVICE && typeof ONLINE_PLAYERS !== 'undefined' && ONLINE_PLAYERS === true;

  const pickOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
  function cleanCfg(c) {
    c = c && typeof c === 'object' ? c : {};
    const board = pickOf(c.board, Object.keys(boards), 'twin'), B = boards[board];
    return { mode: pickOf(c.mode, ['g', 't', '2', 'o'], 'g'), level: pickOf(c.level, [1, 2, 3], 2), board, target: pickOf(c.target, B.targets, B.target) };
  }
  cfg = cleanCfg({ board: HOME_BOARD[lang] });
  function load() {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged or blocked: start fresh */ }
    if (!d || typeof d !== 'object') return;
    known = true; cfg = cleanCfg(d.cfg); if (/^[0-9a-f]{32}$/.test(d.key)) key = d.key;
    const o = d.net;
    if (cfg.mode === 'o') {
      if (ONLINE_SERVICE && o && (key || o.seatKey) && /^[A-Z]{5}$/.test(o.code) && (PLAYERS || !o.seatKey) && [0, 1].includes(o.seat) && [0, 1].includes(o.goats) && Number.isInteger(o.round)) net = { code: o.code, seat: o.seat, goats: o.goats, round: o.round, ...(/^[0-9a-f]{32}$/.test(o.seatKey) ? { seatKey: o.seatKey } : {}) };
      else cfg.mode = '2';
    }
    lang = pickOf(d.lang, Object.keys(LANGUAGES), lang); counted = d.counted === true;
    moves = Array.isArray(d.moves) ? d.moves : [];
    if (d.record && typeof d.record === 'object') for (const k of ['g', 't']) for (const l of [1, 2, 3]) {
      const v = d.record[k + l]; if (Array.isArray(v) && v.length === 3 && v.every((x) => Number.isInteger(x) && x >= 0)) record[k + l] = v;
    }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ cfg, moves, lang, record, counted, key, net })); } catch { /* keep playing without saving */ } }

  const words = () => TEXT[lang];
  const fill = (text, marks) => text.replace(/\{(\w)\}/g, (_, k) => marks[k]);

  function replay() { game = E.replay(moves, cfg.target); moves = game.moves; }

  // ---- Lessons: small set positions on the first board ----
  const at5 = (x, y) => 6 + 5 * y + x;
  const place = (tigers, goats, turn, hand) => { const b = Array(37).fill(0); tigers.forEach((i) => { b[i] = T; }); goats.forEach((i) => { b[i] = G; }); return { b, hand, cap: 0, turn, target: 9 }; };
  const LESSONS = [
    { set: () => boards.twin.start(9), ok: () => true },
    { set: () => place([at5(2, 2)], [], T, 0), ok: () => true },
    { set: () => place([at5(2, 2)], [at5(3, 2), at5(1, 3), at5(0, 4)], T, 0), ok: (m) => m[2] >= 0 },
    { set: () => place([at5(2, 2)], [at5(3, 2)], G, 5), ok: (m, s) => !boards.twin.gen(s).some((x) => x[2] >= 0) },
    { set: () => place([0], [1, 2, 3], G, 1), ok: (m, s) => boards.twin.winner(s) === G },
  ];
  function openLesson(i) {
    clearTimeout(timer); lesson = i; passed = null; sel = -1; useBoard('twin');
    const s = LESSONS[i].set(); let t = 0, g = 0;
    game = { s, ids: s.b.map((v) => (v === T ? 't' + t++ : v === G ? 'g' + g++ : 0)), seen: {}, over: 0, moves: [] };
    draw(); scrollTo(0, 0);
  }
  function lessonMove(m) {
    const [f, t, o] = m, ids = game.ids;
    ids[t] = f < 0 ? 'g90' : ids[f]; if (f >= 0) ids[f] = 0; if (o >= 0) ids[o] = 0;
    E.make(game.s, m); passed = LESSONS[lesson].ok(m, game.s); game.last = m; sel = -1; draw();
  }
  function leaveLessons() { lesson = -1; passed = null; sel = -1; useBoard(cfg.board); replay(); next(); }

  // ---- Board ----
  let shown = '';
  function useBoard(name) {
    E = boards[name]; if (shown === name) return; shown = name;
    at = E.P.map(PLACE[name]);
    const small = name === 'twin' ? (i) => (E.P[i][1] < 0 || E.P[i][1] > 4 ? 34 : 44) : () => 42;
    $('board').setAttribute('viewBox', SLAB[name].box);
    const [x, y, w, h] = SLAB[name].box.split(' ').map(Number);
    $('board').innerHTML = `<image href="board-${name}.webp" x="${x - 30}" y="${y - 30}" width="${w + 60}" height="${h + 60}"/><g id="dots"></g>` +
      at.map(([x, y], i) => `<circle class="pt" data-i="${i}" cx="${x}" cy="${y}" r="${small(i)}" role="button" tabindex="0"/>`).join('') + '<g id="marks"></g><g id="pcs"></g>';
  }
  const computer = () => cfg.mode === 'g' || cfg.mode === 't', online = () => cfg.mode === 'o';
  const iAmGoats = () => (online() ? net.goats === net.seat : cfg.mode === 'g');
  const mine = () => lesson >= 0 || cfg.mode === '2' || (game.s.turn === G) === iAmGoats();
  const ready = () => lesson >= 0 || !online() || (link && here.length === 2 && !sent);
  const canPlay = () => !game.over && !(rated && rated.done) && mine() && passed === null && ready();

  function status(legal) {
    const w = words(), s = game.s;
    if (lesson >= 0) return passed === null ? w.lessons[lesson] : passed ? w.good[lesson] : w.retry;
    if (rated && rated.done) return result(rated.done);
    if (game.over) return { [T]: w.tigersWin, [G]: w.goatsWin, [DRAW_SAME]: w.drawSame, [DRAW_QUIET]: w.drawQuiet }[game.over];
    if (online()) {
      if (ended) return ended === 4001 ? w.elsewhere : w.gone;
      if (!link) return w.noLink;
      if (here.length < 2) return w.waiting;
      if (!mine() && rated) return fill(s.turn === G ? w.theirGoats : w.theirTigers, { n: foe().name });
      if (!mine()) return here[1 - net.seat] ? (s.turn === G ? w.friendGoats : w.friendTigers) : w.friendAway;
    }
    if (!mine()) return s.turn === G ? w.goatsThink : w.tigersThink;
    const x = s.turn === G && s.hand ? w.place : sel >= 0 ? w.whereTo : s.turn === G ? w.moveGoat : legal.some((m) => m[2] >= 0) ? w.jump : w.moveTiger;
    return fill(cfg.mode !== '2' ? w.yourTurn : s.turn === G ? w.goatsTurn : w.tigersTurn, { x });
  }
  const foe = () => rated.players[1 - net.seat];
  function result({ winner, why, change }) {
    const w = words(), n = foe().name, won = winner === net.seat, c = change && change[net.seat];
    if (why === 'early') return w.whyEarly;
    return [why === 'time' ? w.whyTime : why === 'resign' && won ? fill(w.whyGave, { n }) : '', winner < 0 ? w.aDraw : won ? w.youWin : fill(w.youLose, { n }), c ? fill(w.nowRated, { r: c.rating, c: (c.change > 0 ? '+' : c.change < 0 ? '−' : '') + Math.abs(c.change) }) : w.counting].filter(Boolean).join(' ');
  }
  function tick() {
    const on = !!(rated && due && !rated.done && lesson < 0); $('clock').hidden = !on; if (!on) return;
    const s = Math.max(0, Math.ceil((due - Date.now()) / 1000)); $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('clock').classList.toggle('low', s <= 20);
  }
  setInterval(tick, 500);
  function draw() {
    const w = words(), s = game.s, legal = canPlay() ? E.gen(s) : [], go = legal.filter((m) => m[0] === sel);
    const from = new Set(legal.map((m) => m[0])), to = new Set(go.map((m) => m[1])), last = lesson >= 0 ? game.last : moves[moves.length - 1];
    const circle = (cls, i, r) => `<circle class="${cls}" cx="${at[i][0]}" cy="${at[i][1]}" r="${r}"/>`;
    $('dots').innerHTML = at.map((_, i) => (sel >= 0 && to.has(i) ? circle('go', i, 15) : '')).join('');
    $('marks').innerHTML = (last ? circle('last', last[1], 43) : '') + (sel >= 0 ? circle('ring', sel, 41) : '') + go.filter((m) => m[2] >= 0).map((m) => circle('kill', m[2], 38)).join('');
    const rows = {};
    document.querySelectorAll('.pt').forEach((e, i) => {
      const y = E.P[i][1], r = shown === 'twin' ? y + 3 : y + 1; rows[r] = (rows[r] || 0) + 1;
      e.classList.toggle('on', from.has(i) || to.has(i));
      e.setAttribute('aria-label', [fill(w.point, { r, c: rows[r] }), [w.empty, w.tiger, w.goat][s.b[i]], i === sel ? w.selected : to.has(i) ? w.canGo : ''].filter(Boolean).join(', '));
    });
    const live = new Set(game.ids.filter(Boolean)), box = $('pcs');
    const out = [...box.querySelectorAll('.pc')].filter((e) => !live.has(e.dataset.k)), had = box.querySelectorAll('.pc').length - out.length;
    // One piece leaving shrinks away, one arriving drops in. A whole new position just appears.
    out.forEach((e) => { if (out.length > 1 || CALM.matches) { e.remove(); return; } e.setAttribute('class', 'gone'); setTimeout(() => e.remove(), 450); });
    game.ids.forEach((k, i) => {
      if (!k) return;
      let e = box.querySelector(`[data-k="${k}"]`);
      if (!e) { e = document.createElementNS('http://www.w3.org/2000/svg', 'g'); e.setAttribute('class', 'pc'); e.dataset.k = k; e.innerHTML = `<ellipse cy="30" rx="27" ry="9"/><image href="${ART[k[0]]}" x="${-SIZE / 2}" y="${-SIZE / 2}" width="${SIZE}" height="${SIZE}"/>`; if (live.size === had + 1 && had) e.classList.add('drop'); box.append(e); }
      const to = `translate(${at[i][0]}px, ${at[i][1]}px)`;
      if (e.style.transform && e.style.transform !== to) { e.classList.remove('drop', 'hop'); e.getBoundingClientRect(); e.classList.add('hop'); box.append(e); }
      e.style.transform = to; e.classList.toggle('up', i === sel); e.classList.toggle('won', game.over === s.b[i]);
    });
    $('say').dataset.side = ([T, G].includes(game.over) ? game.over : s.turn) === G ? 'g' : 't'; $('hand').textContent = s.hand; $('cap').textContent = fill(w.of, { a: s.cap, b: cfg.target });
    const text = status(legal); if ($('say').textContent !== text) $('say').textContent = text;
    const learning = lesson >= 0;
    document.body.classList.toggle('lesson', learning);
    $('count').hidden = learning; $('game-acts').hidden = learning; $('lesson-acts').hidden = !learning; $('lesson-no').hidden = !learning; $('more').hidden = learning;
    if (learning) {
      $('lesson-no').textContent = fill(w.lesson, { a: lesson + 1, b: LESSONS.length });
      $('next').textContent = passed === false ? w.again : lesson === LESSONS.length - 1 ? w.done : w.next;
      $('next').disabled = passed === null;
    }
    $('undo').hidden = online(); $('room').hidden = !online();
    $('sub').textContent = rated ? fill(w.versus, { n: foe().name, r: foe().rating }) : w.sub; tick();
    if (rated) { $('room').textContent = rated.done ? w.find : giving ? w.resignSure : w.resign; $('room').disabled = !rated.done && (!link || ended > 0); }
    else $('room').textContent = game.over ? w.playAgain : w.showCode; if (!rated) $('room').disabled = game.over ? !link || ended > 0 : ended > 0;
    $('undo').disabled = !moves.length || (cfg.mode === 't' && moves.length < 2);
  }
  function drawWords() {
    const w = words();
    document.documentElement.lang = lang; document.querySelectorAll('.lang').forEach((e) => { e.value = lang; e.setAttribute('aria-label', w.lang); });
    document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = w[e.dataset.t]; });
    $('rules').replaceChildren(...[...w.rules, ...(PLAYERS ? [w.ruleAnyone] : [])].map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('board').setAttribute('aria-label', w.boardName);
    $('code-in').setAttribute('aria-label', w.code); if (people) people.words(); drawDialog(); drawRecord(); drawFull();
  }
  function drawRecord() {
    const w = words(), keys = ['g1', 'g2', 'g3', 't1', 't2', 't3'].filter((k) => record[k]);
    $('record-box').hidden = !keys.length;
    const row = (cells, tag) => { const tr = document.createElement('tr'); cells.forEach((c, i) => { const e = document.createElement(i ? tag : 'th'); e.textContent = c; tr.append(e); }); return tr; };
    const head = document.createElement('thead'), body = document.createElement('tbody');
    head.append(row([w.side, w.won, w.lost, w.drawn], 'th'));
    keys.forEach((k) => body.append(row([`${k[0] === 'g' ? w.goats : w.tigers}, ${[w.easy, w.medium, w.hard][k[1] - 1]}`, ...record[k]], 'td')));
    $('record').replaceChildren(head, body);
  }

  // ---- Playing ----
  function play(m) {
    // Online, the room checks the move and sends it back to both players.
    if (online()) { sent = true; sel = -1; room.send({ t: 'move', round: net.round, n: moves.length, m }); draw(); return; }
    moves.push(m); sel = -1; replay(); count(); save(); next(); cheer();
  }
  // Marigold petals when a game is won, unless it was the computer that won it.
  function cheer() {
    if (CALM.matches || (rated && rated.done ? rated.done.why === 'early' || rated.done.winner !== net.seat : ![T, G].includes(game.over)) || (!rated && cfg.mode !== '2' && (game.over === G) !== iAmGoats())) return;
    const box = document.createElement('div'); box.className = 'petals'; box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 36; i++) { const p = document.createElement('i'); p.style.cssText = `left:${Math.random() * 100}%;--s:${9 + Math.random() * 11}px;--x:${Math.random() * 120 - 60}px;--r:${300 + Math.random() * 600}deg;animation-duration:${2.2 + Math.random() * 1.8}s;animation-delay:${Math.random() * 0.9}s;background:${['#ffb300', '#ff7a00', '#ffd23f', '#d81e3a'][i % 4]}`; box.append(p); }
    document.body.append(box); setTimeout(() => box.remove(), 5200);
  }
  function next() {
    clearTimeout(timer); draw();
    if (computer() && !game.over && !mine()) timer = setTimeout(() => play(E.pick(game.s, cfg.level, game.seen)), 480);
  }
  // Each game against the computer counts once, even if the ending is undone and replayed.
  function count() {
    if (!game.over || !computer() || counted) return;
    const k = cfg.mode + cfg.level, me = cfg.mode === 'g' ? G : T, r = record[k] || [0, 0, 0];
    r[game.over === me ? 0 : game.over === 3 - me ? 1 : 2]++; record[k] = r; counted = true; drawRecord();
  }
  function tap(i) {
    if (!canPlay()) return;
    const legal = E.gen(game.s), m = legal.find((x) => x[0] === sel && x[1] === i);
    if (m) { if (lesson >= 0) lessonMove(m); else play(m); return; }
    sel = game.s.b[i] === game.s.turn && i !== sel && legal.some((x) => x[0] === i) ? i : -1; draw();
  }
  $('board').addEventListener('click', (e) => { const p = e.target.closest('.pt'); if (p) tap(Number(p.dataset.i)); });
  $('board').addEventListener('keydown', (e) => {
    const p = e.target.closest('.pt'); if (!p) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(Number(p.dataset.i)); return; }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!dir) return;
    e.preventDefault();
    // Move to the nearest point in that direction.
    const [x, y] = at[p.dataset.i]; let best = null;
    at.forEach(([a, b], i) => { const f = (a - x) * dir[0] + (b - y) * dir[1], side = Math.abs((a - x) * dir[1]) + Math.abs((b - y) * dir[0]); if (f > 5 && (!best || f + side * 2 < best.d)) best = { i, d: f + side * 2 }; });
    if (best) document.querySelector(`.pt[data-i="${best.i}"]`).focus();
  });
  $('undo').addEventListener('click', () => { sel = -1; do { moves.pop(); replay(); } while (moves.length && !mine()); save(); next(); });

  // ---- Online ----
  const refresh = () => { if (lesson < 0) { useBoard(cfg.board); replay(); draw(); } save(); };
  const room = Online(ONLINE_SERVICE, 'puli-meka', {
    message(d) {
      if (d.t === 'state') {
        const fresh = !net, mineToShare = fresh && d.here.length < 2;
        cfg = { ...cfg, mode: 'o', board: d.settings.board, target: d.settings.target };
        net = { code: d.code, seat: d.seat, goats: d.settings.goats, round: d.round, ...(d.players ? { seatKey: net && net.seatKey || seatKey } : {}) };
        const ending = d.done && rated && !rated.done; rated = d.players ? { id: d.id, players: d.players, done: d.done } : null; due = d.left ? Date.now() + d.left : 0;
        if (fresh) { seatKey = ''; if (rated) people.met(rated.id, foe().name); }
        moves = d.moves; link = true; here = d.here; sent = false; ended = 0; sel = -1; counted = false; clearTimeout(timer);
        if (fresh) { $('dlg').close(); scrollTo(0, 0); }
        if (mineToShare) showCode();
        if (ending) { refresh(); cheer(); return; }
      } else if (d.t === 'here') { here = d.here; if (here.length === 2) $('code-dlg').close(); } else if (d.t === 'move' && d.round === net.round && d.n === moves.length) { moves.push(d.m); sent = false; sel = -1; giving = 0; if (rated) due = Date.now() + d.left; refresh(); if (!rated) cheer(); return; }
      refresh();
    },
    lost() { link = false; sent = false; sel = -1; refresh(); },
    end(why) {
      seatKey = '';
      if (net) { ended = why || 4004; link = false; sel = -1; $('code-dlg').close(); refresh(); return; }
      wait(false); $('note').textContent = words()[{ 4003: 'full', 4004: 'noGame' }[why] || 'noService'];
    },
  });
  function wait(on) { $('go').disabled = on; $('note').textContent = on ? words().connecting : ''; }
  function goOnline() {
    const code = chosen('how') === 'join' ? $('code-in').value : '';
    if (chosen('how') === 'join' && code.length !== 5) { $('note').textContent = words().typeCode; $('code-in').focus(); return; }
    if (!key) key = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    leaveRoom(); wait(true);
    room.start({ code, key, settings: { board: chosen('board'), target: Number(chosen('target')), goats: chosen('side') === 'g' ? 0 : 1 } });
  }
  // Leaving keeps the board on screen as a shared-device game until something else is started.
  function leaveRoom() { room.stop(); if (online()) cfg.mode = '2'; net = null; rated = null; due = 0; giving = 0; link = false; here = []; sent = false; ended = 0; save(); draw(); }
  function showCode() { $('code').textContent = net.code; $('copy').textContent = words().copy; $('code-dlg').showModal(); }
  // ---- Anyone online, with a login and a rating ----
  let seatKey = '';
  const people = PLAYERS && Players(ONLINE_SERVICE, 'puli-meka', {
    lang: () => lang, settings: () => ({ board: chosen('board') }), describe: (s) => words()[s.board] || '', canMake: () => !locked(), needFull: openFull,
    match(m) { leaveRoom(); $('dlg').close(); seatKey = m.key; room.start({ code: m.code, key: m.key }); },
  });
  $('room').addEventListener('click', () => {
    if (rated) {
      if (rated.done) { openNew(); people.open(); } else if (giving) { giving = 0; room.send({ t: 'resign' }); } else { giving = 1; setTimeout(() => { if (giving) { giving = 0; draw(); } }, 4000); draw(); }
      return;
    }
    if (game.over) room.send({ t: 'again', round: net.round }); else showCode(); });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(net.code); $('copy').textContent = words().copied; } catch { getSelection().selectAllChildren($('code')); }
  });
  $('code-ok').addEventListener('click', () => $('code-dlg').close());
  $('code-in').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); $('note').textContent = ''; });
  $('code-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!$('go').disabled) $('go').click(); } });

  // ---- New game ----
  const chosen = (name) => document.querySelector(`[name=${name}]:checked`).value;
  function drawTargets(value) {
    const B = boards[chosen('board')], v = B.targets.includes(value) ? value : B.target;
    $('targets').replaceChildren(...B.targets.map((n) => {
      const l = document.createElement('label'), i = document.createElement('input'), s = document.createElement('span');
      i.type = 'radio'; i.name = 'target'; i.value = n; i.checked = n === v; s.textContent = n; l.append(i, s); return l;
    }));
  }
  function drawDialog() {
    const w = words(), mode = chosen('mode'), far = mode === 'o', any = mode === 'a', join = far && chosen('how') === 'join';
    $('level-box').hidden = mode === '2' || far || any; $('how-box').hidden = !far; $('side-box').hidden = !far || join; $('code-box').hidden = !join;
    $('board-box').hidden = join; $('target-box').hidden = join || any || boards[chosen('board')].targets.length < 2; $('learn-first').hidden = far || any;
    // The parts that come with the full game carry a lock until it is owned.
    for (const [name, value] of [['level', '3'], ['how', 'new']]) document.querySelector(`[name=${name}][value="${value}"]`).parentElement.classList.toggle('locked', locked());
    const need = needs(); if (need) $('note').textContent = w[need]; else if ([w.needHard, w.needOnline].includes($('note').textContent)) $('note').textContent = '';
    $('go').textContent = need ? w.fullUnlock : join ? w.join : far ? w.getCode : any ? w.find : w.start;
  }
  const locked = () => !full.open;
  const needs = () => { if (!locked()) return ''; const m = chosen('mode'); return m === 'o' ? (chosen('how') === 'new' ? 'needOnline' : '') : m !== '2' && m !== 'a' && chosen('level') === '3' ? 'needHard' : ''; };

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
  const busy = (on) => { for (const id of ['full-buy', 'full-restore']) $(id).disabled = on; };
  function openFull() { drawFull(); $('full-dlg').showModal(); }
  $('full-open').addEventListener('click', openFull);
  $('full-no').addEventListener('click', () => $('full-dlg').close());
  $('full-buy').addEventListener('click', async () => {
    busy(true); drawFull('fullAsk'); const r = await full.buy(); busy(false);
    drawFull({ failed: 'fullFail', waiting: full.ads ? 'adsWait' : 'fullWait' }[r]);
  });
  $('full-restore').addEventListener('click', async () => {
    if (full.owned) { full.forget(); return; }
    busy(true); drawFull('fullAsk'); const ok = await full.restore(); busy(false); drawFull(ok ? 'fullNone' : 'fullFail');
  });
  function openNew() {
    document.querySelector('.petals')?.remove();
    for (const k of ['mode', 'level', 'board']) document.querySelector(`[name=${k}][value="${k === 'mode' && rated ? 'a' : cfg[k]}"]`).checked = true;
    drawTargets(cfg.target); wait(false); drawDialog(); $('dlg').showModal(); $('go').focus();
  }
  $('new').addEventListener('click', openNew);
  $('dlg').addEventListener('change', (e) => { if (e.target.name === 'board') drawTargets(0); $('note').textContent = ''; drawDialog(); });
  $('no').addEventListener('click', () => $('dlg').close());
  // Closing the box while still connecting calls it off.
  $('dlg').addEventListener('close', () => { if (!net && !seatKey) room.stop(); });
  $('go').addEventListener('click', () => {
    if (needs()) { openFull(); return; }
    if (chosen('mode') === 'a') { people.open(); return; }
    if (chosen('mode') === 'o') { goOnline(); return; }
    leaveRoom();
    cfg = cleanCfg({ mode: chosen('mode'), level: Number(chosen('level')), board: chosen('board'), target: Number(chosen('target')) });
    moves = []; counted = false; sel = -1; $('dlg').close(); useBoard(cfg.board); replay(); save(); next(); scrollTo(0, 0);
  });

  $('learn').addEventListener('click', () => openLesson(0));
  $('learn-first').addEventListener('click', () => { $('dlg').close(); openLesson(0); });
  $('leave').addEventListener('click', leaveLessons);
  $('next').addEventListener('click', () => { if (passed === false) openLesson(lesson); else if (lesson < LESSONS.length - 1) openLesson(lesson + 1); else { leaveLessons(); if (!moves.length) openNew(); } });
  document.querySelectorAll('.lang').forEach((e) => languageList(e, (l) => { lang = l; if (!known && $('dlg').open) { document.querySelector(`[name=board][value=${HOME_BOARD[l] || 'twin'}]`).checked = true; drawTargets(0); } save(); drawWords(); draw(); }));

  // The Android app's back button: close a box or leave the lessons first, then the app.
  window.vedyaBack = () => { const open = [...document.querySelectorAll('dialog[open]')].pop(); if (open) { open.close(); return true; } if (lesson >= 0) { leaveLessons(); return true; } return false; };

  load(); $('far').hidden = !ONLINE_SERVICE; $('any').hidden = !PLAYERS; useBoard(cfg.board); replay(); drawWords(); next();
  if (net) room.start({ code: net.code, key: net.seatKey || key, resume: true });
  if (!known) openNew();
  full.check();
})();

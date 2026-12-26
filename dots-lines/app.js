// Dots & Lines screens. Rules and the computer player live in engine.js, words in text.js.
(() => {
  const { clean, grid, SIZES, game: makeGame } = Dots;
  const KEY = 'dots-lines-v1', $ = (id) => document.getElementById(id), GAP = 100, EDGE = 48;

  // ---- State ----
  // The whole game is its settings plus a list of lines drawn, so it can be saved, undone or sent to another player.
  // cfg.me: 0 if this player goes first (blue), 1 if second (red).
  let lang = deviceLanguage();
  let cfg, moves = [], record = {}, counted = false, known = false, letters = ['A', 'B'];
  let E, game, last = -1, timer = 0, lesson = -1, passed = null, spot = 0;
  // Online: which room this device is in, plus what is true right now (link, who is here, a move on its way).
  let key = '', net = null, link = false, here = [], sent = false, ended = 0;
  // A rated game against anyone also has names, a clock and a result: net.seatKey, and rated = { id, players, done }.
  let rated = null, due = 0, giving = 0;
  // The switch in service.js. Off, or missing: no logins, and nothing about other players is shown or sent.
  const PLAYERS = !!ONLINE_SERVICE && typeof ONLINE_PLAYERS !== 'undefined' && ONLINE_PLAYERS === true;

  // One letter as people see it: in Indian scripts that can be several characters.
  const firstLetter = (t) => { t = String(t).trim(); if (!t) return ''; const one = typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(t)][0].segment : [...t][0]; return one.length > 8 ? [...t][0] : one.toUpperCase(); };
  const pickOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
  function cleanCfg(c) {
    c = c && typeof c === 'object' ? c : {};
    return { mode: pickOf(c.mode, ['c', '2', 'o'], 'c'), me: pickOf(c.me, [0, 1], 0), level: pickOf(c.level, [1, 2, 3], 2), ...clean(c) };
  }
  cfg = cleanCfg();
  const RECORDS = Object.keys(SIZES).flatMap((s) => [1, 2, 3].map((l) => s + l));
  function load() {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged or blocked: start fresh */ }
    if (!d || typeof d !== 'object') return;
    known = true; cfg = cleanCfg(d.cfg); lang = pickOf(d.lang, Object.keys(LANGUAGES), lang); counted = d.counted === true;
    if (Array.isArray(d.letters)) letters = letters.map((l, i) => (typeof d.letters[i] === 'string' && firstLetter(d.letters[i])) || l);
    if (/^[0-9a-f]{32}$/.test(d.key)) key = d.key;
    const o = d.net;
    if (cfg.mode === 'o') {
      if (ONLINE_SERVICE && o && (key || o.seatKey) && /^[A-Z]{5}$/.test(o.code) && (PLAYERS || !o.seatKey) && [0, 1].includes(o.seat) && Number.isInteger(o.round)) net = { code: o.code, seat: o.seat, round: o.round, ...(/^[0-9a-f]{32}$/.test(o.seatKey) ? { seatKey: o.seatKey } : {}) };
      else cfg.mode = '2';
    }
    moves = Array.isArray(d.moves) ? d.moves : [];
    if (d.record && typeof d.record === 'object') for (const k of RECORDS) {
      const v = d.record[k]; if (Array.isArray(v) && v.length === 3 && v.every((x) => Number.isInteger(x) && x >= 0)) record[k] = v;
    }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ cfg, moves, lang, record, counted, key, net, letters })); } catch { /* keep playing without saving */ } }

  const words = () => TEXT[lang];
  const fill = (text, marks) => text.replace(/\{(\w)\}/g, (_, k) => marks[k]);

  function replay() { game = E.replay(moves); moves = game.moves; last = moves.length ? moves[moves.length - 1] : -1; }

  // ---- Lessons: small set boards. The player is blue. ok answers true, false, or null to carry on. ----
  // lines: 'a' across or 'd' down, then its row and its place in the row.
  const LESSONS = [
    { size: [2, 2], lines: '', ok: () => true },
    { size: [2, 2], lines: 'a00 d00 a10 d12', ok: (e, n) => n > 0 },
    { size: [3, 2], lines: 'd00 a00 a01 a02 a10 a11 a12', ok: (e, n, s) => (!n ? false : s.score[0] === 3 ? true : null) },
    { size: [3, 2], lines: 'a00 a01 a02 a10 a11 a12', ok: (e, n, s) => !s.sides.includes(3) },
    { size: [3, 2], lines: 'a00 a01 a02 a10 a11 d03 d13 d12 a20', ok: (e, n, s) => s.sides[3] === 3 || s.sides[4] === 3 },
  ];
  function openLesson(i) {
    clearTimeout(timer); lesson = i; passed = null; last = -1; E = grid(...LESSONS[i].size); layout();
    const s = E.start(); for (const l of LESSONS[i].lines.split(' ').filter(Boolean)) { const e = (l[0] === 'a' ? E.across : E.down)(+l[1], +l[2]); s.on[e] = 3; s.left--; for (const b of E.by[e]) s.sides[b]++; }
    game = { s, moves: [], closed: 0, over: 0 };
    draw(); scrollTo(0, 0);
  }
  function lessonMove(e) { const n = E.make(game.s, e); game.s.turn = 0; game.closed = n; last = e; passed = LESSONS[lesson].ok(e, n, game.s); draw(); }
  function leaveLessons() { lesson = -1; passed = null; setup(cfg); replay(); next(); }

  // ---- Board ----
  const at = ([x, y]) => [x * GAP, y * GAP];
  // The same small wobble every time for each line and dot, as if drawn by hand.
  const wob = (n, much) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5; return (x - Math.floor(x) - 0.5) * 2 * much; };
  function stroke(e) {
    const [a, b] = E.ends[e].map(at), up = a[0] === b[0], p = [a[0] + wob(e, 3), a[1] + wob(e + 400, 3)], q = [b[0] + wob(e + 800, 3), b[1] + wob(e + 1200, 3)], m = wob(e + 1600, 6);
    return `M${p.map((v) => v.toFixed(1)).join(' ')}Q${((p[0] + q[0]) / 2 + (up ? m : 0)).toFixed(1)} ${((p[1] + q[1]) / 2 + (up ? 0 : m)).toFixed(1)} ${q.map((v) => v.toFixed(1)).join(' ')}`;
  }
  function layout() {
    const { W, H } = E, w = W * GAP + EDGE * 2, h = H * GAP + EDGE * 2;
    $('board').setAttribute('viewBox', `${-EDGE} ${-EDGE} ${w} ${h}`); document.querySelector('main').style.setProperty('--ratio', (h / w).toFixed(4));
    for (const [k, v] of Object.entries({ x: 8 - EDGE, y: 8 - EDGE, width: w - 16, height: h - 16 })) $('paper').setAttribute(k, v);
    $('tape').setAttribute('transform', `translate(${W * GAP / 2} ${12 - EDGE})`);
    let dots = ''; for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) dots += `<circle cx="${(x * GAP + wob(x + y * 9 + 50, 2)).toFixed(1)}" cy="${(y * GAP + wob(x + y * 9 + 90, 2)).toFixed(1)}" r="${(9.5 + wob(x + y * 9, 1.5)).toFixed(1)}"/>`;
    $('dots').innerHTML = dots; $('boxes').innerHTML = ''; $('lines').innerHTML = '';
    // Each line answers to the diamond around it. The diamonds cover the board, so a tap always finds the nearest line.
    $('pts').innerHTML = E.ends.map((l, e) => { const [a, b] = l.map(at), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, up = a[0] === b[0]; return `<g class="pt" data-i="${e}" role="button" tabindex="-1"><path class="hit" d="M${a.join(' ')}L${up ? x + 50 : x} ${up ? y : y - 50}L${b.join(' ')}L${up ? x - 50 : x} ${up ? y : y + 50}Z"/><path class="ghost" d="${stroke(e)}"/></g>`; }).join('');
    spot = 0; $('pts').children[0].setAttribute('tabindex', '0');
  }
  function setup(rules) { E = makeGame(rules); layout(); }
  const computer = () => cfg.mode === 'c', online = () => cfg.mode === 'o';
  const mine = () => lesson >= 0 || cfg.mode === '2' || game.s.turn === cfg.me;
  const ready = () => lesson >= 0 || !online() || (link && here.length === 2 && !sent);
  const canPlay = () => !game.over && !(rated && rated.done) && mine() && passed === null && ready();

  // The letter each player writes in their boxes. A friend's own letter is never sent, so theirs is A or B here.
  function letterOf(p) {
    if (lesson >= 0) return letters[0];
    if (cfg.mode === '2') return letters[p];
    if (p === cfg.me) return letters[0];
    return computer() ? firstLetter(words().computer) : rated ? firstLetter(foe().name) : letters[0] === 'B' ? 'A' : 'B';
  }

  function status() {
    const w = words(), s = game.s;
    if (lesson >= 0) return passed === null ? (last >= 0 ? w.more : w.lessons[lesson]) : passed ? w.good[lesson] : w.retry;
    if (rated && rated.done) return result(rated.done);
    if (game.over === Dots.DRAW) return w.aDraw;
    if (game.over) return cfg.mode === '2' ? w['win' + (game.over - 1)] : game.over - 1 === cfg.me ? w.youWin : w.youLose;
    if (online()) {
      if (ended) return ended === 4001 ? w.elsewhere : w.gone;
      if (!link) return w.noLink;
      if (here.length < 2) return w.waiting;
      if (!mine() && rated) return fill(w.theirTurn, { n: foe().name });
      if (!mine()) return here[1 - net.seat] ? w.friendTurn : w.friendAway;
    }
    if (!mine()) return w.thinking;
    return fill(cfg.mode !== '2' ? w.yourTurn : w['turn' + s.turn], { x: game.closed ? w.more : w.place });
  }
  const foe = () => rated.players[1 - net.seat];
  function result({ winner, why, change }) {
    const w = words(), n = foe().name, won = winner === net.seat, c = change && change[net.seat];
    if (why === 'early') return w.whyEarly;
    return [why === 'time' ? w.whyTime : why === 'resign' && won ? fill(w.whyGave, { n }) : '', winner < 0 ? w.aDraw : won ? w.youWin : fill(w.beat, { n }), c ? fill(w.nowRated, { r: c.rating, c: (c.change > 0 ? '+' : c.change < 0 ? '−' : '') + Math.abs(c.change) }) : w.counting].filter(Boolean).join(' ');
  }
  function tick() {
    const on = !!(rated && due && !rated.done && lesson < 0); $('clock').hidden = !on; if (!on) return;
    const s = Math.max(0, Math.ceil((due - Date.now()) / 1000)); $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('clock').classList.toggle('low', s <= 20);
  }
  setInterval(tick, 500);
  function mark(p) { const m = document.createElement('i'); m.className = 'mark p' + (p + 1); m.textContent = letterOf(p); m.setAttribute('aria-hidden', 'true'); return m; }
  function draw() {
    const w = words(), s = game.s, learning = lesson >= 0, can = canPlay(), svg = (tag) => document.createElementNS('http://www.w3.org/2000/svg', tag);
    // Lines and boxes already on the paper stay as they are, so only a new one is seen being drawn.
    const keep = (box, list, make) => {
      const live = new Map(list), had = new Map([...box.children].map((e) => [Number(e.dataset.k), e]));
      for (const [k, e] of had) if (live.get(k) !== Number(e.dataset.p)) { e.remove(); had.delete(k); }
      const many = live.size - had.size > 2;
      for (const [k, p] of live) if (!had.has(k)) { const e = make(k, p); e.dataset.k = k; e.dataset.p = p; e.classList.add('p' + p); if (!many) e.classList.add('new'); box.append(e); }
    };
    const owned = (list) => [...list].map((p, i) => [i, p]).filter((x) => x[1]);
    keep($('lines'), owned(s.on), (e) => { const l = svg('path'); l.setAttribute('d', stroke(e)); l.setAttribute('pathLength', '1'); return l; });
    for (const l of $('lines').children) l.classList.toggle('last', Number(l.dataset.k) === last);
    keep($('boxes'), owned(s.own), (b) => {
      const g = svg('g'), r = svg('rect'), t = svg('text'), x = (b % E.W) * GAP, y = Math.floor(b / E.W) * GAP;
      for (const [k, v] of Object.entries({ x: x + 5, y: y + 5, width: 90, height: 90 })) r.setAttribute(k, v);
      t.setAttribute('x', x + 50); t.setAttribute('y', y + 53); g.append(r, t); return g;
    });
    for (const g of $('boxes').children) { const t = g.lastChild, l = letterOf(Number(g.dataset.p) - 1); if (t.textContent !== l) t.textContent = l; }
    $('pts').setAttribute('class', 'p' + (s.turn + 1));
    [...$('pts').children].forEach((e, i) => {
      const [[x, y], [x2]] = E.ends[i];
      e.classList.toggle('on', can && !s.on[i]);
      e.setAttribute('aria-label', [fill(x === x2 ? w.down : w.across, { r: y + 1, c: x + 1 }), s.on[i] ? [w.blue, w.red, w.drawnLine][s.on[i] - 1] : w.empty].join(', '));
      e.setAttribute('aria-disabled', String(!can || !!s.on[i]));
    });

    // The player on this device sits at the bottom.
    const low = learning || cfg.mode === '2' ? 0 : cfg.me;
    [low, 1 - low].forEach((p, place) => {
      const t = $('tray' + place), name = p ? w.red : w.blue, b = document.createElement('b'), n = document.createElement('span');
      t.className = `tray p${p + 1}`; t.classList.toggle('on', !game.over && !(rated && rated.done) && s.turn === p); t.hidden = learning && p === 1;
      b.textContent = learning || cfg.mode === '2' || p !== cfg.me ? (rated && !learning ? `${foe().name} (${foe().rating})` : computer() && !learning ? w.computer : name) : fill(w.you, { x: name });
      n.className = 'n'; n.textContent = s.score[p]; n.setAttribute('aria-label', fill(w.boxes, { x: s.score[p] }));
      t.replaceChildren(mark(p), b, n);
    });

    $('name').textContent = w.name;
    const side = !learning && (game.over === 1 || game.over === 2) ? game.over - 1 : rated && rated.done && !learning ? Math.max(0, rated.done.winner === net.seat ? cfg.me : 1 - cfg.me) : s.turn;
    $('say').className = 'p' + (side + 1);
    const text = status(); if ($('say').textContent !== text) $('say').textContent = text;
    document.body.classList.toggle('lesson', learning);
    $('game-acts').hidden = learning; $('lesson-acts').hidden = !learning; $('lesson-no').hidden = !learning; $('more').hidden = learning;
    if (learning) {
      $('lesson-no').textContent = fill(w.lesson, { a: lesson + 1, b: LESSONS.length });
      $('next').textContent = passed === false ? w.again : lesson === LESSONS.length - 1 ? w.done : w.next;
      $('next').disabled = passed === null;
    }
    $('undo').hidden = online(); $('room').hidden = !online();
    tick();
    if (rated) { $('room').textContent = rated.done ? w.find : giving ? w.resignSure : w.resign; $('room').disabled = !rated.done && (!link || ended > 0); }
    else $('room').textContent = game.over ? w.playAgain : w.showCode; if (!rated) $('room').disabled = ended > 0 || (game.over > 0 && !link);
    $('undo').disabled = moves.length <= (computer() ? cfg.me : 0);
  }
  function drawWords() {
    const w = words();
    document.documentElement.lang = lang; document.querySelectorAll('.lang').forEach((e) => { e.value = lang; e.setAttribute('aria-label', w.lang); });
    document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = w[e.dataset.t]; });
    $('rules').replaceChildren(...[...w.rules, ...(PLAYERS ? [w.ruleAnyone] : [])].map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('board').setAttribute('aria-label', w.boardName); $('code-in').setAttribute('aria-label', w.code); $('letter0').setAttribute('aria-label', w.letterMine); $('letter1').setAttribute('aria-label', w.letterTheirs);
    if (people) people.words(); drawDialog(); drawRecord(); drawFull();
  }
  function drawRecord() {
    const w = words(), keys = RECORDS.filter((k) => record[k]);
    $('record-box').hidden = !keys.length;
    const row = (cells, tag) => { const tr = document.createElement('tr'); cells.forEach((c, i) => { const e = document.createElement(i ? tag : 'th'); e.textContent = c; tr.append(e); }); return tr; };
    const head = document.createElement('thead'), body = document.createElement('tbody');
    head.append(row([w.side, w.won, w.lost, w.drawn], 'th'));
    keys.forEach((k) => body.append(row([`${w['size_' + k.slice(0, -1)]}, ${[w.easy, w.medium, w.hard][k.slice(-1) - 1]}`, ...record[k]], 'td')));
    $('record').replaceChildren(head, body);
  }

  // ---- Playing ----
  function play(e) {
    // Online, the room checks the move and sends it back to both players.
    if (online()) { sent = true; room.send({ t: 'move', round: net.round, n: moves.length, m: e }); draw(); return; }
    moves.push(e); replay(); count(); save(); next();
  }
  function next() {
    clearTimeout(timer); draw();
    // Quicker while it is closing box after box.
    if (computer() && !game.over && !mine()) timer = setTimeout(() => play(E.pick(game.s, cfg.level)), game.closed ? 300 : 520);
  }
  // Each game against the computer counts once, even if the ending is undone and replayed.
  function count() {
    if (!game.over || !computer() || counted) return;
    const k = cfg.size + cfg.level, r = record[k] || [0, 0, 0];
    r[game.over > 2 ? 2 : game.over - 1 === cfg.me ? 0 : 1]++; record[k] = r; counted = true; drawRecord();
  }
  function tap(e) { if (canPlay() && !game.s.on[e]) (lesson >= 0 ? lessonMove : play)(e); }
  function reach(i) { $('pts').children[spot].setAttribute('tabindex', '-1'); spot = i; $('pts').children[i].setAttribute('tabindex', '0'); }
  $('board').addEventListener('click', (e) => { const p = e.target.closest('.pt'); if (p) { reach(Number(p.dataset.i)); tap(spot); } });
  $('board').addEventListener('keydown', (e) => {
    const p = e.target.closest('.pt'); if (!p) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(Number(p.dataset.i)); return; }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!dir) return;
    e.preventDefault();
    // Move to the nearest line in that direction.
    const mid = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [x, y] = mid(E.ends[p.dataset.i]); let best = null;
    E.ends.forEach((l, i) => { const [a, b] = mid(l), f = (a - x) * dir[0] + (b - y) * dir[1], side = Math.abs((a - x) * dir[1]) + Math.abs((b - y) * dir[0]); if (f > 0 && (!best || f + side * 2.5 < best.d)) best = { i, d: f + side * 2.5 }; });
    if (best) { reach(best.i); $('pts').children[best.i].focus(); }
  });
  $('undo').addEventListener('click', () => {
    if (computer() && moves.length <= cfg.me) return;
    do { moves.pop(); replay(); } while (moves.length && !mine());
    save(); next();
  });

  // ---- Online ----
  const refresh = () => { if (lesson < 0) { const [w, h] = SIZES[cfg.size]; if (E.W !== w || E.H !== h) setup(cfg); replay(); draw(); } save(); };
  const room = Online(ONLINE_SERVICE, 'dots-lines', {
    message(d) {
      if (d.t === 'state') {
        const fresh = !net, mineToShare = fresh && d.here.length < 2;
        cfg = cleanCfg({ ...d.settings, mode: 'o', level: cfg.level, me: d.settings.first === d.seat ? 0 : 1 });
        net = { code: d.code, seat: d.seat, round: d.round, ...(d.players ? { seatKey: net && net.seatKey || seatKey } : {}) };
        rated = d.players ? { id: d.id, players: d.players, done: d.done } : null; due = d.left ? Date.now() + d.left : 0;
        if (fresh) { seatKey = ''; if (rated) people.met(rated.id, foe().name); }
        moves = d.moves; link = true; here = d.here; sent = false; ended = 0; counted = false; clearTimeout(timer);
        if (fresh) { $('dlg').close(); scrollTo(0, 0); }
        if (mineToShare) showCode();
      } else if (d.t === 'here') { here = d.here; if (here.length === 2) $('code-dlg').close(); } else if (d.t === 'move' && d.round === net.round && d.n === moves.length) { moves.push(d.m); sent = false; giving = 0; if (rated) due = Date.now() + d.left; }
      refresh();
    },
    lost() { link = false; sent = false; refresh(); },
    end(why) {
      seatKey = '';
      if (net) { ended = why || 4004; link = false; $('code-dlg').close(); refresh(); return; }
      wait(false); $('note').textContent = words()[{ 4003: 'full', 4004: 'noGame' }[why] || 'noService'];
    },
  });
  function wait(on) { $('go').disabled = on; $('note').textContent = on ? words().connecting : ''; }
  function goOnline() {
    const code = chosen('how') === 'join' ? $('code-in').value : '';
    if (chosen('how') === 'join' && code.length !== 5) { $('note').textContent = words().typeCode; $('code-in').focus(); return; }
    if (!key) key = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    leaveRoom(); wait(true);
    room.start({ code, key, settings: { ...chosenRules(), first: Number(chosen('me')) } });
  }
  // Leaving keeps the board on screen as a shared-device game until something else is started.
  function leaveRoom() { room.stop(); if (online()) cfg.mode = '2'; net = null; rated = null; due = 0; giving = 0; link = false; here = []; sent = false; ended = 0; save(); draw(); }
  function showCode() { $('code').textContent = net.code; $('copy').textContent = words().copy; $('code-dlg').showModal(); }
  // ---- Anyone online, with a login and a rating ----
  let seatKey = '';
  const people = PLAYERS && Players(ONLINE_SERVICE, 'dots-lines', {
    lang: () => lang, settings: () => chosenRules(), canMake: () => !locked(), needFull: openFull,
    describe: (s) => words()['size_' + clean(s).size],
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
  const chosenRules = () => clean({ size: chosen('size') });
  function drawDialog() {
    const w = words(), mode = chosen('mode'), far = mode === 'o', any = mode === 'a', join = far && chosen('how') === 'join';
    $('level-box').hidden = mode !== 'c'; $('how-box').hidden = !far; $('first-box').hidden = mode === '2' || join || any; $('code-box').hidden = !join;
    $('size-box').hidden = join; $('letter-two').hidden = mode !== '2'; $('learn-first').hidden = far || any;
    // The parts that come with the full game carry a lock until it is owned.
    for (const [name, value] of [['level', '3'], ['how', 'new']]) document.querySelector(`[name=${name}][value="${value}"]`).parentElement.classList.toggle('locked', locked());
    const need = needs(); if (need) $('note').textContent = w[need]; else if ([w.needHard, w.needOnline].includes($('note').textContent)) $('note').textContent = '';
    $('go').textContent = need ? w.fullUnlock : join ? w.join : far ? w.getCode : any ? w.find : w.start;
  }
  const locked = () => !full.open;
  const needs = () => { if (!locked()) return ''; const m = chosen('mode'); return m === 'o' ? (chosen('how') === 'new' ? 'needOnline' : '') : m === 'c' && chosen('level') === '3' ? 'needHard' : ''; };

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
    for (const k of ['mode', 'level', 'me', 'size']) document.querySelector(`[name=${k}][value="${k === 'mode' && rated ? 'a' : cfg[k]}"]`).checked = true;
    $('letter0').value = letters[0]; $('letter1').value = letters[1];
    wait(false); drawDialog(); $('dlg').showModal(); $('go').focus({ preventScroll: true }); $('dlg').scrollTop = 0;
  }
  $('new').addEventListener('click', openNew);
  $('dlg').addEventListener('change', () => { $('note').textContent = ''; drawDialog(); });
  // The letters are kept as typed, even for a game already being played.
  [0, 1].forEach((i) => {
    const box = $('letter' + i);
    box.addEventListener('focus', () => box.select());
    // Wait for the keyboard to finish a letter: Indian scripts and many phones build it in steps.
    box.addEventListener('blur', () => { letters[i] = firstLetter(box.value) || letters[i]; box.value = letters[i]; save(); draw(); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); box.blur(); $('go').focus(); } });
  });
  $('no').addEventListener('click', () => $('dlg').close());
  // Closing the box while still connecting calls it off.
  $('dlg').addEventListener('close', () => { if (!net && !seatKey) room.stop(); });
  $('go').addEventListener('click', () => {
    if (needs()) { openFull(); return; }
    if (chosen('mode') === 'a') { people.open(); return; }
    if (chosen('mode') === 'o') { goOnline(); return; }
    leaveRoom();
    cfg = cleanCfg({ mode: chosen('mode'), level: Number(chosen('level')), me: Number(chosen('me')), ...chosenRules() });
    moves = []; counted = false; $('dlg').close(); setup(cfg); replay(); save(); next(); scrollTo(0, 0);
  });

  $('learn').addEventListener('click', () => openLesson(0));
  $('learn-first').addEventListener('click', () => { $('dlg').close(); openLesson(0); });
  $('leave').addEventListener('click', leaveLessons);
  $('next').addEventListener('click', () => { if (passed === false) openLesson(lesson); else if (lesson < LESSONS.length - 1) openLesson(lesson + 1); else { leaveLessons(); if (!moves.length) openNew(); } });
  document.querySelectorAll('.lang').forEach((e) => languageList(e, (l) => { lang = l; save(); drawWords(); draw(); }));

  // The Android app's back button: close a box or leave the lessons first, then the app.
  window.vedyaBack = () => { const open = [...document.querySelectorAll('dialog[open]')].pop(); if (open) { open.close(); return true; } if (lesson >= 0) { leaveLessons(); return true; } return false; };

  load(); $('far').hidden = !ONLINE_SERVICE; $('any').hidden = !PLAYERS; setup(cfg); replay(); drawWords(); next();
  if (net) room.start({ code: net.code, key: net.seatKey || key, resume: true });
  if (!known) openNew();
  full.check();
})();

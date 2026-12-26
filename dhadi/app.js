// Dhadi screens. Rules and the computer player live in engine.js, words in text.js.
(() => {
  const { P, DRAW_SAME, DRAW_QUIET, clean, game: makeGame } = Dhadi;
  const KEY = 'dhadi-v1', $ = (id) => document.getElementById(id), xy = (i) => [50 + P[i][0] * 100, 50 + P[i][1] * 100];

  // ---- State ----
  // The whole game is its settings plus a list of moves, so it can be saved, undone or sent to another player.
  // cfg.me: 0 if this player goes first (white), 1 if second (black).
  let lang = deviceLanguage();
  let cfg, moves = [], record = {}, counted = false, known = false;
  // mid: a piece has made a row of three and the piece to take is still to be picked.
  let E, game, sel = -1, mid = null, timer = 0, lesson = -1, passed = null;
  // Online: which room this device is in, plus what is true right now (link, who is here, a move on its way).
  let key = '', net = null, link = false, here = [], sent = false, ended = 0;
  // A rated game against anyone also has names, a clock and a result: net.seatKey, and rated = { id, players, done }.
  let rated = null, due = 0, giving = 0;
  // The switch in service.js. Off, or missing: no logins, and nothing about other players is shown or sent.
  const PLAYERS = !!ONLINE_SERVICE && typeof ONLINE_PLAYERS !== 'undefined' && ONLINE_PLAYERS === true;

  const pickOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
  function cleanCfg(c) {
    c = c && typeof c === 'object' ? c : {};
    return { mode: pickOf(c.mode, ['c', '2', 'o'], 'c'), me: pickOf(c.me, [0, 1], 0), level: pickOf(c.level, [1, 2, 3], 2), ...clean(c) };
  }
  cfg = cleanCfg();
  const RECORDS = ['dhadi1', 'dhadi2', 'dhadi3', 'nine1', 'nine2', 'nine3'];
  function load() {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged or blocked: start fresh */ }
    if (!d || typeof d !== 'object') return;
    known = true; cfg = cleanCfg(d.cfg); lang = pickOf(d.lang, Object.keys(LANGUAGES), lang); counted = d.counted === true;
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
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ cfg, moves, lang, record, counted, key, net })); } catch { /* keep playing without saving */ } }

  const words = () => TEXT[lang];
  const fill = (text, marks) => text.replace(/\{(\w)\}/g, (_, k) => marks[k]);

  function replay() { game = E.replay(moves); moves = game.moves; }

  // ---- Lessons: small set positions. The player is white. ----
  const set = (white, black, hand = [0, 0]) => ({ on: [white, black].map((l) => l.reduce((m, i) => m | 1 << i, 0)), hand, turn: 0 });
  const LESSONS = [
    { at: () => set([], [], [11, 11]), ok: () => true },
    { at: () => set([0, 1], [11, 21], [5, 5]), ok: (m) => m[2] >= 0 },
    { at: () => set([0, 1], [20, 21, 22, 11], [5, 5]), ok: (m) => m[2] >= 0 },
    { at: () => set([0, 1, 3, 13], [8, 10, 17, 20]), ok: (m) => m[2] >= 0 },
    { at: () => set([0, 1, 20], [8, 11, 17, 5]), ok: (m) => m[2] >= 0 },
    { at: () => set([7, 9, 11, 5], [0, 1, 2, 3]), ok: (m, s) => E.lost(s) },
  ];
  function openLesson(i) {
    clearTimeout(timer); lesson = i; passed = null; sel = -1; mid = null; setup({ style: 'dhadi', corners: false, fly: true });
    const s = LESSONS[i].at(), n = [0, 0];
    game = { s, ids: P.map((_, j) => (s.on[0] & 1 << j ? 'a' + n[0]++ : s.on[1] & 1 << j ? 'b' + n[1]++ : 0)), seen: {}, over: 0, moves: [] };
    draw(); scrollTo(0, 0);
  }
  function lessonMove(m) {
    const [f, t, r] = m, ids = game.ids;
    ids[t] = f < 0 ? 'a90' : ids[f]; if (f >= 0) ids[f] = 0; if (r >= 0) ids[r] = 0;
    E.make(game.s, m); passed = LESSONS[lesson].ok(m, game.s); game.last = m; sel = -1; mid = null; draw();
  }
  function leaveLessons() { lesson = -1; passed = null; sel = -1; mid = null; setup(cfg); replay(); next(); }

  // ---- Board ----
  $('dots').innerHTML = P.map(() => '<circle class="dot"/>').join('');
  $('pts').innerHTML = P.map((_, i) => `<circle class="pt" data-i="${i}" cx="${xy(i)[0]}" cy="${xy(i)[1]}" r="47" role="button" tabindex="0"/>`).join('');
  function setup(rules) {
    E = makeGame(rules);
    $('slab').setAttribute('href', E.L.length > 16 ? 'board-corners.webp' : 'board-plain.webp');
  }
  const computer = () => cfg.mode === 'c', online = () => cfg.mode === 'o';
  const mine = () => lesson >= 0 || cfg.mode === '2' || game.s.turn === cfg.me;
  const ready = () => lesson >= 0 || !online() || (link && here.length === 2 && !sent);
  const canPlay = () => !game.over && !(rated && rated.done) && mine() && passed === null && ready();

  function status() {
    const w = words(), s = game.s, name = lesson >= 0 ? 'dhadi' : cfg.style;
    if (lesson >= 0) return passed === null ? (mid ? w.take_dhadi : w.lessons[lesson]) : passed ? w.good[lesson] : w.retry;
    if (rated && rated.done) return result(rated.done);
    if (game.over === DRAW_SAME) return w.drawSame;
    if (game.over === DRAW_QUIET) return w.drawQuiet;
    if (game.over) return cfg.mode === '2' ? w['win' + (game.over - 1)] : game.over - 1 === cfg.me ? w.youWin : w.youLose;
    if (online()) {
      if (ended) return ended === 4001 ? w.elsewhere : w.gone;
      if (!link) return w.noLink;
      if (here.length < 2) return w.waiting;
      if (!mine() && rated) return fill(w.theirTurn, { n: foe().name });
      if (!mine()) return here[1 - net.seat] ? w.friendTurn : w.friendAway;
    }
    if (!mine()) return w.thinking;
    if (mid) return w['take_' + name];
    const x = s.hand[s.turn] ? w.place : sel >= 0 ? w.whereTo : E.flying(s, s.turn) ? w.flyNow : w.move;
    return fill(cfg.mode !== '2' ? w.yourTurn : w['turn' + s.turn], { x });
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
  function draw() {
    const w = words(), s = game.s, legal = canPlay() ? E.gen(s) : [], learning = lesson >= 0;
    const go = mid ? [] : legal.filter((m) => m[0] === sel), to = new Set(go.map((m) => m[1])), from = new Set(mid ? [] : legal.map((m) => m[0]));
    const take = new Set(mid ? legal.filter((m) => m[0] === mid[0] && m[1] === mid[1]).map((m) => m[2]) : []);
    // While picking a piece to take, show the move as already made.
    const ids = [...game.ids]; if (mid) { ids[mid[1]] = mid[0] < 0 ? 'ab'[s.turn] + '90' : ids[mid[0]]; if (mid[0] >= 0) ids[mid[0]] = 0; }
    const last = mid || (learning ? game.last : moves[moves.length - 1]);

    [...$('dots').children].forEach((e, i) => { const g = sel >= 0 && to.has(i); e.setAttribute('class', g ? 'dot go' : 'dot'); e.style.display = g ? '' : 'none'; e.setAttribute('cx', xy(i)[0]); e.setAttribute('cy', xy(i)[1]); e.setAttribute('r', g ? 18 : 10); });
    const spot = (cls, i, r) => `<circle class="${cls}" cx="${xy(i)[0]}" cy="${xy(i)[1]}" r="${r}"/>`;
    const row = last && (mid || last[2] >= 0) ? E.L.find((l) => l.includes(last[1]) && l.every((i) => ids[i] && ids[i][0] === ids[last[1]][0])) : null;
    $('marks').innerHTML = (row ? `<path class="row" d="M${xy(row[0]).join(' ')}L${xy(row[2]).join(' ')}"/>` : '') + (last && ids[last[1]] ? spot('last', last[1], 41) : '');
    $('over').innerHTML = (sel >= 0 ? spot('ring', sel, 40) : '') + [...take].map((i) => spot('ring take', i, 40)).join('');
    const live = new Set(ids.filter(Boolean)), box = $('pcs');
    for (const e of [...box.children]) if (!live.has(e.dataset.k)) e.remove();
    ids.forEach((k, i) => {
      if (!k) return;
      let e = box.querySelector(`[data-k="${k}"]`);
      if (!e) { e = document.createElementNS('http://www.w3.org/2000/svg', 'use'); e.setAttribute('class', 'pc'); e.dataset.k = k; e.setAttribute('href', '#art-' + k[0]); box.append(e); }
      e.style.transform = `translate(${xy(i)[0]}px, ${xy(i)[1]}px)`;
    });
    [...$('pts').children].forEach((e, i) => {
      e.classList.toggle('on', from.has(i) || to.has(i) || take.has(i));
      e.setAttribute('aria-label', [fill(w.point, { r: (i >> 3) + 1, c: i % 8 + 1 }), ids[i] ? (ids[i][0] === 'a' ? w.white : w.black) : w.empty, i === sel ? w.selected : take.has(i) ? w.canTake : to.has(i) ? w.canGo : ''].filter(Boolean).join(', '));
    });

    // The player on this device sits at the bottom.
    const low = learning || cfg.mode === '2' ? 0 : cfg.me;
    [low, 1 - low].forEach((p, place) => {
      const t = $('tray' + place), name = p ? w.black : w.white, hand = s.hand[p] - (mid && mid[0] < 0 && p === s.turn ? 1 : 0), b = document.createElement('b'), h = document.createElement('span'), n = document.createElement('span');
      t.classList.toggle('on', !game.over && s.turn === p);
      b.textContent = learning || cfg.mode === '2' || p !== cfg.me ? (rated && !learning ? `${foe().name} (${foe().rating})` : name) : fill(w.you, { x: name });
      h.className = p ? 'hand b' : 'hand'; h.setAttribute('role', 'img'); h.setAttribute('aria-label', fill(w.inHand, { x: hand })); h.innerHTML = '<i></i>'.repeat(hand);
      n.className = 'n'; n.textContent = hand ? fill(w.inHand, { x: hand }) : fill(w.onBoard, { x: ids.filter((k) => k && k[0] === 'ab'[p]).length });
      t.replaceChildren(b, h, n);
    });

    const style = learning ? 'dhadi' : cfg.style; $('name').textContent = w[style]; $('name').classList.toggle('long', style === 'nine' && lang === 'en');
    $('say').dataset.side = 'ab'[!learning && (game.over === 1 || game.over === 2) ? game.over - 1 : rated && rated.done && !learning ? Math.max(0, rated.done.winner) : s.turn];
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
    $('undo').disabled = !mid && moves.length <= (computer() ? cfg.me : 0);
  }
  function drawWords() {
    const w = words();
    document.documentElement.lang = lang; document.querySelectorAll('.lang').forEach((e) => { e.value = lang; e.setAttribute('aria-label', w.lang); });
    document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = w[e.dataset.t]; });
    $('rules').replaceChildren(...[...w.rules, ...(PLAYERS ? [w.ruleAnyone] : [])].map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('board').setAttribute('aria-label', w.boardName); $('code-in').setAttribute('aria-label', w.code);
    if (people) people.words(); drawDialog(); drawRecord(); drawFull();
  }
  function drawRecord() {
    const w = words(), keys = RECORDS.filter((k) => record[k]);
    $('record-box').hidden = !keys.length;
    const row = (cells, tag) => { const tr = document.createElement('tr'); cells.forEach((c, i) => { const e = document.createElement(i ? tag : 'th'); e.textContent = c; tr.append(e); }); return tr; };
    const head = document.createElement('thead'), body = document.createElement('tbody');
    head.append(row([w.side, w.won, w.lost, w.drawn], 'th'));
    keys.forEach((k) => body.append(row([`${w[k.slice(0, -1)]}, ${[w.easy, w.medium, w.hard][k.slice(-1) - 1]}`, ...record[k]], 'td')));
    $('record').replaceChildren(head, body);
  }

  // ---- Playing ----
  function play(m) {
    // Online, the room checks the move and sends it back to both players.
    if (online()) { sent = true; sel = -1; mid = null; room.send({ t: 'move', round: net.round, n: moves.length, m }); draw(); return; }
    moves.push(m); sel = -1; mid = null; replay(); count(); save(); next();
  }
  function next() {
    clearTimeout(timer); draw();
    if (computer() && !game.over && !mine()) timer = setTimeout(() => play(E.pick(game.s, cfg.level, game.seen)), 480);
  }
  // Each game against the computer counts once, even if the ending is undone and replayed.
  function count() {
    if (!game.over || !computer() || counted) return;
    const k = cfg.style + cfg.level, r = record[k] || [0, 0, 0];
    r[game.over > 2 ? 2 : game.over - 1 === cfg.me ? 0 : 1]++; record[k] = r; counted = true; drawRecord();
  }
  function tap(i) {
    if (!canPlay()) return;
    const legal = E.gen(game.s), done = lesson >= 0 ? lessonMove : play;
    if (mid) { const m = legal.find((x) => x[0] === mid[0] && x[1] === mid[1] && x[2] === i); if (m) done(m); return; }
    const m = legal.find((x) => x[0] === sel && x[1] === i);
    if (m) { if (m[2] < 0) { done(m); return; } mid = [m[0], m[1]]; sel = -1; draw(); return; }
    sel = i !== sel && legal.some((x) => x[0] === i) ? i : -1; draw();
  }
  $('board').addEventListener('click', (e) => { const p = e.target.closest('.pt'); if (p) tap(Number(p.dataset.i)); });
  $('board').addEventListener('keydown', (e) => {
    const p = e.target.closest('.pt'); if (!p) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(Number(p.dataset.i)); return; }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!dir) return;
    e.preventDefault();
    // Move to the nearest point in that direction.
    const [x, y] = P[p.dataset.i]; let best = null;
    P.forEach(([a, b], i) => { const f = (a - x) * dir[0] + (b - y) * dir[1], side = Math.abs((a - x) * dir[1]) + Math.abs((b - y) * dir[0]); if (f > 0 && (!best || f + side * 2 < best.d)) best = { i, d: f + side * 2 }; });
    if (best) $('pts').children[best.i].focus();
  });
  $('undo').addEventListener('click', () => {
    sel = -1; if (mid) { mid = null; draw(); return; }
    do { moves.pop(); replay(); } while (moves.length && !mine());
    save(); next();
  });

  // ---- Online ----
  const refresh = () => { if (lesson < 0) { setup(cfg); replay(); draw(); } save(); };
  const room = Online(ONLINE_SERVICE, 'dhadi', {
    message(d) {
      if (d.t === 'state') {
        const fresh = !net, mineToShare = fresh && d.here.length < 2;
        cfg = cleanCfg({ ...d.settings, mode: 'o', level: cfg.level, me: d.settings.first === d.seat ? 0 : 1 });
        net = { code: d.code, seat: d.seat, round: d.round, ...(d.players ? { seatKey: net && net.seatKey || seatKey } : {}) };
        rated = d.players ? { id: d.id, players: d.players, done: d.done } : null; due = d.left ? Date.now() + d.left : 0;
        if (fresh) { seatKey = ''; if (rated) people.met(rated.id, foe().name); }
        moves = d.moves; link = true; here = d.here; sent = false; ended = 0; sel = -1; mid = null; counted = false; clearTimeout(timer);
        if (fresh) { $('dlg').close(); scrollTo(0, 0); }
        if (mineToShare) showCode();
      } else if (d.t === 'here') { here = d.here; if (here.length === 2) $('code-dlg').close(); } else if (d.t === 'move' && d.round === net.round && d.n === moves.length) { moves.push(d.m); sent = false; sel = -1; mid = null; giving = 0; if (rated) due = Date.now() + d.left; }
      refresh();
    },
    lost() { link = false; sent = false; sel = -1; mid = null; refresh(); },
    end(why) {
      seatKey = '';
      if (net) { ended = why || 4004; link = false; sel = -1; mid = null; $('code-dlg').close(); refresh(); return; }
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
  function leaveRoom() { room.stop(); mid = null; if (online()) cfg.mode = '2'; net = null; rated = null; due = 0; giving = 0; link = false; here = []; sent = false; ended = 0; save(); draw(); }
  function showCode() { $('code').textContent = net.code; $('copy').textContent = words().copy; $('code-dlg').showModal(); }
  // ---- Anyone online, with a login and a rating ----
  let seatKey = '';
  const people = PLAYERS && Players(ONLINE_SERVICE, 'dhadi', {
    lang: () => lang, settings: () => chosenRules(), canMake: () => !locked(), needFull: openFull,
    describe: (s) => { const w = words(); return [w[s.style], s.corners && s.style === 'dhadi' ? w.corners : '', s.fly ? w.fly : ''].filter(Boolean).join(', '); },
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
  const chosen = (name) => document.querySelector(`[name=${name}]:checked`).value, ticked = (name) => document.querySelector(`[name=${name}]`).checked;
  const chosenRules = () => clean({ style: chosen('style'), corners: ticked('corners'), fly: ticked('fly') });
  function drawDialog() {
    const w = words(), mode = chosen('mode'), far = mode === 'o', any = mode === 'a', join = far && chosen('how') === 'join';
    $('level-box').hidden = mode !== 'c'; $('how-box').hidden = !far; $('first-box').hidden = mode === '2' || join || any; $('code-box').hidden = !join;
    $('style-box').hidden = join; $('rule-box').hidden = join; $('corner-box').hidden = chosen('style') === 'nine'; $('learn-first').hidden = far || any;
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
    for (const k of ['mode', 'level', 'me', 'style']) document.querySelector(`[name=${k}][value="${k === 'mode' && rated ? 'a' : cfg[k]}"]`).checked = true;
    document.querySelector('[name=fly]').checked = cfg.fly; document.querySelector('[name=corners]').checked = cfg.style === 'nine' ? Dhadi.STYLES.dhadi.corners : cfg.corners;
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
    leaveRoom();
    cfg = cleanCfg({ mode: chosen('mode'), level: Number(chosen('level')), me: Number(chosen('me')), ...chosenRules() });
    moves = []; counted = false; sel = -1; mid = null; $('dlg').close(); setup(cfg); replay(); save(); next(); scrollTo(0, 0);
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

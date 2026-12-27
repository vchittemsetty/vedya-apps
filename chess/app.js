// Chess and Anti Chess screens. Rules and the computer player live in engine.js, words in text.js.
(() => {
  const { DRAW_SAME, DRAW_QUIET, DRAW_STUCK, DRAW_FEW, KINDS, clean, game: makeGame } = Chess;
  const KEY = 'chess-v1', $ = (id) => document.getElementById(id), LETTER = '.pnbrqk', VALUE = [0, 1, 3, 3, 5, 9, 0];
  const art = (v) => `pieces/${v > 0 ? 'w' : 'b'}${LETTER[Math.abs(v)]}.svg`, name = (i) => 'abcdefgh'[i % 8] + (8 - (i >> 3));

  // ---- State ----
  // The whole game is its settings plus a list of moves, so it can be saved, undone or sent to another player.
  // cfg.kind: chess or anti. cfg.me: 0 if this player is white and goes first, 1 if black.
  let lang = deviceLanguage();
  let cfg, moves = [], record = {}, counted = false, known = false;
  let E, game, sel = -1, timer = 0, lesson = -1, passed = null;
  // Online: which room this device is in, plus what is true right now (link, who is here, a move on its way).
  // The room name: rated games of each kind keep their own ratings.
  let roomGame = 'chess';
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
  const RECORDS = KINDS.flatMap((k) => [k + 1, k + 2, k + 3]);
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
  const took = (g) => g.gone.length > 0, offered = (g) => g.can.some((m) => g.board[m[1]] > 0);
  const LESSONS = {
    chess: [
      ['4k3/8/8/3n4/4P3/8/8/4K3 w - -', took], ['4k3/8/8/7r/8/8/8/R1BQK3 w - -', took], ['k7/8/8/8/8/5r2/5P1P/6NK w - -', took],
      ['4r2k/8/8/8/8/8/3P4/3BK3 w - -', () => true], ['4k3/8/8/8/8/8/5PPP/4K2R w K -', (g, m) => m[0] === 60 && m[1] === 62], ['6k1/5ppp/8/8/8/8/5PPP/R5K1 w - -', (g) => g.over === 1],
    ],
    anti: [
      ['4k3/8/8/3p4/4P3/8/8/4K3 w - -', took], ['7k/8/8/3p4/8/8/2P1P3/K7 w - -', offered], ['k7/7p/8/8/8/8/8/R6K w - -', took],
      ['4k3/3p4/8/8/p2R4/8/8/8 w - -', offered], ['7k/8/8/7p/8/6P1/8/8 w - -', offered],
    ],
  };
  let course = 'chess';
  function openLesson(i, kind = course) { clearTimeout(timer); course = kind; lesson = i; passed = null; sel = -1; setup({ kind }); game = E.replay([], LESSONS[kind][i][0]); draw(); scrollTo(0, 0); }
  function lessonMove(m) { const [at, ok] = LESSONS[course][lesson]; game = E.replay([m], at); passed = ok(game, m); sel = -1; draw(); }
  function leaveLessons() { lesson = -1; passed = null; sel = -1; setup(cfg); replay(); next(); }

  // ---- Board ----
  const NS = 'http://www.w3.org/2000/svg', SQUARES = Array.from({ length: 64 }, (_, i) => i);
  // The player on this device sits at the bottom, so Black sees the board turned round.
  const flipped = () => lesson < 0 && cfg.mode !== '2' && cfg.me === 1;
  const xy = (i) => (flipped() ? [(7 - i % 8) * 100, (7 - (i >> 3)) * 100] : [(i % 8) * 100, (i >> 3) * 100]);
  $('pts').innerHTML = SQUARES.map((i) => `<rect class="pt" data-i="${i}" width="100" height="100" role="button" tabindex="0"/>`).join('');
  let side = null;
  // Draws the squares, and their letters and numbers along the edges. Only when the board turns.
  function turnBoard() {
    if (side === flipped()) return; side = flipped();
    $('squares').innerHTML = SQUARES.map((i) => { const [x, y] = xy(i), k = ((i >> 3) + i) % 2 ? 'dk' : 'lt'; return `<rect class="${k}" x="${x}" y="${y}" width="100" height="100"/>` + (x === 0 ? `<text class="on-${k}" x="6" y="${y + 22}">${8 - (i >> 3)}</text>` : '') + (y === 700 ? `<text class="on-${k}" x="${x + 94}" y="793" text-anchor="end">${'abcdefgh'[i % 8]}</text>` : ''); }).join('');
    [...$('pts').children].forEach((e, i) => { e.setAttribute('x', xy(i)[0]); e.setAttribute('y', xy(i)[1]); });
  }
  function setup(rules) { E = makeGame(rules); }
  const computer = () => cfg.mode === 'c', online = () => cfg.mode === 'o';
  const mine = () => lesson >= 0 || cfg.mode === '2' || game.s.turn === cfg.me;
  const ready = () => lesson >= 0 || !online() || (link && here.length === 2 && !sent);
  const canPlay = () => !game.over && !(rated && rated.done) && mine() && passed === null && ready();

  function status() {
    const w = words(), s = game.s;
    if (lesson >= 0) return passed === null ? w.lessons[course][lesson] : passed ? w.good[course][lesson] : w.retry;
    if (rated && rated.done) return result(rated.done);
    if (game.over > 2) return w[{ [DRAW_SAME]: 'drawSame', [DRAW_QUIET]: 'drawQuiet', [DRAW_STUCK]: 'drawStuck', [DRAW_FEW]: 'drawFew' }[game.over]];
    if (game.over) return (cfg.kind === 'chess' ? w.mate + ' ' : '') + (cfg.mode === '2' ? w['win' + (game.over - 1)] : game.over - 1 === cfg.me ? w.youWin : w.youLose);
    if (online()) {
      if (ended) return ended === 4001 ? w.elsewhere : w.gone;
      if (!link) return w.noLink;
      if (here.length < 2) return w.waiting;
      if (!mine() && rated) return fill(w.theirTurn, { n: foe().name });
      if (!mine()) return here[1 - net.seat] ? w.friendTurn : w.friendAway;
    }
    if (!mine()) return w.thinking;
    const x = sel >= 0 ? w.whereTo : game.check >= 0 ? w.inCheck : mustTake() ? w.mustTake : w.move;
    return fill(cfg.mode !== '2' ? w.yourTurn : w['turn' + s.turn], { x });
  }
  const mustTake = () => cfg.kind === 'anti' && game.can.some((m) => game.board[m[1]] || (Math.abs(game.board[m[0]]) === 1 && (m[0] - m[1]) % 8));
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
    const w = words(), s = game.s, legal = canPlay() ? game.can : [], learning = lesson >= 0, { board, ids } = game;
    const to = new Set(legal.filter((m) => m[0] === sel).map((m) => m[1])), from = new Set(legal.map((m) => m[0])), last = game.moves[game.moves.length - 1];
    turnBoard();
    const box = (cls, i) => `<rect class="${cls}" x="${xy(i)[0]}" y="${xy(i)[1]}" width="100" height="100"/>`, spot = (cls, i, r) => `<circle class="${cls}" cx="${xy(i)[0] + 50}" cy="${xy(i)[1] + 50}" r="${r}"/>`;
    const forced = legal.length && (learning ? course : cfg.kind) === 'anti' && board[legal[0][1]] ? [...from] : [];
    $('marks').innerHTML = (last ? box('last', last[0]) + box('last', last[1]) : '') + (game.check >= 0 ? box('check', game.check) : '') + (sel >= 0 ? box('sel', sel) : forced.map((i) => box('must', i)).join(''));
    $('over').innerHTML = [...to].map((i) => (board[i] ? spot('ring', i, 43) : spot('go', i, 16))).join('');
    const live = new Set(ids.filter(Boolean)), men = $('pcs');
    for (const e of [...men.children]) if (!live.has(e.dataset.k)) e.remove();
    ids.forEach((k, i) => {
      if (!k) return;
      let e = men.querySelector(`[data-k="${k}"]`);
      if (!e) { e = document.createElementNS(NS, 'image'); e.setAttribute('class', 'pc'); e.dataset.k = k; e.setAttribute('width', 96); e.setAttribute('height', 96); e.setAttribute('x', 2); e.setAttribute('y', 1); men.append(e); }
      if (e.getAttribute('href') !== art(board[i])) e.setAttribute('href', art(board[i]));
      e.style.transform = `translate(${xy(i)[0]}px, ${xy(i)[1]}px)`;
    });
    [...$('pts').children].forEach((e, i) => {
      e.classList.toggle('on', from.has(i) || to.has(i)); const v = board[i];
      e.setAttribute('aria-label', [name(i), v ? `${v > 0 ? w.white : w.black}, ${w.pieces[Math.abs(v)]}` : w.empty, i === sel ? w.selected : to.has(i) ? (v ? w.canTake : w.canGo) : ''].filter(Boolean).join(', '));
    });

    // Each player's bar shows the pieces they have taken. In chess it adds who is ahead, in Anti Chess how many are left.
    const low = flipped() ? 1 : 0, count = (p) => board.filter((v) => (p ? v < 0 : v > 0)).length, worth = board.reduce((n, v) => n + Math.sign(v) * VALUE[Math.abs(v)], 0);
    [low, 1 - low].forEach((p, place) => {
      const t = $('tray' + place), who = p ? w.black : w.white, b = document.createElement('b'), h = document.createElement('span'), n = document.createElement('span');
      const has = game.gone.filter((v) => (p ? v > 0 : v < 0)).sort((x, y) => Math.abs(y) - Math.abs(x)), ahead = p ? -worth : worth;
      t.classList.toggle('on', !game.over && s.turn === p);
      b.textContent = learning || cfg.mode === '2' || p !== cfg.me ? (rated && !learning ? `${foe().name} (${foe().rating})` : who) : fill(w.you, { x: who });
      h.className = 'hand'; h.append(...has.map((v) => Object.assign(new Image(), { src: art(v), alt: '' })));
      n.className = 'n'; n.textContent = (learning ? course : cfg.kind) === 'anti' ? fill(w.left, { x: count(p) }) : ahead > 0 && !learning ? '+' + ahead : '';
      t.replaceChildren(b, h, n);
    });

    $('name').textContent = w[learning ? course : cfg.kind];
    $('say').dataset.side = 'ab'[!learning && (game.over === 1 || game.over === 2) ? game.over - 1 : rated && rated.done && !learning ? Math.max(0, rated.done.winner) : learning ? 0 : s.turn];
    const text = status(); if ($('say').textContent !== text) $('say').textContent = text;
    document.body.classList.toggle('lesson', learning);
    $('game-acts').hidden = learning; $('lesson-acts').hidden = !learning; $('lesson-no').hidden = !learning; $('more').hidden = learning;
    if (learning) {
      $('lesson-no').textContent = fill(w.lesson, { a: lesson + 1, b: LESSONS[course].length });
      $('next').textContent = passed === false ? w.again : lesson === LESSONS[course].length - 1 ? w.done : w.next;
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
    drawRules(); $('promo').setAttribute('aria-label', w.promote);
    $('board').setAttribute('aria-label', w.boardName); $('code-in').setAttribute('aria-label', w.code);
    if (people) people.words(); drawDialog(); drawRecord(); drawFull();
  }
  function drawRules() { const w = words(); $('rules').replaceChildren(...[...w.rules[cfg.kind], ...(PLAYERS ? [w.ruleAnyone] : [])].map((t) => { const li = document.createElement('li'); li.textContent = t; return li; })); }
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
    if (online()) { sent = true; sel = -1; room.send({ t: 'move', round: net.round, n: moves.length, m }); draw(); return; }
    moves.push(m); sel = -1; replay(); count(); save(); next();
  }
  // The computer thinks in its own thread, so the board stays smooth. Without one it thinks here.
  let brain = null, asked = 0;
  try { brain = new Worker('thinker.js'); brain.onerror = () => { brain = null; if (computer() && !mine()) next(); }; } catch { /* think here instead */ }
  function think(done) {
    const id = ++asked, from = Date.now(), answer = (m) => { timer = setTimeout(() => { if (id === asked) done(m); }, Math.max(0, 480 - (Date.now() - from))); };
    if (!brain) { timer = setTimeout(() => done(E.pick(game, cfg.level, 700)), 480); return; }
    brain.onmessage = ({ data }) => { if (data.id === asked) answer(data.m); }; brain.postMessage({ id, kind: cfg.kind, moves, level: cfg.level });
  }
  function next() {
    clearTimeout(timer); asked++; draw();
    if (computer() && !game.over && !mine()) think(play);
  }
  // Each game against the computer counts once, even if the ending is undone and replayed.
  function count() {
    if (!game.over || !computer() || counted) return;
    const k = cfg.kind + cfg.level, r = record[k] || [0, 0, 0];
    r[game.over > 2 ? 2 : game.over - 1 === cfg.me ? 0 : 1]++; record[k] = r; counted = true; drawRecord();
  }
  function go(i) {
    const ms = game.can.filter((m) => m[0] === sel && m[1] === i), done = lesson >= 0 ? lessonMove : play; if (!ms.length) return false;
    if (ms.length === 1) { done(ms[0]); return true; }
    // A pawn at the far end: ask what it becomes.
    const w = words(), at = moves.length;
    $('promo-list').replaceChildren(...ms.map((m) => { const b = document.createElement('button'); b.type = 'button'; b.append(Object.assign(new Image(), { src: art(game.s.turn ? -m[2] : m[2]), alt: '' }), w.pieces[m[2]]); b.addEventListener('click', () => { $('promo').close(); if (canPlay() && moves.length === at) done(m); }); return b; }));
    $('promo').showModal(); return true;
  }
  const own = (i) => game.can.some((m) => m[0] === i);
  function tap(i) {
    if (!canPlay() || (sel >= 0 && go(i))) return;
    sel = i !== sel && own(i) ? i : -1; draw();
  }
  $('promo').addEventListener('close', () => { sel = -1; draw(); });
  // A piece can be tapped and then its square, or dragged there.
  let drag = null, dragged = false;
  $('board').addEventListener('pointerdown', (e) => {
    const p = e.target.closest('.pt'), i = p ? Number(p.dataset.i) : -1; dragged = false;
    if (e.button || drag || !canPlay() || !own(i)) return;
    drag = { i, id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
  });
  const at = (e) => { const r = $('squares').getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 800, (e.clientY - r.top) / r.height * 800]; };
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8 || !canPlay()) return; drag.on = dragged = true; sel = drag.i; draw(); }
    const m = $('pcs').querySelector(`[data-k="${game.ids[drag.i]}"]`), [x, y] = at(e); if (!m) return;
    m.classList.add('held'); m.parentNode.append(m); m.style.transform = `translate(${x - 50}px, ${y - (e.pointerType === 'touch' ? 85 : 55)}px)`;
  });
  function drop(e, off) {
    if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (!d.on) return;
    const m = $('pcs').querySelector('.held'), [x, y] = at(e), c = x >> 0 >= 0 && x < 800 ? Math.floor(x / 100) : -1, r = y < 800 ? Math.floor(y / 100) : -1; let i = c < 0 || r < 0 ? -1 : r * 8 + c; if (i >= 0 && flipped()) i = 63 - i;
    if (off || !canPlay() || i < 0 || !go(i)) { sel = -1; draw(); }
    if (m) requestAnimationFrame(() => m.classList.remove('held'));
  }
  addEventListener('pointerup', (e) => drop(e, false)); addEventListener('pointercancel', (e) => drop(e, true));
  $('board').addEventListener('click', (e) => { if (dragged) { dragged = false; return; } const p = e.target.closest('.pt'); if (p) tap(Number(p.dataset.i)); });
  $('board').addEventListener('keydown', (e) => {
    const p = e.target.closest('.pt'); if (!p) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(Number(p.dataset.i)); return; }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
    e.preventDefault(); const k = flipped() ? -1 : 1, i = Number(p.dataset.i), x = i % 8 + d[0] * k, y = (i >> 3) + d[1] * k; if (x >= 0 && x < 8 && y >= 0 && y < 8) $('pts').children[y * 8 + x].focus();
  });
  $('undo').addEventListener('click', () => {
    sel = -1; do { moves.pop(); replay(); } while (moves.length && !mine());
    save(); next();
  });

  // ---- Online ----
  const refresh = () => { if (lesson < 0) { setup(cfg); replay(); drawRules(); draw(); } save(); };
  const room = Online(ONLINE_SERVICE, () => roomGame, {
    message(d) {
      if (d.t === 'state') {
        const fresh = !net, mineToShare = fresh && d.here.length < 2;
        cfg = cleanCfg({ ...d.settings, mode: 'o', level: cfg.level, me: d.settings.first === d.seat ? 0 : 1 });
        net = { code: d.code, seat: d.seat, round: d.round, ...(d.players ? { seatKey: net && net.seatKey || seatKey } : {}) };
        rated = d.players ? { id: d.id, players: d.players, done: d.done } : null; due = d.left ? Date.now() + d.left : 0;
        if (fresh) { seatKey = ''; if (rated) people.met(rated.id, foe().name); }
        moves = d.moves; link = true; here = d.here; sent = false; ended = 0; sel = -1; counted = false; clearTimeout(timer);
        if (fresh) { $('dlg').close(); scrollTo(0, 0); }
        if (mineToShare) showCode();
      } else if (d.t === 'here') { here = d.here; if (here.length === 2) $('code-dlg').close(); } else if (d.t === 'move' && d.round === net.round && d.n === moves.length) { moves.push(d.m); sent = false; sel = -1; giving = 0; if (rated) due = Date.now() + d.left; }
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
    leaveRoom(); wait(true); roomGame = 'chess';
    room.start({ code, key, settings: { ...chosenRules(), first: Number(chosen('me')) } });
  }
  // Leaving keeps the board on screen as a shared-device game until something else is started.
  function leaveRoom() { room.stop(); if (online()) cfg.mode = '2'; net = null; rated = null; due = 0; giving = 0; link = false; here = []; sent = false; ended = 0; save(); draw(); }
  function showCode() { $('code').textContent = net.code; $('copy').textContent = words().copy; $('code-dlg').showModal(); }
  // ---- Anyone online, with a login and a rating ----
  let seatKey = '';
  const people = PLAYERS && Players(ONLINE_SERVICE, () => (chosen('kind') === 'anti' ? 'anti-chess' : 'chess'), {
    lang: () => lang, settings: () => chosenRules(), canMake: () => !locked(), needFull: openFull,
    describe: (s) => words()[s.kind],
    match(m) { leaveRoom(); $('dlg').close(); seatKey = m.key; roomGame = chosen('kind') === 'anti' ? 'anti-chess' : 'chess'; room.start({ code: m.code, key: m.key }); },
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
  const chosenRules = () => clean({ kind: chosen('kind') });
  function drawDialog() {
    const w = words(), mode = chosen('mode'), far = mode === 'o', any = mode === 'a', join = far && chosen('how') === 'join';
    $('level-box').hidden = mode !== 'c'; $('how-box').hidden = !far; $('first-box').hidden = mode === '2' || join || any; $('code-box').hidden = !join;
    $('style-box').hidden = join; $('learn-first').hidden = far || any;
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
    for (const k of ['mode', 'level', 'me', 'kind']) document.querySelector(`[name=${k}][value="${k === 'mode' && rated ? 'a' : cfg[k]}"]`).checked = true;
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
    moves = []; counted = false; sel = -1; $('dlg').close(); setup(cfg); replay(); drawRules(); save(); next(); scrollTo(0, 0);
  });

  $('learn').addEventListener('click', () => openLesson(0, cfg.kind));
  $('learn-first').addEventListener('click', () => { $('dlg').close(); openLesson(0, chosen('kind')); });
  $('leave').addEventListener('click', leaveLessons);
  $('next').addEventListener('click', () => { if (passed === false) openLesson(lesson); else if (lesson < LESSONS[course].length - 1) openLesson(lesson + 1); else { leaveLessons(); if (!moves.length) { openNew(); document.querySelector(`[name=kind][value=${course}]`).checked = true; drawDialog(); } } });
  document.querySelectorAll('.lang').forEach((e) => languageList(e, (l) => { lang = l; save(); drawWords(); draw(); }));

  // The Android app's back button: close a box or leave the lessons first, then the app.
  window.vedyaBack = () => { const open = [...document.querySelectorAll('dialog[open]')].pop(); if (open) { open.close(); return true; } if (lesson >= 0) { leaveLessons(); return true; } return false; };

  load(); $('far').hidden = !ONLINE_SERVICE; $('any').hidden = !PLAYERS; setup(cfg); replay(); drawWords(); next();
  if (net) roomGame = net.seatKey && cfg.kind === 'anti' ? 'anti-chess' : 'chess';
  if (net) room.start({ code: net.code, key: net.seatKey || key, resume: true });
  if (!known) openNew();
  full.check();
})();

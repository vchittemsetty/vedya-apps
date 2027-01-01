// Pachisu screens. Rules and computer players live in engine.js, words in text.js.
(() => {
  const { WAIT, STAY, SIZE, HOME, PATH, CROSSED, ups, SHELLS, teams, own, base, isPick, side, cell, clean, toss, start, step, copy, choices, replay, think } = Pachisu;
  const KEY = 'pachisu-v1', $ = (id) => document.getElementById(id);
  // By side of the board, as sewn on the cloth: bottom, right, top, left.
  const COLORS = ['#d8291f', '#f2b81c', '#1d8a43', '#34303f'], DARK = [1];
  // The board picture is 1000 wide. These must match studio/tools/pachisu-art.py.
  const EDGE = 20, SPAN = 960, UNIT = SPAN / SIZE;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // ---- State ----
  // A game is its settings plus the list of throws and choices. `shown` is how many of them the board has caught up with.
  let lang = deviceLanguage();
  let cfg, throws = [], shown = 0, S, known = false, keys = false, busy = false, timer = 0, run = 0, pieces = null;
  // Online: which room this device is in, plus what is true right now.
  let key = '', net = null, link = false, here = [], begun = false, sent = false, ended = 0, awayTimer = 0, canSkip = false;
  // A rated game against anyone also has names, a clock and a result: net.seatKey, and rated = { id, players, done }.
  let rated = null, due = 0, giving = 0, seatKey = '';
  // The switch in service.js. Off, or missing: no logins, and nothing about other players is shown or sent.
  const PLAYERS = !!ONLINE_SERVICE && typeof ONLINE_PLAYERS !== 'undefined' && ONLINE_PLAYERS === true;

  const whole = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d);
  function cleanCfg(c) {
    c = c && typeof c === 'object' ? c : {};
    const mode = c.mode === 'o' ? 'o' : 'l', people = whole(c.people, 1, 4, 1), cpus = Math.max(people < 2 ? 1 : 0, Math.min(4 - people, whole(c.cpus, 0, 3, 1)));
    return { mode, people, cpus, level: whole(c.level, 1, 3, 2), ...clean({ ...c, players: mode === 'o' ? c.players : people + cpus }) };
  }
  cfg = cleanCfg();
  // rules: which usual rules the saved game was started under. 4: four pieces, 8: eight pieces, 9: a hit is also needed before going home.
  // The new game screen offers the usual rules of today to someone whose last game is older.
  let rules = 9;
  function load() {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged or blocked: start fresh */ }
    if (!d || typeof d !== 'object') return;
    known = true; cfg = cleanCfg(d.cfg); rules = whole(d.of, 4, 9, 4); if (Object.keys(LANGUAGES).includes(d.lang)) lang = d.lang;
    if (/^[0-9a-f]{32}$/.test(d.key)) key = d.key;
    const o = d.net;
    if (cfg.mode === 'o') {
      if (ONLINE_SERVICE && o && (key || o.seatKey) && /^[A-Z]{5}$/.test(o.code) && (PLAYERS || !o.seatKey) && Number.isInteger(o.seat) && o.seat >= 0 && o.seat < 4 && Number.isInteger(o.round)) net = { code: o.code, seat: o.seat, round: o.round, ...(/^[0-9a-f]{32}$/.test(o.seatKey) ? { seatKey: o.seatKey } : {}) };
      else cfg = cleanCfg();
    }
    // With four pieces, partners had a set of pieces each. Such a game can't go on, so it starts again.
    throws = Array.isArray(d.throws) && !(rules < 8 && teams(cfg)) ? d.throws : [];
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ cfg, throws, lang, key, net, of: rules })); } catch { /* keep playing without saving */ } }

  const words = () => TEXT[lang];
  const fill = (text, marks) => text.replace(/\{(\w)\}/g, (_, k) => marks[k]);
  const random = (n) => { const max = 256 - (256 % n), b = new Uint8Array(1); do crypto.getRandomValues(b); while (b[0] >= max); return b[0] % n; };
  const online = () => cfg.mode === 'o';
  const isCpu = (p) => !online() && p >= cfg.people;
  const mine = () => (online() ? S.turn === net.seat : !isCpu(S.turn));
  const ready = () => !busy && !S.over && !(rated && rated.done) && shown === throws.length && (!online() || (link && begun && !sent && !ended));

  // Shows the whole game so far at once, without playing the throws.
  function catchUp() { run++; busy = false; clearTimeout(timer); const r = replay(cfg, throws); throws = r.moves; shown = throws.length; S = r; pieces = throws.findLast((n) => n > 0 && !isPick(n)) || null; tokens(); }

  // ---- Board and pieces ----
  // Online, the board is turned so that this player's side is at the bottom.
  const view = () => (online() ? side(cfg, own(cfg, net.seat)) : 0);
  const turnBy = (x, y, k) => { for (; k > 0; k--) [x, y] = [y, 1000 - x]; return [x, y]; };
  const middle = (c) => turnBy(EDGE + (c % SIZE + 0.5) * UNIT, EDGE + (Math.floor(c / SIZE) + 0.5) * UNIT, (4 - view()) % 4);
  // Where a piece sits off the squares: on the mat to the right of its own arm while it waits, and on its own colour in the middle once it is home.
  const seat = (p) => (side(cfg, p) - view() + 4) % 4;
  // Eight pieces stand in rows of three, two and three.
  const EIGHT = [[-1, -1], [0, -1], [1, -1], [-0.5, 0], [0.5, 0], [-1, 1], [0, 1], [1, 1]];
  const waiting = (p, i) => (cfg.pieces === 8 ? [...turnBy(780 + EIGHT[i][0] * 78, 787 + EIGHT[i][1] * 76, seat(p)), 1.4] : [...turnBy(780 + (i % 2 ? 58 : -58), 790 + (cfg.pieces === 2 ? 0 : i < 2 ? -62 : 62), seat(p)), 2]);
  const resting = (p, i) => (cfg.pieces === 8 ? [...turnBy(500 + (i < 5 ? i - 2 : i - 6) * 23, i < 5 ? 564 : 540, seat(p)), 0.5] : [...turnBy(500 + (i - (cfg.pieces - 1) / 2) * 27, 556, seat(p)), 0.62]);
  // From here to the end of this part, p is a set of pieces, not a player. A team has one set.
  // Middle of a piece, and its size. Pieces that share a square stand in rows.
  function spot(p, i) {
    const at = S.at[p][i]; if (at === WAIT) return waiting(p, i); if (at === HOME) return resting(p, i);
    const c = cell(cfg, p, at), [x, y] = middle(c), all = [];
    S.at.forEach((a, q) => a.forEach((v, j) => { if (v !== WAIT && cell(cfg, q, v) === c) all.push(q * 8 + j); }));
    const n = all.length, k = all.indexOf(p * 8 + i), wide = n < 2 ? 1 : n < 5 ? 2 : n < 10 ? 3 : 4, rows = Math.ceil(n / wide), gap = [0, 24, 17, 13][wide - 1], size = [1.12, 0.74, 0.55, 0.42][wide - 1];
    return [x + (k % wide - (wide - 1) / 2) * gap, y + (Math.floor(k / wide) - (rows - 1) / 2) * gap, size];
  }
  // A turned wooden piece shaped like a beehive, as on old sets.
  const tint = (p) => COLORS[side(cfg, p)], ink = (p) => (DARK.includes(side(cfg, p)) ? '#1b1020' : '#fff');
  const piece = (p, i) => { const body = 'M-17 9C-17 1-13-4-12-11C-11-22-7-28 0-28S11-22 12-11C13-4 17 1 17 9A17 8 0 0 1-17 9Z'; return `<g class="token" data-p="${p}" data-i="${i}"><circle class="touch" cy="-4" r="27"/><ellipse cx="4" cy="13" rx="19" ry="8" fill="#1b0c08" opacity=".45"/><path class="halo" d="${body}"/>
    <path d="${body}" fill="${tint(p)}" stroke="#2a0f0a" stroke-width="1.8"/><path d="${body}" fill="url(#lac-side)"/><path d="M-16.500 5A17 7.500 0 0 0 16.500 5M-11-15A11.500 4 0 0 0 11-15" fill="none" stroke="#ffe08a" stroke-width="2"/><text y="4" fill="${ink(p)}">${p + 1}</text></g>`; };
  function drawBoard() {
    $('board').setAttribute('viewBox', '0 0 1000 1000');
    $('board').innerHTML = '<defs><linearGradient id="lac-side"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".3" stop-color="#fff" stop-opacity=".2"/><stop offset=".6" stop-color="#200008" stop-opacity=".15"/><stop offset="1" stop-color="#200008" stop-opacity=".6"/></linearGradient></defs><image id="cloth" href="board.webp" width="1000" height="1000"/><g id="homes"></g><g id="marks"></g><g id="tokens"></g>';
  }
  const place = (e, [x, y, k]) => e.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(3)})`);
  const token = (p, i) => $('tokens').querySelector(`[data-p="${p}"][data-i="${i}"]`);
  let set = '';
  function tokens() {
    if (!$('tokens') || !S) return;
    const now = `${S.at.length}/${cfg.pieces}`, us = own(cfg, S.turn);
    if (set !== now) { set = now; $('tokens').innerHTML = S.at.map((a, p) => a.map((_, i) => piece(p, i)).join('')).join(''); }
    // Online the cloth is turned with the pieces. Each player has a coloured ring on the mat for the pieces still to come on.
    $('cloth').setAttribute('transform', `rotate(${view() * 90} 500 500)`);
    $('homes').innerHTML = S.at.map((_, p) => { const [x, y] = turnBy(780, 780, seat(p)); return `<g transform="translate(${x} ${y})"><circle r="152" fill="${tint(p)}" fill-opacity=".3" stroke="${tint(p)}" stroke-width="10"/><circle r="143" fill="none" stroke="#fff6e0" stroke-width="3" stroke-dasharray="11 7"/></g>`; }).join('');
    const can = ready() && mine() && S.need ? choices(cfg, S) : [], order = [];
    S.at.forEach((a, p) => a.forEach((at, i) => {
      const e = token(p, i), at2 = spot(p, i), pick = p === us && can.find((c) => c.from === at); place(e, at2); order.push([at2[1], e]);
      e.classList.toggle('now', !!pick);
      if (pick) { e.dataset.go = pick.i; e.setAttribute('role', 'button'); e.setAttribute('tabindex', i === pick.i ? 0 : -1); e.setAttribute('aria-label', fill(words().pieceName, { x: colour(p), i: i + 1 })); } else { delete e.dataset.go; for (const k of ['role', 'tabindex', 'aria-label']) e.removeAttribute(k); }
    }));
    // Nearer pieces are drawn over those behind them. Moving an element would drop the keyboard's place, so only when out of order.
    const want = order.sort((a, b) => a[0] - b[0]).map((o) => o[1]); if (want.some((e, i) => $('tokens').children[i] !== e)) $('tokens').append(...want);
    // If two pieces could reach a square, or one that could move stands there, the player has to press the piece, so the square itself can't be pressed.
    const shared = (c) => c.to !== HOME && can.some((o) => o !== c && [o.to, o.from].some((v) => v !== WAIT && cell(cfg, us, v) === cell(cfg, us, c.to)));
    $('marks').innerHTML = can.map((c) => { const [x, y] = c.to === HOME ? resting(us, c.i) : middle(cell(cfg, us, c.to)); return `<g class="mark"${shared(c) ? '' : ` data-go="${c.i}"`} transform="translate(${x} ${y})"><rect x="-26" y="-26" width="52" height="52" fill="transparent"/><circle r="23" fill="none" stroke="#2a0f0a" stroke-width="8.500"/><circle r="23" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="8 4"/></g>`; }).join('');
    if (can.length && keys) token(us, can[0].i).focus();
  }
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  async function glide(e, from, to, ms, me, hop = 0) {
    const t0 = performance.now(); if (calm.matches || document.hidden) { place(e, to); return me === run; }
    for (;;) {
      const t = Math.min(1, (performance.now() - t0) / ms), k = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      place(e, from.map((v, j) => v + (to[j] - v) * k - (j === 1 ? Math.sin(Math.PI * t) * hop : 0)));
      if (t === 1) return true; await frame(); if (me !== run) return false;
    }
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, calm.matches || document.hidden ? Math.min(ms, 60) : ms));

  // ---- Shells ----
  const shell = (up) => `<img src="shell-${up ? 'up' : 'down'}.webp" alt="" width="48" height="64">`;
  function drawPieces(n) { const up = ups(n); $('pieces').innerHTML = Array.from({ length: SHELLS }, (_, i) => shell(n === null ? i % 2 : i < up)).join(''); }

  // ---- Words on screen ----
  const foe = () => rated.players[1 - net.seat];
  // colour: the name of a set of pieces. called: the name of a player. Partners share a colour, so they are numbered.
  const colour = (q) => words().colors[side(cfg, q)];
  const byColour = (p) => colour(own(cfg, p)) + (teams(cfg) ? ` ${p < 2 ? 1 : 2}` : '');
  const called = (p) => (rated && p !== net.seat ? foe().name : byColour(p));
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
  const tag = (p) => { const w = words(), c = byColour(p); if (rated && p !== net.seat) return `${foe().name} (${foe().rating})`; return isCpu(p) ? fill(w.auto, { x: c }) : (online() ? p === net.seat : cfg.people === 1) ? fill(w.you, { x: c }) : c; };
  const winners = () => ({ x: called(S.won[0]), y: called(S.won[1]) });
  // A throw by its name and what it counts for.
  const thrown = (n) => (words().throws[n] ? `${words().throws[n]} (${n})` : n);
  function tell(last) {
    const w = words(), x = called(last.player), n = thrown(last.n), m = { x, n, b: w.bigs };
    if (last.kind === 'pass') return fill(w.passed, m);
    if (last.kind === 'choose') return fill(w.choose, m);
    let t;
    if (last.kind === 'stay') t = fill(w.stayed, m);
    else if (last.kind === 'stuck') t = fill(S.at[last.own].every((v) => v === WAIT || v === HOME) && S.at[last.own].includes(WAIT) ? w.needBig : w.stuck, m);
    else if (last.won && teams(cfg)) t = fill(w.wonTeam, winners());
    else if (last.won) t = fill(S.done[0] === last.own ? w.won : w.place, m);
    else if (last.hits.length) t = [fill(w.hits, { x, y: rated ? called(last.hits[0][0]) : colour(last.hits[0][0]) }), last.opened ? fill(w.opened, m) : ''].filter(Boolean).join(' ');
    else t = fill(last.to === HOME ? w.homeOne : last.from === WAIT ? w.enters : w.moved, m);
    if (last.freed) t += ' ' + w.freed;
    return last.more ? `${t} ${w.again}` : t;
  }
  function draw() {
    const w = words(), me = ready() && mine(); document.body.classList.toggle('rated', !!rated); document.body.classList.toggle('ended', !!(rated && rated.done)); tick();
    // One line for each set of pieces, with the names of both partners in a team.
    $('players').replaceChildren(...S.at.map((a, p) => { const who = teams(cfg) ? [p, p + 2] : [p], gone = who.filter((q) => online() && link && !here[q]);
      const li = document.createElement('li'), i = document.createElement('i'), names = who.map((q, k) => { const e = document.createElement('span'); e.className = 'nm2' + (gone.length < who.length && gone.includes(q) ? ' away' : ''); e.textContent = (k ? '+ ' : '') + tag(q); return e; }), b = document.createElement('b'), home = a.filter((v) => v === HOME).length, inside = cfg.hit && S.hit[p];
      i.textContent = p + 1; i.style.background = tint(p); i.style.color = ink(p); b.textContent = S.done.includes(p) ? '★' + (S.at.length < 3 ? '' : S.done.indexOf(p) + 1) : `${home}/${cfg.pieces}`;
      li.className = (who.includes(S.turn) && !S.over ? 'now' : '') + (gone.length === who.length ? ' away' : ''); li.setAttribute('aria-label', `${who.map(tag).join(', ')}: ${fill(w.homeCount, { a: home, b: cfg.pieces })}${inside ? ', ' + w.insideOpen : ''}`); li.append(i, ...names, b); if (inside) { const f = document.createElement('span'); f.className = 'in'; f.textContent = '✿'; f.title = w.insideOpen; li.append(f); } return li;
    }));
    let who;
    if (online() && ended) who = ended === 4001 ? w.elsewhere : w.gone;
    else if (online() && !link) who = w.noLink;
    else if (rated && rated.done && !busy && shown === throws.length) who = result(rated.done);
    else if (online() && !begun) who = w.lobby;
    else if (S.over && !busy) who = teams(cfg) ? fill(w.overTeam, winners()) : fill(w.over, { x: called(S.done[0]) });
    else if (online() && !rated && !here[S.turn] && !busy) who = fill(w.away, { x: called(S.turn) });
    else who = fill(mine() && !busy ? w.yourTurn : w.turn, { x: called(S.turn) });
    $('who').textContent = who; 
    const say = S.last ? tell(S.last) : ''; if ($('say').textContent !== say) $('say').textContent = say;
    $('throw').disabled = !me || S.need > 0; $('throw-word').textContent = w.throwShells; $('throw').setAttribute('aria-label', w.throwShells);
    $('stay').hidden = !me || !S.need; $('stay').textContent = w.stay;
    const r = $('room'); let kind = '';
    if (rated) kind = rated.done ? (busy ? '' : 'find') : link && !ended ? 'give' : ''; else if (S.over && !busy && (!online() || (link && !ended))) kind = 'again'; else if (online() && !ended && !begun) kind = 'code'; else if (online() && !ended && link && canSkip && !here[S.turn] && !busy) kind = 'skip';
    r.hidden = !kind; r.dataset.k = kind; r.textContent = { again: w.playAgain, code: w.showCode, skip: w.skip, find: w.find, give: giving ? w.resignSure : w.resign }[kind] || '';
    $('joined').textContent = fill(w.joined, { n: here.length }); $('begin').hidden = !net || net.seat !== 0 || begun; $('begin').disabled = here.length < 2 || !link; $('wait-begin').hidden = !net || net.seat === 0; $('code-ok').textContent = $('begin').hidden ? w.ok : w.fullClose;
  }
  // The way round, drawn once for the How to play part. It needs no words.
  function drawWay() {
    const u = 200 / SIZE, at = ([c, r]) => [(c + 0.5) * u, (r + 0.5) * u], squares = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if ((Math.abs(c - 9) < 2) !== (Math.abs(r - 9) < 2)) squares.push([c, r]);
    const line = (a, b, dx = 0) => `<path d="M${PATH.slice(a, b + 1).map((q) => { const [x, y] = at(q); return `${x + dx} ${y}`; }).join('L')}" marker-end="url(#tip)"/>`;
    $('way').innerHTML = `<defs><marker id="tip" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5 0 10Z" fill="#d8291f"/></marker></defs><rect x="${8 * u}" y="${8 * u}" width="${3 * u}" height="${3 * u}" rx="3" fill="#f2c14e"/>` + squares.map(([c, r]) => `<rect x="${c * u + 0.6}" y="${r * u + 0.6}" width="${u - 1.2}" height="${u - 1.2}" rx="1.500" fill="${CROSSED.includes(r * SIZE + c) ? '#6f8fd0' : '#fbe6bd'}"/>`).join('') + `<g fill="none" stroke="#d8291f" stroke-width="2.500" stroke-linejoin="round" stroke-linecap="round">${line(0, 7, -2)}${[8, 24, 41, 58, 75].map((v, i, a) => (i ? line(a[i - 1], v) : '')).join('')}${line(75, HOME, 2)}</g>`;
  }
  function drawWords() {
    const w = words();
    document.documentElement.lang = lang; document.querySelectorAll('.lang').forEach((e) => { e.value = lang; e.setAttribute('aria-label', w.lang); });
    document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = w[e.dataset.t]; });
    $('rules').replaceChildren(...[...w.rules, ...(PLAYERS ? [w.ruleAnyone] : [])].map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('way').setAttribute('aria-label', w.pathText); $('way-text').textContent = w.pathText;
    $('board').setAttribute('aria-label', w.boardName); $('code-in').setAttribute('aria-label', w.code);
    document.querySelectorAll('[data-d]').forEach((e) => e.setAttribute('aria-label', `${w[e.dataset.n]}: ${e.dataset.d > 0 ? w.more : w.fewer}`));
    if (people) people.words(); drawDialog(); drawFull();
  }

  // ---- Playing ----
  // Shows any throws and moves the board hasn't caught up with, then lets a computer player go if it's their turn.
  async function pump() {
    if (busy) return;
    if (shown < throws.length) {
      const me = run, n = throws[shown], p = own(cfg, S.turn), quick = !mine(), picked = isPick(n), was = S.need; busy = true; draw(); tokens();
      if (n && !picked) {
        $('pieces').classList.add('rolling'); await sleep(quick ? 450 : 650); if (me !== run) return; $('pieces').classList.remove('rolling');
        pieces = n; drawPieces(n); $('say').textContent = fill(words().threw, { x: called(S.turn), n: thrown(n) }); await sleep(quick ? 450 : 300); if (me !== run) return;
      }
      const past = copy(S); step(cfg, past, n); const last = past.last;
      if (last.kind === 'move') {
        // A long move goes faster, so that a 30 doesn't take longer than a few steps.
        const e = token(p, last.i), steps = last.from === WAIT ? 1 : last.n, pace = Math.min(quick ? 150 : 190, 1700 / steps); let from = spot(p, last.i); $('tokens').append(e);
        for (let k = 1; k <= steps; k++) {
          const at = last.from === WAIT ? 0 : last.from + k, to = at === HOME ? resting(p, last.i) : [...middle(cell(cfg, p, at)), 1.12];
          if (!(await glide(e, from, to, last.from === WAIT ? 320 : pace, me, steps > 10 ? 6 : 14))) return; from = to;
        }
        if (last.hits.length) { await sleep(120); if (me !== run) return; const back = last.hits.map(([q, j]) => glide(token(q, j), spot(q, j), base(cfg) === WAIT ? waiting(q, j) : [...middle(cell(cfg, q, 0)), 0.74], 620, me, 60)); if ((await Promise.all(back)).includes(false)) return; }
      }
      if (me !== run) return;
      S = past; shown++; busy = false; draw(); tokens(); watchAway();
      if (mine() && !S.over && keys && !S.need && shown === throws.length && !$('throw').disabled) $('throw').focus();
      timer = setTimeout(pump, shown < throws.length ? (was ? 250 : 150) : isCpu(S.turn) ? 550 : 0); return;
    }
    draw(); tokens(); if (ready() && isCpu(S.turn)) { throws.push(S.need ? 40 + think(cfg, S, cfg.level - 1, random) : toss(random)); save(); pump(); }
  }
  // Sends or plays one throw or one choice.
  function act(m) {
    if (online()) { sent = true; room.send({ t: 'move', round: net.round, n: throws.length, m }); draw(); tokens(); return; }
    throws.push(m === 'throw' ? toss(random) : m); save(); pump();
  }
  $('throw').addEventListener('click', () => { if (ready() && mine() && !S.need) act('throw'); });
  const choose = (t) => { const e = t.closest('[data-go]'); if (e && ready() && mine() && S.need) act(40 + Number(e.dataset.go)); };
  $('stay').addEventListener('click', () => { if (ready() && mine() && S.need) act(STAY); });
  // The squares are small on a phone, so a press goes to the nearest piece or marked square, if one is close.
  $('board').addEventListener('click', (e) => {
    if (!e.detail) { choose(e.target); return; }
    let best = null, near = Infinity;
    for (const t of $('board').querySelectorAll('[data-go]')) { const q = (t.querySelector('.touch') || t.firstElementChild).getBoundingClientRect(), d = Math.hypot(e.clientX - q.x - q.width / 2, e.clientY - q.y - q.height / 2); if (d < near && d < 30 + q.width / 4) { near = d; best = t; } }
    if (best) choose(best);
  });
  $('board').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(e.target); } });
  // Someone playing by keyboard is taken to the next thing to press.
  addEventListener('keydown', () => { keys = true; }, true); addEventListener('pointerdown', () => { keys = false; }, true);
  function begin(c) { cfg = c; rules = 9; throws = []; catchUp(); drawPieces(null); save(); draw(); pump(); }

  // ---- Online ----
  // If the player whose turn it is has been away for a while, the others may go on without them.
  function watchAway() { clearTimeout(awayTimer); canSkip = false; if (online() && begun && !S.over && !here[S.turn]) awayTimer = setTimeout(() => { canSkip = true; draw(); }, 12000); }
  const room = Online(ONLINE_SERVICE, 'pachisu', {
    message(d) {
      if (d.t === 'state') {
        const fresh = !net, same = net && net.round === d.round && begun && d.moves.length >= throws.length && throws.every((v, i) => v === d.moves[i]);
        cfg = cleanCfg({ ...cfg, ...d.settings, mode: 'o', players: d.begun ? d.settings.players : Math.max(2, d.here.length) });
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
        if (!begun) { cfg = cleanCfg({ ...cfg, players: Math.max(2, here.length) }); catchUp(); } } else if (d.t === 'move' && d.round === net.round && d.n === throws.length) { throws.push(d.m); sent = false; giving = 0; if (rated) due = Date.now() + d.left; }
      save(); draw(); tokens(); watchAway(); pump();
    },
    lost() { link = false; sent = false; draw(); tokens(); },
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
  const chosenRules = () => ({ pieces: Number(chosen('pieces')), teams: chosen('teams') === 'yes', enter: chosen('enter'), hit: $('dlg').querySelector('[name=hit]').checked });
  const people = PLAYERS && Players(ONLINE_SERVICE, 'pachisu', {
    lang: () => lang, settings: chosenRules, canMake: () => !locked(), needFull: openFull,
    describe: (s) => { const w = words(); return [w[s.pieces === 8 ? 'eight' : 'fourP'], w[s.enter === 'home' ? 'enterHome' : 'enterBig'], s.hit ? w.mustHit : ''].filter(Boolean).join('; '); },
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
  let pick = { people: 1, cpus: 1 };
  const chosen = (name) => document.querySelector(`[name=${name}]:checked`).value;
  function drawDialog() {
    const w = words(), far = chosen('mode') === 'o', any = chosen('mode') === 'a', join = far && chosen('how') === 'join';
    $('count-box').hidden = far || any; $('how-box').hidden = !far; $('code-box').hidden = !join; $('level-box').hidden = far || any || !pick.cpus; $('rule-box').hidden = join; $('enter-say').textContent = fill(w[chosen('enter') === 'home' ? 'homeSay' : 'bigSay'], { b: w.bigs }); $('team-box').hidden = any || (!far && pick.people + pick.cpus < 4);
    $('people').textContent = pick.people; $('cpus').textContent = pick.cpus;
    document.querySelectorAll('[data-d]').forEach((b) => { const v = { ...pick }; v[b.dataset.n] += Number(b.dataset.d); b.disabled = v.people < 1 || v.cpus < 0 || v.people > 4 || v.cpus > 3 || (v.people + v.cpus > 4 && b.dataset.n === 'cpus') || (v.people === 1 && v.cpus === 0 && b.dataset.n === 'cpus'); });
    // The parts that come with the full game carry a lock until it is owned.
    for (const q of ['[name=how][value=new]', '[name=level][value="3"]']) document.querySelector(q).parentElement.classList.toggle('locked', locked());
    const need = needs(); if (need) $('note').textContent = w[need]; else if ([w.needHard, w.needOnline].includes($('note').textContent)) $('note').textContent = '';
    $('go').textContent = need ? w.fullUnlock : join ? w.join : far ? w.getCode : any ? w.find : w.start;
  }
  const locked = () => !full.open;
  const needs = () => { if (!locked()) return ''; const m = chosen('mode'); return m === 'o' ? (chosen('how') === 'new' ? 'needOnline' : '') : m !== 'a' && pick.cpus && chosen('level') === '3' ? 'needHard' : ''; };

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
    pick[b.dataset.n] += Number(b.dataset.d); pick.cpus = Math.min(pick.cpus, 4 - pick.people); if (pick.people + pick.cpus < 2) pick.cpus = 1; drawDialog();
  }));
  function openNew() {
    pick = { people: cfg.people, cpus: cfg.cpus };
    document.querySelector(`[name=mode][value=${rated ? 'a' : cfg.mode}]`).checked = true; for (const [k, v] of Object.entries({ level: cfg.level, enter: cfg.enter, pieces: rules < 8 || cfg.pieces === 8 ? 8 : 4 })) document.querySelector(`[name=${k}][value="${v}"]`).checked = true; document.querySelector(`[name=teams][value=${cfg.teams ? 'yes' : 'no'}]`).checked = true; document.querySelector('[name=hit]').checked = rules < 9 || cfg.hit;
    wait(false); drawDialog(); $('dlg').showModal(); $('go').focus({ preventScroll: true }); $('dlg').scrollTop = 0;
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
    leaveRoom(); $('dlg').close(); scrollTo(0, 0); begin(cleanCfg({ mode: 'l', ...pick, level: Number(chosen('level')), ...chosenRules() }));
  });
  document.querySelectorAll('.lang').forEach((e) => languageList(e, (l) => { lang = l; save(); drawWords(); draw(); tokens(); }));

  // The Android app's back button: close a box first, then the app.
  window.vedyaBack = () => { const open = [...document.querySelectorAll('dialog[open]')].pop(); if (open) { open.close(); return true; } return false; };

  load(); drawBoard(); drawWay(); $('mode-box').hidden = !ONLINE_SERVICE; $('any').hidden = !PLAYERS; catchUp(); drawPieces(pieces); drawWords(); draw(); tokens();
  if (net) room.start({ code: net.code, key: net.seatKey || key, resume: true });
  if (known) pump(); else openNew();
  full.check();
})();

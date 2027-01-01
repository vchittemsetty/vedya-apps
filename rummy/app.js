// 13 card rummy screens. Rules and computer players live in engine.js, words in text.js.
(() => {
  const { PASS, DRAW, TAKE, FOLD, THROW, SHOW, DROP, LATE, joker, suit, rank, isWild, wildRank, group, solve, arrange, inOrder, clean, newSeed, goodSeed, legal, replay, view, think } = Rummy;
  const KEY = 'rummy-v1', $ = (id) => document.getElementById(id), MOST = Rummy.MOST;
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUITS = ['♠', '♥', '♣', '♦'];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // ---- State ----
  // V is what this player may see: worked out here in a game against the computer, sent by the room online.
  // lay is how the player has laid out their own cards: a list of groups. The room never needs it.
  let lang = deviceLanguage();
  let cfg, seed = null, moves = [], V = null, lay = [], laid = '', picked = new Set(), seen = -1, known = false, timer = 0, sure = 0, hint = '', cw = 0, shape = '';
  // Online: which room this device is in, plus what is true right now.
  let key = '', net = null, link = false, here = [], begun = false, sent = false, ended = 0, awayTimer = 0, canSkip = false;
  // A rated game against anyone also has names, a clock and a result.
  let rated = null, due = 0, giving = 0, seatKey = '';
  // The switch in service.js. Off, or missing: no logins, and nothing about other players is shown or sent.
  const PLAYERS = !!ONLINE_SERVICE && typeof ONLINE_PLAYERS !== 'undefined' && ONLINE_PLAYERS === true;

  const whole = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d);
  function cleanCfg(c) {
    c = c && typeof c === 'object' ? c : {};
    const mode = c.mode === 'o' ? 'o' : 'l', cpus = whole(c.cpus, 1, MOST - 1, 2);
    return { mode, cpus, level: whole(c.level, 1, 3, 2), ...clean({ ...c, players: mode === 'o' ? c.players : cpus + 1 }) };
  }
  cfg = cleanCfg();
  function load() {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged or blocked: start fresh */ }
    if (!d || typeof d !== 'object') return;
    known = true; cfg = cleanCfg(d.cfg); if (Object.keys(LANGUAGES).includes(d.lang)) lang = d.lang;
    if (/^[0-9a-f]{32}$/.test(d.key)) key = d.key;
    const o = d.net;
    if (cfg.mode === 'o') {
      if (ONLINE_SERVICE && o && (key || o.seatKey) && /^[A-Z]{5}$/.test(o.code) && (PLAYERS || !o.seatKey) && Number.isInteger(o.seat) && o.seat >= 0 && o.seat < MOST && Number.isInteger(o.round)) net = { code: o.code, seat: o.seat, round: o.round, ...(/^[0-9a-f]{32}$/.test(o.seatKey) ? { seatKey: o.seatKey } : {}) };
      else cfg = cleanCfg();
    }
    if (goodSeed(d.seed)) { seed = d.seed; moves = Array.isArray(d.moves) ? d.moves : []; }
    if (Array.isArray(d.lay) && d.lay.every((g) => Array.isArray(g) && g.every(Number.isInteger))) { lay = d.lay; laid = String(d.laid); }
    seen = Number.isInteger(d.seen) ? d.seen : -1;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ cfg, seed: online() ? null : seed, moves: online() ? [] : moves, lang, key, net, lay, laid, seen })); } catch { /* keep playing without saving */ } }

  const words = () => TEXT[lang];
  const fill = (text, marks) => text.replace(/\{(\w)\}/g, (_, k) => marks[k]);
  const random = (n) => { const max = 256 - (256 % n), b = new Uint8Array(1); do crypto.getRandomValues(b); while (b[0] >= max); return b[0] % n; };
  const online = () => cfg.mode === 'o';
  const open = () => !!V && !V.over && !(rated && rated.done) && (!online() || (link && begun && !ended));
  const mine = () => open() && V.turn === V.me && !V.out[V.me] && !sent;

  // Works out the game on this device again from its seed and moves.
  function work() { const s = replay(cfg, seed, moves); moves.length = Math.min(moves.length, s.n); V = view(cfg, s, 0); sync(); }

  // Keeps the player's own layout, taking out cards that have gone and adding the new one at the end.
  function sync() {
    if (!V) return; const deal = `${online() ? net.code + net.round : seed.join()}/${V.deal}`;
    if (laid !== deal) { laid = deal; cw = 0; picked.clear(); const by = [[], [], [], [], []]; for (const c of [...V.hand].sort((a, b) => a % 53 - b % 53)) by[joker(c) ? 4 : suit(c)].push(c); lay = by; }
    const have = new Set(V.hand); lay = lay.map((g) => g.filter((c) => have.delete(c))).filter((g) => g.length);
    if (have.size) lay.push([...have]);
    for (const c of picked) if (!V.hand.includes(c)) picked.delete(c);
  }

  // ---- Cards ----
  const name = (c) => (joker(c) ? words().joker : fill(words().cardName, { r: RANKS[rank(c)], s: words().suits[suit(c)] }));
  const short = (c) => (joker(c) ? words().joker : RANKS[rank(c)] + SUITS[suit(c)] + '\uFE0E');
  const use = (id, cls) => `<svg class="${cls}" aria-hidden="true"><use href="#s${id}"/></svg>`;
  function card(c, w, tag = 'span') {
    const e = document.createElement(tag), wild = isWild(c, w); e.className = `card${joker(c) ? ' jk' : suit(c) % 2 ? ' red' : ''}${wild ? ' wild' : ''}`;
    e.innerHTML = joker(c) ? `${use(4, 's')}<em>JOKER</em>${use(4, 'l')}` : `<b>${RANKS[rank(c)]}</b>${use(suit(c), 's')}${use(suit(c), 'l')}${wild ? use(4, 'w') : ''}`;
    const said = name(c) + (wild && !joker(c) ? `, ${words().wildName}` : ''); if (tag === 'button') { e.type = 'button'; e.dataset.c = c; e.setAttribute('aria-label', said); } else { e.setAttribute('role', 'img'); e.setAttribute('aria-label', said); }
    return e;
  }
  const blank = (cls) => { const e = document.createElement('span'); e.className = 'card ' + cls; return e; };
  function sortOf(ids) { const w = words(), g = group(ids, V.w); return g === 'set' ? (ids.length > 3 ? w.set4 : w.set) : g ? w[g] : ''; }

  function drawHand() {
    const at = document.activeElement && document.activeElement.dataset.c, me = mine();
    $('hand').replaceChildren(...lay.map((ids, i) => {
      const box = document.createElement('div'), row = document.createElement('div'), tag = document.createElement('small'), what = sortOf(ids);
      box.className = 'grp' + (what ? ' good' : ''); box.dataset.g = i; tag.textContent = what;
      row.append(...ids.map((c) => { const e = card(c, V.w, 'button'); e.setAttribute('aria-pressed', picked.has(c)); if (picked.has(c)) e.classList.add('on'); if (me && c === V.got) e.classList.add('new'); return e; }));
      box.append(row, tag); return box;
    }));
    if (at) $('hand').querySelector(`[data-c="${at}"]`)?.focus({ preventScroll: true });
  }
  // As big as the room allows. Within a deal the cards only get smaller, so they don't jump about.
  function fit() {
    const h = $('hand'), now = h.clientWidth + 'x' + h.clientHeight; if (!h.clientHeight) return; if (shape !== now) { shape = now; cw = 0; }
    const roomy = innerWidth >= 680 && innerHeight > 500, most = roomy ? 112 : 72; if (!cw) { cw = most; h.classList.remove('tight'); }
    for (;; cw -= 2) {
      h.style.setProperty('--cw', cw + 'px'); if (h.scrollHeight <= h.clientHeight && h.scrollWidth <= h.clientWidth) break;
      // Long group names can keep two groups from sharing a row. Before the cards get tiny, make the names smaller and try again.
      if (cw <= 46 && !h.classList.contains('tight')) { h.classList.add('tight'); cw = most + 2; } else if (cw <= 34) break;
    }
  }
  addEventListener('resize', () => { if (V) fit(); });

  // ---- Words on screen ----
  const foe = () => rated.players[1 - net.seat];
  const called = (p) => { const w = words(); if (V ? p === V.me : online() && p === net.seat) return w.me; if (rated) return foe().name; return online() ? fill(w.seat, { n: p + 1 }) : fill(w.pc, { n: p }); };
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
  function news() {
    const w = words(), l = V.last; if (!l) return ''; const m = { x: called(l.p), n: l.n, c: l.card >= 0 ? short(l.card) : '' };
    return fill({ deal: w.dealt, draw: w.drew, take: w.took, throw: w.threw, fold: w.folded, pass: w.passed, show: w.wonShow }[l.k], m);
  }
  function draw() {
    const w = words(), me = mine(), need = V && V.need; document.body.classList.toggle('rated', !!rated); document.body.classList.toggle('ended', !!(rated && rated.done)); tick();
    const seats = V ? V.players : online() ? Math.max(2, here.length) : cfg.players;
    $('players').replaceChildren(...Array.from({ length: seats }, (_, p) => {
      const li = document.createElement('li'), i = document.createElement('i'), n = document.createElement('span'), b = document.createElement('b'), down = V && (V.down[p] || V.out[p]);
      i.textContent = online() ? p + 1 : p; n.className = 'nm2'; n.textContent = called(p) + (rated && p !== net.seat ? ` (${foe().rating})` : '');
      b.textContent = V && cfg.limit ? V.scores[p] : '';
      li.className = (V && V.turn === p && !V.over ? 'now' : '') + (online() && link && !here[p] ? ' away' : '') + (down ? ' down' : '') + (p === (V ? V.me : online() ? net && net.seat : 0) ? ' me' : ''); li.setAttribute('aria-label', [called(p), cfg.limit && V ? fill(w.pts, { n: V.scores[p] }) : '', down ? (V.out[p] ? w.outNow : w.dropped) : ''].filter(Boolean).join(', ')); li.append(i, n, b);
      if (down) { const s = document.createElement('small'); s.textContent = V.out[p] ? w.outNow : w.dropped; li.append(s); } return li;
    }));
    $('players').classList.toggle('many', seats > 3);
    // The table
    const can = me && need === 'draw', stock = $('stock'), pile = $('pile');
    stock.querySelector('.pic').replaceChildren(blank(V && V.stock ? 'back' : 'none')); pile.querySelector('.pic').replaceChildren(V && V.pile.length ? card(V.pile.at(-1), V.w) : blank('none')); $('wild').querySelector('.pic').replaceChildren(V ? card(V.wild, V.w) : blank('none'));
    stock.disabled = !can; stock.classList.toggle('can', can); pile.disabled = !(can && V.canTake); pile.classList.toggle('can', can && V.canTake);
    stock.setAttribute('aria-label', w.closed + (V ? `, ${fill(w.cardCount, { n: V.stock })}` : '')); pile.setAttribute('aria-label', w.open + (V && V.pile.length ? `, ${name(V.pile.at(-1))}` : ''));
    if (V) drawHand(); else $('hand').replaceChildren();
    // Buttons
    const toThrow = me && need === 'throw'; $('arrange').hidden = $('group').hidden = !V || !V.hand.length || V.over; $('group').disabled = picked.size < 1;
    $('throw').hidden = $('show').hidden = !toThrow; $('fold').hidden = !can; $('fold').textContent = can && sure ? fill(w.foldSure, { n: V.drew[V.me] ? LATE : DROP }) : w.fold;
    let who;
    if (online() && ended) who = ended === 4001 ? w.elsewhere : w.gone;
    else if (online() && !link) who = w.noLink;
    else if (rated && rated.done) who = result(rated.done);
    else if (online() && !begun) who = w.lobby;
    else if (!V) who = '';
    else if (V.over) who = V.order[0] === V.me ? w.win : fill(w.over, { x: called(V.order[0]) });
    else if (online() && !rated && !here[V.turn]) who = fill(w.away, { x: called(V.turn) });
    else who = V.turn === V.me ? w.yourTurn : fill(w.turn, { x: called(V.turn) });
    $('who').textContent = who;
    const say = !V ? '' : hint || (rated && rated.done ? '' : V.out[V.me] && !V.over ? w.youOut : me ? (need === 'draw' ? `${V.last && V.last.p !== V.me ? news() + ' ' : ''}${w.drawSay}` : w.throwSay) : news()); if ($('say').textContent !== say) $('say').textContent = say;
    const r = $('room'); let kind = '';
    if (rated) kind = rated.done ? 'find' : link && !ended ? 'give' : ''; else if (V && (V.over || (!online() && V.out[V.me])) && (!online() || (link && !ended))) kind = 'again'; else if (online() && !ended && !begun) kind = 'code'; else if (online() && !ended && link && V && canSkip && !here[V.turn]) kind = 'skip';
    r.hidden = !kind; r.dataset.k = kind; r.textContent = { again: w.playAgain, code: w.showCode, skip: w.skip, find: w.find, give: giving ? w.resignSure : w.resign }[kind] || '';
    $('joined').textContent = fill(w.joined, { n: here.length }); $('begin').hidden = !net || net.seat !== 0 || begun; $('begin').disabled = here.length < 2 || !link; $('wait-begin').hidden = !net || net.seat === 0; $('code-ok').textContent = $('begin').hidden ? w.ok : w.fullClose;
    if (V) fit();
    if ($('deal-dlg').open) drawDeal();
  }
  function drawWords() {
    const w = words();
    document.documentElement.lang = lang; document.querySelectorAll('.lang').forEach((e) => { e.value = lang; e.setAttribute('aria-label', w.lang); });
    document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = w[e.dataset.t]; });
    $('rules').replaceChildren(...[...w.rules, ...(PLAYERS ? [w.ruleAnyone] : [])].map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('hand').setAttribute('aria-label', w.boardName); $('code-in').setAttribute('aria-label', w.code);
    document.querySelectorAll('.to').forEach((e) => { e.textContent = fill(w.to, { n: e.previousElementSibling.value }); });
    document.querySelectorAll('[data-d]').forEach((e) => e.setAttribute('aria-label', `${w[e.dataset.n]}: ${e.dataset.d > 0 ? w.more : w.fewer}`));
    if (people) people.words(); drawDialog(); drawFull();
  }

  // ---- The end of a deal ----
  function drawDeal() {
    const w = words(), r = V.result; if (!r) return;
    $('et').textContent = V.over && cfg.limit ? (V.order[0] === V.me ? w.win : fill(w.over, { x: called(V.order[0]) })) : fill(r.how === 'show' ? w.wonShow : w.wonDrop, { x: called(r.won) });
    $('deal-rate').textContent = V.over && rated ? (rated.done ? result(rated.done) : w.counting) : '';
    const rows = r.hands.map((h, p) => [h, p]).filter(([h]) => h).sort((a, b) => a[0].pts - b[0].pts || (b[1] === r.won) - (a[1] === r.won));
    $('deal-list').replaceChildren(...rows.map(([h, p]) => {
      const li = document.createElement('li'), top = document.createElement('p'), cards = document.createElement('div'); if (p === r.won) li.className = 'won'; cards.className = 'laid';
      for (const t of [called(p) + (rated && p !== net.seat ? ` (${foe().rating})` : ''), h.folded ? w.dropped : '', fill(w.pts, { n: h.pts }), cfg.limit ? fill(w.total, { n: V.scores[p] }) + (V.out[p] ? `, ${w.outNow}` : '') : ''].filter(Boolean)) { const s = document.createElement('span'); s.textContent = t; top.append(s); }
      for (const [g, loose] of [...h.groups.map((g) => [g]), ...(h.loose.length ? [[h.loose, true]] : [])]) { const d = document.createElement('div'); if (loose) d.className = 'loose'; d.append(...g.map((c) => card(c, wildRank(r.wild)))); cards.append(d); }
      li.append(top); if (cards.children.length) li.append(cards); return li;
    }));
    $('deal-ok').textContent = !V.over ? w.nextDeal : rated ? w.find : w.playAgain; $('deal-no').hidden = !V.over;
  }
  function showDeal() {
    if (!V || !V.result || V.result.deal <= seen || $('deal-dlg').open) return;
    seen = V.result.deal; save(); drawDeal(); $('deal-dlg').showModal(); $('et').focus(); $('deal-dlg').scrollTop = 0;
  }
  $('deal-ok').addEventListener('click', () => { const over = V && V.over; $('deal-dlg').close(); if (over) playMore(); });
  $('deal-no').addEventListener('click', () => $('deal-dlg').close());
  $('deal-dlg').addEventListener('close', () => run());

  // ---- Playing ----
  // Shows a card on its way from one place to another. The real card is already where it belongs.
  function fly(from, to, face) {
    if (calm.matches || document.hidden || !from || !to || !to.width) return;
    const e = face >= 0 ? card(face, V.w) : blank('back'); e.classList.add('fly'); e.setAttribute('aria-hidden', 'true'); e.style.setProperty('--cw', from.width + 'px'); e.style.left = from.x + 'px'; e.style.top = from.y + 'px'; document.body.append(e);
    e.animate([{ transform: 'none' }, { transform: `translate(${to.x - from.x + (to.width - from.width) / 2}px, ${to.y - from.y + (to.height - from.height) / 2}px) scale(${Math.min(1.3, to.width / from.width)})`, opacity: 0.85 }], { duration: 300, easing: 'ease-out' }).onfinish = () => e.remove();
  }
  const rect = (e) => e && e.getBoundingClientRect(), pic = (id) => rect($(id).querySelector('.card'));
  // Runs change(), which brings in the next view, and shows what happened.
  function turn(change) {
    const was = V, own = new Map([...$('hand').querySelectorAll('.card')].map((e) => [Number(e.dataset.c), rect(e)])); hint = ''; sure = 0; sent = false; change(); draw();
    const l = V && V.last; if (!was || !l || V.n !== was.n + 1 || V.deal !== was.deal) return; const me = l.p === V.me, seat = rect($('players').children[l.p]);
    if (l.k === 'draw' || l.k === 'take') fly(pic(l.k === 'draw' ? 'stock' : 'pile'), me ? rect($('hand').querySelector(`[data-c="${V.got}"]`)) : seat, l.k === 'take' ? l.card : me ? V.got : -1);
    else if (l.k === 'throw' || l.k === 'pass') fly(me ? own.get(l.card) : seat, pic('pile'), l.card);
  }
  // Lets a computer player go if it is their turn.
  function run() {
    clearTimeout(timer); if (online() || !V) return; showDeal();
    if ($('deal-dlg').open || V.over || V.turn === V.me) return;
    timer = setTimeout(() => { const s = replay(cfg, seed, moves), m = think(view(cfg, s, s.turn), cfg.level - 1, random); turn(() => { moves.push(legal(s, m) ? m : PASS); work(); }); save(); run(); }, calm.matches ? 60 : V.need === 'draw' ? 750 : 550);
  }
  function act(m) {
    if (!mine()) return; picked.clear();
    if (online()) { sent = true; room.send({ t: 'move', round: net.round, n: V.n, m }); draw(); return; }
    turn(() => { moves.push(m); work(); }); save(); run();
  }
  const tell = (text) => { hint = text; draw(); };
  const one = () => (picked.size === 1 ? [...picked][0] : -1);
  function toss(c) {
    if (!mine() || V.need !== 'throw') return; if (c < 0) { tell(words().pickOne); return; }
    if (V.from === 'pile' && c === V.got) { tell(words().noReturn); return; } act(THROW + c);
  }
  $('stock').addEventListener('click', () => { if (mine() && V.need === 'draw') act(DRAW); });
  $('pile').addEventListener('click', () => { if (mine() && V.need === 'draw' && V.canTake) act(TAKE); });
  $('throw').addEventListener('click', () => toss(one()));
  $('show').addEventListener('click', () => {
    if (!mine() || V.need !== 'throw') return; const c = one(); if (c < 0) { tell(words().pickOne); return; }
    const s = solve(V.hand.filter((x) => x !== c), V.w); if (s.full) act(SHOW + c); else tell(words()[{ pure: 'noPure', second: 'noSecond', loose: 'notAll' }[s.why]]);
  });
  $('fold').addEventListener('click', () => { if (!mine() || V.need !== 'draw') return; if (sure) { sure = 0; act(FOLD); return; } sure = 1; setTimeout(() => { if (sure) { sure = 0; draw(); } }, 4000); draw(); });
  $('arrange').addEventListener('click', () => { lay = arrange(V.hand, V.w); picked.clear(); hint = ''; cw = 0; save(); draw(); });
  $('group').addEventListener('click', () => { const g = V.hand.filter((c) => picked.has(c)); if (!g.length) return; lay = [...lay.map((x) => x.filter((c) => !picked.has(c))).filter((x) => x.length), inOrder(g, V.w)]; picked.clear(); hint = ''; save(); draw(); });

  // A tap picks a card. Dragging moves it into another group, to an empty spot, or onto the open pile.
  let drag = null;
  $('hand').addEventListener('pointerdown', (e) => { const t = e.target.closest('.card'); if (!t || e.button) return; drag = { t, c: Number(t.dataset.c), x: e.clientX, y: e.clientY, on: false, id: e.pointerId }; });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) { if (Math.hypot(dx, dy) < 9) return; if (!drag.t.isConnected) { drag = null; return; } drag.on = true; drag.t.classList.add('drag'); $('hand').style.overflow = 'visible'; }
    drag.t.style.transform = `translate(${dx}px, ${dy}px) scale(1.05)`; $('pile').classList.toggle('over', over(e) === 'pile');
  });
  const over = (e) => { const t = document.elementFromPoint(e.clientX, e.clientY); return t && t.closest('#pile') ? 'pile' : t && t.closest('.grp') || (t && t.closest('#hand') ? 'new' : null); };
  const drop = () => { $('hand').style.overflow = ''; $('pile').classList.remove('over'); drag = null; };
  addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return; const { c, on } = drag, to = on ? over(e) : null; if (!on) { drag = null; return; }
    const cards = to && to !== 'pile' && to !== 'new' ? [...to.querySelectorAll('.card')].filter((x) => Number(x.dataset.c) !== c) : [], next = cards.find((x) => { const r = rect(x); return e.clientX < r.x + r.width * 0.3; }), g = cards.length ? Number(to.dataset.g) : -1; drop(); moved = true; setTimeout(() => { moved = false; }, 0);
    if (!V || !V.hand.includes(c)) { draw(); return; }
    if (to === 'pile') { if (mine() && V.need === 'throw') toss(c); else draw(); return; }
    if (to) { const l = lay.map((x) => x.filter((y) => y !== c)); if (g >= 0) l[g].splice(next ? l[g].indexOf(Number(next.dataset.c)) : l[g].length, 0, c); else l.push([c]); lay = l.filter((x) => x.length); save(); }
    draw();
  });
  addEventListener('pointercancel', () => { if (drag) { drop(); if (V) draw(); } });
  let moved = false;
  $('hand').addEventListener('click', (e) => { const t = e.target.closest('.card'); if (!t || moved || !V) return; const c = Number(t.dataset.c); if (picked.has(c)) picked.delete(c); else picked.add(c); hint = ''; draw(); });

  function begin(c) { cfg = c; seed = newSeed(); moves = []; seen = -1; hint = ''; work(); save(); draw(); run(); }
  function playMore() { if (rated) { openNew(); people.open(); } else if (online()) room.send({ t: 'again', round: net.round }); else begin(cleanCfg({ ...cfg, first: (cfg.first + 1) % cfg.players })); }

  // ---- Online ----
  // If the player whose turn it is has been away for a while, the others may go on without them.
  function watchAway() { clearTimeout(awayTimer); canSkip = false; if (online() && begun && V && !V.over && !here[V.turn]) awayTimer = setTimeout(() => { canSkip = true; draw(); }, 12000); }
  const room = Online(ONLINE_SERVICE, 'rummy', {
    message(d) {
      if (d.t === 'state') {
        const fresh = !net, again = !!net && begun && d.round !== net.round;
        turn(() => {
          cfg = cleanCfg({ ...cfg, ...d.settings, mode: 'o', players: d.begun ? d.settings.players : Math.max(2, d.here.length) });
          net = { code: d.code, seat: d.seat, round: d.round, ...(d.players ? { seatKey: net && net.seatKey || seatKey } : {}) };
          rated = d.players ? { id: d.id, players: d.players, done: d.done } : null; due = d.left ? Date.now() + d.left : 0;
          if (fresh || again) { seen = -1; $('deal-dlg').close(); }
          if (fresh) { seatKey = ''; if (rated) people.met(rated.id, foe().name); }
          link = true; here = d.here; ended = 0; begun = d.begun; V = d.view || null; sync();
        });
        if (fresh) { $('dlg').close(); scrollTo(0, 0); }
        if (begun) $('code-dlg').close(); else if (!$('code-dlg').open) showCode();
      } else if (d.t === 'here') {
        // Whoever began the room may have closed the code box: show it again when somebody joins.
        const joined = d.here.length > here.length; here = d.here;
        if (!begun && joined && net.seat === 0 && !document.querySelector('dialog[open]')) showCode();
        if (!begun) cfg = cleanCfg({ ...cfg, players: Math.max(2, here.length) }); draw(); }
      else if (d.t === 'move' && net && d.round === net.round) { turn(() => { giving = 0; if (rated) due = Date.now() + d.left; V = d.view; sync(); }); }
      save(); watchAway(); showDeal();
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
    room.stop(); clearTimeout(awayTimer); clearTimeout(timer); const was = online(); net = null; rated = null; due = 0; giving = 0; link = false; here = []; begun = false; sent = false; ended = 0; canSkip = false; hint = '';
    if (was) { cfg = cleanCfg({ ...cfg, mode: 'l' }); V = null; seed = null; moves = []; lay = []; laid = ''; }
    save(); draw();
  }
  function showCode() { $('code').textContent = net.code; $('copy').textContent = words().copy; draw(); $('code-dlg').showModal(); }
  // ---- Anyone online, with a login and a rating ----
  const chosenRules = () => ({ limit: Number(chosen('limit')) });
  const people = PLAYERS && Players(ONLINE_SERVICE, 'rummy', {
    lang: () => lang, settings: chosenRules, canMake: () => !locked(), needFull: openFull,
    describe: (s) => (s.limit ? fill(words().to, { n: s.limit }) : words().one),
    match(m) { leaveRoom(); $('dlg').close(); seatKey = m.key; room.start({ code: m.code, key: m.key }); },
  });
  $('room').addEventListener('click', () => {
    const k = $('room').dataset.k;
    if (k === 'find' || k === 'again') playMore(); else if (k === 'give') { if (giving) { giving = 0; room.send({ t: 'resign' }); } else { giving = 1; setTimeout(() => { if (giving) { giving = 0; draw(); } }, 4000); draw(); } }
    else if (k === 'code') showCode(); else if (k === 'skip') room.send({ t: 'move', round: net.round, n: V.n, m: 'pass' });
  });
  $('begin').addEventListener('click', () => room.send({ t: 'begin' }));
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(net.code); $('copy').textContent = words().copied; } catch { getSelection().selectAllChildren($('code')); }
  });
  $('code-ok').addEventListener('click', () => $('code-dlg').close());
  $('code-in').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); $('note').textContent = ''; });
  $('code-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!$('go').disabled) $('go').click(); } });

  // ---- New game ----
  let pick = { cpus: 2 };
  const chosen = (name) => document.querySelector(`[name=${name}]:checked`).value;
  function drawDialog() {
    const w = words(), far = chosen('mode') === 'o', any = chosen('mode') === 'a', join = far && chosen('how') === 'join', limit = Number(chosen('limit'));
    $('count-box').hidden = far || any; $('how-box').hidden = !far; $('code-box').hidden = !join; $('level-box').hidden = far || any; $('rule-box').hidden = join;
    $('limit-say').textContent = limit ? fill(w.toSay, { n: limit }) : w.oneSay; $('cpus').textContent = pick.cpus;
    document.querySelectorAll('[data-d]').forEach((b) => { const v = pick.cpus + Number(b.dataset.d); b.disabled = v < 1 || v > MOST - 1; });
    // The parts that come with the full game carry a lock until it is owned.
    for (const q of ['[name=how][value=new]', '[name=level][value="3"]']) document.querySelector(q).parentElement.classList.toggle('locked', locked());
    const need = needs(); if (need) $('note').textContent = w[need]; else if ([w.needHard, w.needOnline].includes($('note').textContent)) $('note').textContent = '';
    $('go').textContent = need ? w.fullUnlock : join ? w.join : far ? w.getCode : any ? w.find : w.start;
  }
  const locked = () => !full.open;
  const needs = () => { if (!locked()) return ''; const m = chosen('mode'); return m === 'o' ? (chosen('how') === 'new' ? 'needOnline' : '') : m !== 'a' && chosen('level') === '3' ? 'needHard' : ''; };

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
  document.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => { pick.cpus += Number(b.dataset.d); drawDialog(); }));
  function openNew() {
    pick = { cpus: cfg.cpus };
    document.querySelector(`[name=mode][value=${rated ? 'a' : cfg.mode}]`).checked = true; for (const k of ['level', 'limit']) document.querySelector(`[name=${k}][value="${cfg[k]}"]`).checked = true;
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
  document.querySelectorAll('.lang').forEach((e) => languageList(e, (l) => { lang = l; save(); drawWords(); draw(); }));

  // The Android app's back button: close a box first, then the app.
  window.vedyaBack = () => { const open = [...document.querySelectorAll('dialog[open]')].pop(); if (open) { open.close(); return true; } return false; };

  load(); $('mode-box').hidden = !ONLINE_SERVICE; $('any').hidden = !PLAYERS;
  // Behind the box on a first visit there is already a hand to look at.
  if (!online()) { if (!seed) seed = newSeed(); work(); }
  drawWords(); draw(); document.fonts.ready.then(() => { if (V) { cw = 0; fit(); } });
  if (net) room.start({ code: net.code, key: net.seatKey || key, resume: true });
  if (known) run(); else openNew();
  full.check();
})();

// Asta Chemma: the board, the rules and the computer players. No screen code here.
// A game is its settings plus a list of numbers. 1 to 8 and 14 are throws, made by the device or by the online room.
// 10 to 13 say which piece moves, and are only needed when there is a choice. 0 passes over a player who has left.
const Asta = (() => {
  const WAIT = -1;
  // One player's path, as column and row, seen from the bottom: anticlockwise round the outside, then each ring inside it the other way from the last, then the middle.
  function round(n) {
    const way = [], mid = (n - 1) / 2;
    for (let k = 0; k < mid; k++) {
      const lo = k, hi = n - 1 - k, ring = [];
      for (let c = lo; c < hi; c++) ring.push([c, hi]);
      for (let r = hi; r > lo; r--) ring.push([hi, r]);
      for (let c = hi; c > lo; c--) ring.push([c, lo]);
      for (let r = lo; r < hi; r++) ring.push([lo, r]);
      const back = k % 2 === 1; if (back) ring.reverse();
      // The first ring starts below the middle. Each later one starts one step in from where the last one ended.
      const at = k ? way[way.length - 1] : [mid, n], first = ring.findIndex(([c, r]) => c === at[0] && r === at[1] - 1);
      way.push(...ring.slice(first), ...ring.slice(0, first));
    }
    return [...way, [mid, mid]];
  }
  // Sides of the board: 0 bottom, 1 right, 2 top, 3 left. Two players sit opposite each other.
  const turnCell = ([c, r], k, n) => { for (; k > 0; k--) [c, r] = [r, n - 1 - c]; return [c, r]; };
  // The small board has 4 shells and the big one 7. When no shell faces up it counts double the shells. `big` throws earn another throw, and the last of them brings on two pieces.
  function make(n, shells, big, crossed) {
    const PATH = round(n), THROWS = [shells * 2, ...Array.from({ length: shells }, (_, i) => i + 1)], ways = [1]; for (let i = 1; i <= shells; i++) ways[i] = ways[i - 1] * (shells + 1 - i) / i;
    return { SIZE: n, SHELLS: shells, PATH, THROWS, BIG: big, TWO: shells * 2, OUTER: 4 * (n - 1), HOME: n * n - 1, CROSSED: crossed,
      CELL: [0, 1, 2, 3].map((k) => PATH.map((q) => { const [c, r] = turnCell(q, k, n); return r * n + c; })),
      CHANCE: Object.fromEntries(THROWS.map((t) => [t, ways[t > shells ? 0 : t] / 2 ** shells])) };
  }
  const BOARDS = { 5: make(5, 4, [4, 8], [2, 10, 12, 14, 22]), 7: make(7, 7, [6, 7, 14], [3, 8, 12, 17, 21, 23, 24, 25, 27, 31, 36, 40, 45]) };
  const board = (cfg) => BOARDS[cfg.size] || BOARDS[5]; // online games saved before the big board have no size
  const side = (cfg, p) => (cfg.players === 2 ? p * 2 : p);
  const cell = (cfg, p, at) => board(cfg).CELL[side(cfg, p)][at];
  const safe = (cfg, c) => board(cfg).CROSSED.includes(c);
  const isPick = (m) => m >= 10 && m <= 13;
  // Where a piece starts, and goes back to when it is hit: its home square in the inside game, off the board otherwise.
  const base = (cfg) => (cfg.enter === 'home' ? 0 : WAIT);

  const clean = (c) => {
    c = c && typeof c === 'object' ? c : {};
    const players = Number.isInteger(c.players) && c.players >= 2 && c.players <= 4 ? c.players : 2;
    // size: squares along each side. pieces: how many each player has. hit: a hit is needed before going past home.
    // enter: 'home', the inside game, starts every piece on its home square. In the outside game, 'big', a piece comes on with one of the big throws.
    return { size: c.size === 7 ? 7 : 5, players, pieces: c.pieces === 2 ? 2 : 4, enter: c.enter === 'home' ? 'home' : 'big', hit: c.hit !== false, first: Number.isInteger(c.first) && c.first >= 0 && c.first < players ? c.first : 0 };
  };
  // The number of shells facing up, or double the shells if none do. random(n) gives a whole number from 0 to n - 1.
  const toss = (cfg, random) => { let n = 0; for (let i = 0; i < board(cfg).SHELLS; i++) n += random(2); return n || board(cfg).TWO; };

  const start = (cfg) => ({ at: Array.from({ length: cfg.players }, () => Array(cfg.pieces).fill(base(cfg))), hit: Array(cfg.players).fill(!cfg.hit), turn: cfg.first, need: 0, run: 0, done: [], over: false, last: null });
  const copy = (s) => ({ ...s, at: s.at.map((a) => [...a]), hit: [...s.hit], done: [...s.done] });

  // Where a piece would land with n, or null if it can't use it. Without a hit it can't go past its own home, so it waits outside.
  // An ordinary square holds one piece, so a player's own piece there is in the way. Crossed squares and the middle hold any number.
  function land(cfg, s, p, from, n) {
    const { HOME, OUTER, BIG } = board(cfg);
    if (from === HOME) return null;
    if (from === WAIT) return BIG.includes(n) ? 0 : null;
    const to = from + n;
    if (to > (s.hit[p] ? HOME : OUTER - 1)) return null;
    return s.at[p].includes(to) && !safe(cfg, cell(cfg, p, to)) ? null : to;
  }
  // The pieces that can use the throw. Pieces standing together count once.
  function choices(cfg, s, n = s.need) {
    const seen = [], out = [];
    s.at[s.turn].forEach((from, i) => { if (seen.includes(from)) return; const to = land(cfg, s, s.turn, from, n); if (to !== null) { seen.push(from); out.push({ i, from, to }); } });
    return out;
  }
  // When nobody left in the game could move with any throw, the inside opens for everyone, or the game would never end.
  function unlock(cfg, s) {
    if (s.at.some((a, p) => !s.done.includes(p) && a.some((v) => board(cfg).THROWS.some((n) => land(cfg, s, p, v, n) !== null)))) return false;
    s.hit.fill(true); return true;
  }
  function nextTurn(cfg, s) { s.run = 0; s.need = 0; do s.turn = (s.turn + 1) % cfg.players; while (s.done.includes(s.turn)); }
  function movePiece(cfg, s, i, n, auto) {
    const { HOME, BIG, TWO } = board(cfg), p = s.turn, from = s.at[p][i], to = land(cfg, s, p, from, n), c = cell(cfg, p, to), hits = [];
    s.at[p][i] = to; s.need = 0;
    // An 8, or 14 on the big board, brings on two pieces, if two are waiting.
    const pair = from === WAIT && n === TWO ? s.at[p].indexOf(WAIT) : -1; if (pair >= 0) s.at[p][pair] = to;
    if (!safe(cfg, c)) s.at.forEach((a, q) => { if (q !== p) a.forEach((v, j) => { if (v >= 0 && v < HOME && cell(cfg, q, v) === c) { hits.push([q, j, v]); a[j] = base(cfg); } }); });
    const opened = hits.length > 0 && !s.hit[p]; if (hits.length) s.hit[p] = true;
    const won = s.at[p].every((v) => v === HOME); if (won) s.done.push(p);
    // Playing goes on for second and later places.
    s.over = s.done.length >= Math.max(1, cfg.players - 1);
    const more = !won && !s.over && (BIG.includes(n) || hits.length > 0);
    s.last = { player: p, n, kind: 'move', i, pair, from, to, hits, opened, won, more, auto };
    if (!s.over && unlock(cfg, s)) s.last.freed = true;
    if (!more && !s.over) nextTurn(cfg, s);
  }
  function step(cfg, s, m) {
    const { BIG } = board(cfg), p = s.turn;
    if (m === 0) { s.last = { player: p, n: 0, kind: 'pass' }; nextTurn(cfg, s); return; }
    if (isPick(m)) { movePiece(cfg, s, m - 10, s.need, false); return; }
    // The third big throw in a row is lost, and so is the turn.
    s.run = BIG.includes(m) ? s.run + 1 : 0;
    if (s.run === 3) { s.last = { player: p, n: m, kind: 'three' }; nextTurn(cfg, s); return; }
    const can = choices(cfg, s, m);
    if (can.length === 1) { movePiece(cfg, s, can[0].i, m, true); return; }
    if (can.length) { s.need = m; s.last = { player: p, n: m, kind: 'choose' }; return; }
    const more = BIG.includes(m); s.last = { player: p, n: m, kind: 'stuck', more }; if (!more) nextTurn(cfg, s);
  }
  const legal = (cfg, s, m) => !s.over && (m === 0 || (s.need ? isPick(m) && choices(cfg, s).some((c) => c.i === m - 10) : board(cfg).THROWS.includes(m)));
  // Replays a list of numbers. Stops at the first impossible one, so damaged saves are safe.
  function replay(cfg, moves) {
    const s = start(cfg), good = [];
    for (const m of moves) { if (!legal(cfg, s, m)) break; step(cfg, s, m); good.push(m); }
    return { ...s, moves: good };
  }

  // ---- Computer players ----
  // How likely this piece is to be hit before its next turn.
  function danger(cfg, s, p, at) {
    const { HOME, THROWS, CHANCE } = board(cfg); if (at < 0 || at === HOME) return 0;
    const c = cell(cfg, p, at); if (safe(cfg, c)) return 0;
    let free = 1;
    s.at.forEach((a, q) => { if (q === p || s.done.includes(q)) return; let hit = 0; for (const n of THROWS) if (a.some((v) => v >= 0 && land(cfg, s, q, v, n) !== null && cell(cfg, q, land(cfg, s, q, v, n)) === c)) hit += CHANCE[n]; free *= 1 - hit; });
    return 1 - free;
  }
  const worth = (cfg, s, p, v) => (v === WAIT ? -6 : v === board(cfg).HOME ? v + 10 : v);
  function rate(cfg, s, me, careful) {
    let sum = 0;
    s.at.forEach((a, p) => {
      let t = s.hit[p] ? 14 : 0;
      for (const v of a) { t += worth(cfg, s, p, v); if (careful) t -= danger(cfg, s, p, v) * (worth(cfg, s, p, v) + 9) * (p === me ? 1 : 0.55); }
      if (s.done.includes(p)) t += 60;
      sum += p === me ? t : -t / (cfg.players - 1);
    });
    return sum;
  }
  const after = (cfg, s, i) => { const t = copy(s); movePiece(cfg, t, i, s.need, false); return t; };
  const bestOf = (cfg, s, value) => { let best = null, top = -Infinity; for (const c of choices(cfg, s)) { const v = value(after(cfg, s, c.i)); if (v > top) { top = v; best = c.i; } } return [best, top]; };
  // The average result of whoever throws next, each playing well.
  function ahead(cfg, s, me, depth) {
    if (s.over || !depth) return rate(cfg, s, me, true);
    const { THROWS, CHANCE } = board(cfg); let sum = 0;
    for (const n of THROWS) {
      const t = copy(s), p = s.turn; step(cfg, t, n); let v;
      if (t.need) v = p === me ? bestOf(cfg, t, (u) => ahead(cfg, u, me, depth - 1))[1] : ahead(cfg, after(cfg, t, bestOf(cfg, t, (u) => rate(cfg, u, p, true))[0]), me, depth - 1);
      else v = ahead(cfg, t, me, depth - 1);
      sum += v * CHANCE[n];
    }
    return sum;
  }
  // level: 0 easy, 1 medium, 2 hard. Returns which piece to move.
  function think(cfg, s, level, random) {
    const can = choices(cfg, s), me = s.turn;
    if (level === 0) { const hit = can.filter((c) => { const t = after(cfg, s, c.i); return t.last.hits.length; }); return hit.length && random(2) ? hit[0].i : can[random(can.length)].i; }
    return bestOf(cfg, s, (t) => (level === 1 ? rate(cfg, t, me, false) : ahead(cfg, t, me, 2)))[0];
  }
  return { WAIT, board, base, isPick, side, cell, safe, clean, toss, start, copy, step, legal, choices, land, replay, think, danger };
})();
if (typeof module !== 'undefined') module.exports = Asta;

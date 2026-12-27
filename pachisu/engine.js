// Pachisu: the cross-shaped board, the rules and the computer players. No screen code here.
// A game is its settings plus a list of numbers. 2 to 35 are throws, made by the device or by the online room.
// 40 to 47 say which piece moves and 48 says none does. They are only needed when there is a choice. 0 passes over a player who has left.
const Pachisu = (() => {
  const WAIT = -1;
  // The cross fits in 19 by 19 squares: four arms, three wide and eight long, round a middle of three by three.
  const SIZE = 19, ARM = 8, MID = 9;
  // Sides of the board: 0 bottom, 1 right, 2 top, 3 left. Two sets of pieces start opposite each other.
  const turnCell = ([c, r], k) => { for (; k > 0; k--) [c, r] = [r, SIZE - 1 - c]; return [c, r]; };
  // One player's path, as column and row, seen from the bottom: down the middle of their own arm, anticlockwise round all four arms, back up the middle of their own and home.
  const PATH = (() => {
    const lane = Array.from({ length: ARM }, (_, i) => [MID, MID + 2 + i]), round = [];
    for (let k = 0; k < 4; k++) {
      const up = Array.from({ length: ARM }, (_, i) => [MID + 1, SIZE - 1 - i]), out = Array.from({ length: ARM }, (_, i) => [MID + 2 + i, MID + 1]);
      round.push(...up.map((q) => turnCell(q, k)), ...out.map((q) => turnCell(q, k)), turnCell([MID, SIZE - 1], (k + 1) % 4));
    }
    return [...lane, ...round, ...lane.slice(0, -1).reverse(), [MID, MID]];
  })();
  // TURN: the end of a player's own arm, reached for the second time. After it comes the way home. HOME: the middle.
  const HOME = PATH.length - 1, TURN = HOME - ARM;
  const CELL = [0, 1, 2, 3].map((k) => PATH.map((q) => { const [c, r] = turnCell(q, k); return r * SIZE + c; }));
  // The crossed squares: the end of each arm, and the fourth square in from it on both sides.
  const CROSSED = [0, 1, 2, 3].flatMap((k) => [[MID, SIZE - 1], [MID + 1, SIZE - 4], [MID - 1, SIZE - 4]].map((q) => { const [c, r] = turnCell(q, k); return r * SIZE + c; }));
  // Nobody can be hit on a crossed square, on the middle row of an arm, which only its owner uses, or in the middle.
  const MARKED = new Set(CROSSED), SAFE = new Set([...CROSSED, CELL[0][HOME], ...CELL.flatMap((way) => way.slice(0, ARM - 1))]);

  // Seven shells. WORTH: what a throw counts for, by how many shells face up. AGAIN: throws that earn another. ENTER: throws that bring a piece on.
  // This is the place to change how a village counts. The names of the throws are in text.js.
  // OLD: six up was once 35. Nobody throws it now, but saved games with it still replay.
  const WORTH = [7, 10, 2, 3, 4, 25, 30, 14], OLD = { 35: 6 }, AGAIN = [7, 10, 14, 25, 30, 35], ENTER = [10, 25, 30, 35], SHELLS = WORTH.length - 1;
  const CHANCE = {}; { let ways = 1; WORTH.forEach((n, up) => { CHANCE[n] = ways / 2 ** SHELLS; ways = ways * (SHELLS - up) / (up + 1); }); }
  // Four players can be two teams. A team has one set of pieces: partners throw in turn, and each may move any of them.
  // So players 0 to 3 are people, and sets 0 to 3 are pieces of one colour. own: whose set a player moves. Everything but the turn goes by set.
  const teams = (cfg) => cfg.teams && cfg.players === 4;
  const sets = (cfg) => (teams(cfg) ? 2 : cfg.players), own = (cfg, p) => (teams(cfg) ? p % 2 : p);
  // How many shells face up in a throw, or -1 if there is no such throw.
  const ups = (n) => (Object.hasOwn(OLD, n) ? OLD[n] : WORTH.indexOf(n));
  const side = (cfg, q) => (sets(cfg) === 2 ? q * 2 : q);
  const cell = (cfg, q, at) => CELL[side(cfg, q)][at];
  const safe = (c) => SAFE.has(c);
  const STAY = 48, isPick = (m) => m >= 40 && m <= STAY;
  // Games with four pieces or fewer once used 44 for moving none, and still replay.
  const stays = (cfg, m) => m === STAY || (m === 44 && cfg.pieces <= 4);
  // Where a piece starts, and goes back to when it is hit: the first square of its own arm in the inside game, off the board otherwise.
  const base = (cfg) => (cfg.enter === 'home' ? 0 : WAIT);

  const clean = (c) => {
    c = c && typeof c === 'object' ? c : {};
    const players = Number.isInteger(c.players) && c.players >= 2 && c.players <= 4 ? c.players : 2;
    // teams: with four players, two against two. pieces: how many each set has, 8 or 4 for a shorter game; older games may have 2. hit: a hit is needed before going home.
    // enter: 'home', the inside game, starts every piece on the board. In the outside game, 'big', a piece comes on with one of the ENTER throws.
    return { players, teams: c.teams !== false, pieces: [2, 4].includes(c.pieces) ? c.pieces : 8, enter: c.enter === 'home' ? 'home' : 'big', hit: c.hit !== false, first: Number.isInteger(c.first) && c.first >= 0 && c.first < players ? c.first : 0 };
  };
  // random(n) gives a whole number from 0 to n - 1.
  const toss = (random) => { let up = 0; for (let i = 0; i < SHELLS; i++) up += random(2); return WORTH[up]; };

  const start = (cfg) => ({ at: Array.from({ length: sets(cfg) }, () => Array(cfg.pieces).fill(base(cfg))), hit: Array(sets(cfg)).fill(!cfg.hit), turn: cfg.first, need: 0, done: [], won: [], over: false, last: null });
  const copy = (s) => ({ ...s, at: s.at.map((a) => [...a]), hit: [...s.hit], done: [...s.done], won: [...s.won] });

  // Where a piece of set p would land with n, or null if it can't use it. If a hit is needed first, it waits at the end of its own arm.
  // A square holds any number of pieces of one set. A crossed square held by an opponent can't be landed on.
  function land(cfg, s, p, from, n) {
    if (from === HOME) return null;
    if (from === WAIT) return ENTER.includes(n) ? 0 : null;
    const to = from + n;
    if (to > (s.hit[p] ? HOME : TURN)) return null;
    // No throw is worth 1, so a piece may not stop one step before the middle, or it could never get home.
    if (to === HOME - 1) return null;
    const c = cell(cfg, p, to);
    return MARKED.has(c) && s.at.some((a, q) => p !== q && a.some((v) => v >= 0 && cell(cfg, q, v) === c)) ? null : to;
  }
  // The pieces that can use the throw. Pieces standing together count once.
  function choices(cfg, s, n = s.need) {
    const seen = [], out = [], p = own(cfg, s.turn);
    s.at[p].forEach((from, i) => { if (seen.includes(from)) return; const to = land(cfg, s, p, from, n); if (to !== null) { seen.push(from); out.push({ i, from, to }); } });
    return out;
  }
  // When no set left in the game could move with any throw, the way home opens for everyone, or the game would never end.
  function unlock(cfg, s) {
    if (s.at.some((a, p) => !s.done.includes(p) && a.some((v) => WORTH.some((n) => land(cfg, s, p, v, n) !== null)))) return false;
    s.hit.fill(true); return true;
  }
  function nextTurn(cfg, s) { s.need = 0; do s.turn = (s.turn + 1) % cfg.players; while (s.done.includes(own(cfg, s.turn))); }
  function movePiece(cfg, s, i, n, auto) {
    const p = own(cfg, s.turn), from = s.at[p][i], to = land(cfg, s, p, from, n), c = cell(cfg, p, to), hits = [];
    s.at[p][i] = to; s.need = 0;
    if (!safe(c)) s.at.forEach((a, q) => { if (p !== q) a.forEach((v, j) => { if (v >= 0 && v < HOME && cell(cfg, q, v) === c) { hits.push([q, j, v]); a[j] = base(cfg); } }); });
    const opened = hits.length > 0 && !s.hit[p]; if (hits.length) s.hit[p] = true;
    const won = s.at[p].every((v) => v === HOME); if (won) s.done.push(p);
    // won: the players who won, two in a team. With more than two sets, the game goes on for second and later places.
    if (won) s.won = teams(cfg) ? [p, p + 2] : [s.done[0]];
    s.over = s.done.length >= sets(cfg) - 1;
    const more = !won && !s.over && (AGAIN.includes(n) || hits.length > 0);
    s.last = { player: s.turn, own: p, n, kind: 'move', i, from, to, hits, opened, won, more, auto };
    if (!s.over && unlock(cfg, s)) s.last.freed = true;
    if (!more && !s.over) nextTurn(cfg, s);
  }
  function step(cfg, s, m) {
    const p = own(cfg, s.turn), who = { player: s.turn, own: p };
    if (m === 0) { s.last = { ...who, n: 0, kind: 'pass' }; nextTurn(cfg, s); return; }
    if (stays(cfg, m)) { const n = s.need, more = AGAIN.includes(n); s.need = 0; s.last = { ...who, n, kind: 'stay', more }; if (!more) nextTurn(cfg, s); return; }
    if (isPick(m)) { movePiece(cfg, s, m - 40, s.need, false); return; }
    const can = choices(cfg, s, m);
    // The only move is played by itself, unless it means leaving a crossed square: the player may want to wait there.
    if (can.length === 1 && !(can[0].from >= 0 && MARKED.has(cell(cfg, p, can[0].from)))) { movePiece(cfg, s, can[0].i, m, true); return; }
    if (can.length) { s.need = m; s.last = { ...who, n: m, kind: 'choose' }; return; }
    const more = AGAIN.includes(m); s.last = { ...who, n: m, kind: 'stuck', more }; if (!more) nextTurn(cfg, s);
  }
  const legal = (cfg, s, m) => !s.over && (m === 0 || (s.need ? stays(cfg, m) || (isPick(m) && choices(cfg, s).some((c) => c.i === m - 40)) : ups(m) >= 0));
  // Replays a list of numbers. Stops at the first impossible one, so damaged saves are safe.
  function replay(cfg, moves) {
    const s = start(cfg), good = [];
    for (const m of moves) { if (!legal(cfg, s, m)) break; step(cfg, s, m); good.push(m); }
    return { ...s, moves: good };
  }

  // ---- Computer players ----
  // How likely this piece is to be hit before its next turn.
  function danger(cfg, s, p, at) {
    if (at < 0 || at === HOME) return 0;
    const c = cell(cfg, p, at); if (safe(c)) return 0;
    let free = 1;
    s.at.forEach((a, q) => { if (p === q || s.done.includes(q)) return; let hit = 0; const way = CELL[side(cfg, q)]; for (const n of WORTH) if (a.some((v) => v >= 0 && v + n < TURN && way[v + n] === c)) hit += CHANCE[n]; free *= 1 - hit; });
    return 1 - free;
  }
  const worth = (cfg, s, p, v) => (v === WAIT ? -20 : v === HOME ? v + 25 : v);
  function rate(cfg, s, me, careful) {
    let sum = 0; const foes = sets(cfg) - 1;
    s.at.forEach((a, p) => {
      let t = cfg.hit && s.hit[p] ? 40 : 0;
      for (const v of a) { t += worth(cfg, s, p, v); if (careful) t -= danger(cfg, s, p, v) * (worth(cfg, s, p, v) + 25) * (me === p ? 1 : 0.55); }
      if (s.done.includes(p)) t += 200;
      sum += me === p ? t : -t / foes;
    });
    return sum;
  }
  const after = (cfg, s, i) => { const t = copy(s); step(cfg, t, 40 + i); return t; };
  const bestOf = (cfg, s, value) => { let best = null, top = -Infinity; for (const c of [...choices(cfg, s), { i: STAY - 40 }]) { const v = value(after(cfg, s, c.i)); if (v > top) { top = v; best = c.i; } } return [best, top]; };
  // The average result of whoever throws next, each playing well. me is a set.
  function ahead(cfg, s, me, depth) {
    if (s.over || !depth) return rate(cfg, s, me, true);
    let sum = 0;
    for (const n of WORTH) {
      const t = copy(s), p = own(cfg, s.turn); step(cfg, t, n); let v;
      if (t.need) v = p === me ? bestOf(cfg, t, (u) => ahead(cfg, u, me, depth - 1))[1] : ahead(cfg, after(cfg, t, bestOf(cfg, t, (u) => rate(cfg, u, p, true))[0]), me, depth - 1);
      else v = ahead(cfg, t, me, depth - 1);
      sum += v * CHANCE[n];
    }
    return sum;
  }
  // level: 0 easy, 1 medium, 2 hard. Returns which piece to move, or STAY - 40 for none.
  function think(cfg, s, level, random) {
    const can = choices(cfg, s), me = own(cfg, s.turn);
    if (level === 0) { const hit = can.filter((c) => { const t = after(cfg, s, c.i); return t.last.hits.length; }); return hit.length && random(2) ? hit[0].i : can[random(can.length)].i; }
    return bestOf(cfg, s, (t) => (level === 1 ? rate(cfg, t, me, false) : ahead(cfg, t, me, 2)))[0];
  }
  return { WAIT, STAY, SIZE, ARM, HOME, TURN, PATH, CROSSED, WORTH, CHANCE, AGAIN, ENTER, SHELLS, ups, teams, sets, own, base, isPick, side, cell, safe, clean, toss, start, copy, step, legal, choices, land, replay, think, danger };
})();
if (typeof module !== 'undefined') module.exports = Pachisu;

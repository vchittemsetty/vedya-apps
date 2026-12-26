// Paramapada Sopanam: the board's ladders and snakes, and the rules. No screen code here.
// A game is its settings plus the list of throws. Throws are made by the device, or by the online room.
const Paramapada = (() => {
  const GOAL = 132, COLS = 11, ROWS = 12;
  // from, to, and the names of both ends (words are in text.js). To move one, change it here,
  // then run studio/tools/paint-snakes.py to repaint the snakes. Positions match a printed Telugu board.
  const LADDERS = [
    { from: 16, to: 28, id: 'sugunam' }, { from: 19, to: 39, id: 'satpravartana' }, { from: 30, to: 50, id: 'nishtha' }, { from: 41, to: 61, id: 'yagam' }, { from: 52, to: 72, id: 'danam' },
    { from: 63, to: 83, id: 'bhakti' }, { from: 65, to: 105, id: 'chittashuddhi' }, { from: 74, to: 94, id: 'satyam' }, { from: 79, to: 117, id: 'jnanam' }, { from: 87, to: 115, id: 'vairagyam' },
  ];
  const SNAKES = [
    { from: 17, to: 6, id: 'asatyam' }, { from: 26, to: 3, id: 'dvesham' }, { from: 43, to: 21, id: 'kumbhakarna' }, { from: 47, to: 25, id: 'lobham' }, { from: 55, to: 33, id: 'duryodhana' },
    { from: 59, to: 8, id: 'krodham' }, { from: 75, to: 10, id: 'karkotaka' }, { from: 97, to: 73, id: 'ravana' }, { from: 106, to: 1, id: 'arukasura' }, { from: 111, to: 89, id: 'madam' },
    { from: 113, to: 109, id: 'moham' }, { from: 119, to: 95, id: 'maya' }, { from: 121, to: 99, id: 'ahankaram' },
  ];
  const jump = {}; for (const j of [...LADDERS, ...SNAKES]) jump[j.from] = j;

  // One die, or four cowrie shells counted the Ashta Chamma way: the number facing up, or 8 if none do.
  const THROWS = { die: [1, 2, 3, 4, 5, 6], shells: [8, 1, 2, 3, 4] }, BONUS = { die: [6], shells: [4, 8] };
  const clean = (c) => {
    c = c && typeof c === 'object' ? c : {};
    const players = Number.isInteger(c.players) && c.players >= 1 && c.players <= 6 ? c.players : 2;
    return { players, dice: c.dice === 'die' ? 'die' : 'shells', again: c.again !== false, first: Number.isInteger(c.first) && c.first >= 0 && c.first < players ? c.first : 0 };
  };
  // random(n) gives a whole number from 0 to n - 1.
  function toss(dice, random) { return dice === 'die' ? 1 + random(6) : [0, 0, 0, 0].reduce((n) => n + random(2), 0) || 8; }

  // Squares run left to right on the bottom row, then right to left, and so on up. Returns column and row from the top left.
  const place = (n) => { const r = Math.floor((n - 1) / COLS), c = (n - 1) % COLS; return [r % 2 ? COLS - 1 - c : c, ROWS - 1 - r]; };

  const start = (cfg) => ({ at: Array(cfg.players).fill(0), turn: cfg.first, done: [], run: 0, over: false, last: null });
  // Throws one turn. n is the number thrown, or 0 to pass over a player who has left.
  function step(cfg, s, n) {
    const p = s.turn, from = s.at[p], land = from + n <= GOAL ? from + n : from, via = n && land !== from ? jump[land] || null : null, to = via ? via.to : land;
    s.at[p] = to; s.last = { player: p, n, from, land, to, via, stayed: n > 0 && land === from };
    if (to === GOAL) s.done.push(p);
    // Playing goes on for second and later places.
    s.over = s.done.length >= Math.max(1, cfg.players - 1);
    // A six (or four or eight shells) or a ladder earns another throw, at most twice in a row.
    const more = cfg.again && n > 0 && to !== GOAL && (BONUS[cfg.dice].includes(n) || (via && via.to > via.from)) && s.run < 2;
    s.last.more = !!more && !s.over;
    if (more) s.run++; else { s.run = 0; if (!s.over) do s.turn = (s.turn + 1) % cfg.players; while (s.done.includes(s.turn)); }
  }
  // Replays a list of throws. Stops at the first impossible one, so damaged saves are safe.
  function replay(cfg, throws) {
    const s = start(cfg), good = [];
    for (const n of throws) { if (s.over || (n !== 0 && !THROWS[cfg.dice].includes(n))) break; step(cfg, s, n); good.push(n); }
    return { ...s, moves: good };
  }
  return { GOAL, COLS, ROWS, LADDERS, SNAKES, THROWS, jump, clean, toss, place, start, step, replay };
})();
if (typeof module !== 'undefined') module.exports = Paramapada;

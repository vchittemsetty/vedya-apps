// Game Night rules: scoring, turn order, dice and saved-data checks. No screen code here.
const Game = (() => {
  const MAX_PLAYERS = 12, MAX_PAST = 100, MAX_SCORE = 99999;

  // Unbiased random integer in [0, n).
  function randInt(n) {
    const buf = new Uint32Array(1), limit = Math.floor(0x100000000 / n) * n;
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % n;
  }
  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const rotate = (list, start) => list.slice(start).concat(list.slice(0, start));
  const roll = (count, sides) => Array.from({ length: count }, () => randInt(sides) + 1);

  // A blank name falls back to the player's own number, so it survives a shuffle.
  const label = (p) => p.name.trim() || `Player ${p.color + 1}`;
  function addPlayer(players) {
    if (players.length >= MAX_PLAYERS) return players;
    let color = 0;
    while (players.some((p) => p.color === color)) color++;
    return players.concat({ name: '', color });
  }

  // "" means no score this round. Returns undefined when the text isn't a whole number in range.
  function parseScore(text) {
    const t = String(text).trim().replace(/^[−–]/, '-');
    if (t === '') return null;
    if (!/^[+-]?\d{1,5}$/.test(t)) return undefined;
    return Number(t) || 0;
  }

  const newGame = (players, { title = '', low = false, target = 0 } = {}, now = Date.now()) => ({
    title: title.trim(), low, target, started: now, rounds: [],
    players: players.map((p) => ({ name: label(p), color: p.color })),
  });
  const totals = (g) => g.players.map((_, i) => g.rounds.reduce((sum, r) => sum + (r[i] || 0), 0));

  // Standings, best first. Ties share a place: 1, 2, 2, 4.
  function standings(g) {
    const t = totals(g);
    const better = (a, b) => (g.low ? a < b : a > b);
    return g.players.map((p, i) => ({ name: p.name, color: p.color, index: i, total: t[i], place: 1 + t.filter((x) => better(x, t[i])).length }))
      .sort((a, b) => a.place - b.place || a.index - b.index);
  }
  const winners = (g) => standings(g).filter((s) => s.place === 1);
  const reachedTarget = (g) => (g.target > 0 ? g.players.filter((_, i) => totals(g)[i] >= g.target).map((p) => p.name) : []);

  // Move players into a new order, keeping each player's scores with them.
  function reorder(g, colors) {
    const from = colors.map((c) => g.players.findIndex((p) => p.color === c));
    return { ...g, players: from.map((i) => g.players[i]), rounds: g.rounds.map((r) => from.map((i) => r[i])) };
  }

  const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  // Saved data can be old or damaged, so keep only the parts that make sense.
  const int = (v, min, max, fallback) => (Number.isInteger(v) && v >= min && v <= max ? v : fallback);
  const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const obj = (v) => (v && typeof v === 'object' ? v : {});
  function cleanPlayers(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    return list.slice(0, MAX_PLAYERS).map((p) => ({ name: text(obj(p).name, 20), color: int(obj(p).color, 0, MAX_PLAYERS - 1, -1) }))
      .filter((p) => p.color >= 0 && !seen.has(p.color) && seen.add(p.color));
  }
  function cleanGame(g) {
    g = obj(g);
    const players = cleanPlayers(g.players);
    if (!players.length || players.length !== g.players.length || !Array.isArray(g.rounds)) return null;
    return {
      title: text(g.title, 40), low: g.low === true, target: int(g.target, 0, MAX_SCORE, 0),
      started: int(g.started, 0, 8.64e15, 0), ended: int(g.ended, 0, 8.64e15, 0),
      players: players.map((p) => ({ ...p, name: label(p) })),
      rounds: g.rounds.filter(Array.isArray).map((r) => players.map((_, i) => int(r[i], -MAX_SCORE, MAX_SCORE, null))),
    };
  }
  function cleanState(raw) {
    const s = obj(raw), timer = obj(s.timer), dice = obj(s.dice);
    let players = cleanPlayers(s.players);
    while (players.length < 2 && !(Array.isArray(s.players) && players.length === 1)) players = addPlayer(players);
    const secs = int(timer.secs, 5, 3600, 60);
    return {
      players, title: text(s.title, 40), low: s.low === true, target: int(s.target, 0, MAX_SCORE, 0),
      game: s.game ? cleanGame(s.game) : null,
      draft: Array.isArray(s.draft) ? s.draft.map((v) => text(v, 7)) : null,
      past: (Array.isArray(s.past) ? s.past : []).map(cleanGame).filter(Boolean).slice(0, MAX_PAST),
      timer: { secs, left: int(timer.left, 0, secs * 1000, secs * 1000), turn: int(timer.turn, 0, MAX_PLAYERS - 1, 0), sound: timer.sound !== false },
      dice: { count: int(dice.count, 1, 6, 2), sides: [4, 6, 8, 10, 12, 20].includes(dice.sides) ? dice.sides : 6, maybe: dice.maybe === true },
    };
  }

  return { MAX_PLAYERS, MAX_PAST, MAX_SCORE, randInt, shuffle, rotate, roll, label, addPlayer, parseScore, newGame, totals, standings, winners, reachedTarget, reorder, clock, cleanState };
})();
if (typeof module !== 'undefined') module.exports = Game;

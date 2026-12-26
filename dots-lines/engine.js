// Dots & Lines (dots and boxes): rules and computer player. No screen code here.
// A move is one number: the line drawn. Lines across come first, row by row, then the lines down.
const Dots = (() => {
  const DRAW = 3;
  // Boxes across and down. paper is the size Venu drew: 6 dots by 5.
  const SIZES = { quick: [3, 3], paper: [5, 4], big: [7, 7] };
  const clean = (c) => ({ size: c && typeof c === 'object' && Object.hasOwn(SIZES, c.size) ? c.size : 'paper' });

  function grid(W, H) {
    const across = (r, c) => r * W + c, down = (r, c) => (H + 1) * W + r * (W + 1) + c, lines = (H + 1) * W + H * (W + 1), boxes = W * H;
    // of: the four lines round each box. by: the one or two boxes beside each line. ends: the two dots of each line, as [x, y].
    const of = [], by = Array.from({ length: lines }, () => []), ends = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const l = [across(r, c), down(r, c + 1), across(r + 1, c), down(r, c)]; l.forEach((e) => by[e].push(of.length)); of.push(l); }
    for (let r = 0; r <= H; r++) for (let c = 0; c < W; c++) ends[across(r, c)] = [[c, r], [c + 1, r]];
    for (let r = 0; r < H; r++) for (let c = 0; c <= W; c++) ends[down(r, c)] = [[c, r], [c, r + 1]];

    // on: who drew each line (0 nobody, 1 or 2). sides: lines round each box. own: who closed each box.
    const start = () => ({ on: new Uint8Array(lines), sides: new Uint8Array(boxes), own: new Uint8Array(boxes), score: [0, 0], turn: 0, left: lines });
    const copy = (s) => ({ on: s.on.slice(), sides: s.sides.slice(), own: s.own.slice(), score: [...s.score], turn: s.turn, left: s.left });
    // Closing a box, or two at once, earns another turn. Answers how many were closed.
    function make(s, e) {
      let n = 0; s.on[e] = s.turn + 1; s.left--;
      for (const b of by[e]) if (++s.sides[b] === 4) { s.own[b] = s.turn + 1; n++; }
      if (n) s.score[s.turn] += n; else s.turn = 1 - s.turn;
      return n;
    }
    function unmake(s, e, n) {
      if (n) s.score[s.turn] -= n; else s.turn = 1 - s.turn;
      for (const b of by[e]) if (s.sides[b]-- === 4) s.own[b] = 0;
      s.on[e] = 0; s.left++;
    }
    const over = (s) => (s.left ? 0 : s.score[0] > s.score[1] ? 1 : s.score[1] > s.score[0] ? 2 : DRAW);
    // Replays a list of moves. Stops at the first one that isn't legal, so damaged saves are safe.
    function replay(moves) {
      const s = start(), good = []; let closed = 0;
      for (const e of moves) { if (!Number.isInteger(e) || e < 0 || e >= lines || s.on[e]) break; closed = make(s, e); good.push(e); }
      return { s, moves: good, closed, over: over(s) };
    }

    // ---- Computer player ----
    const open = (s, b, not) => of[b].filter((e) => !s.on[e] && e !== not);
    const other = (e, b) => by[e].find((x) => x !== b);
    const closes = (s, e) => by[e].some((b) => s.sides[b] === 3), safe = (s, e) => by[e].every((b) => s.sides[b] < 2);
    const all = (s, test) => { const r = []; for (let e = 0; e < lines; e++) if (!s.on[e] && test(s, e)) r.push(e); return r; };

    // Boxes with two sides join up into chains and loops. Whoever opens one gives all of it away.
    function chains(s) {
      const seen = new Uint8Array(boxes), r = [];
      for (let b = 0; b < boxes; b++) {
        if (s.sides[b] !== 2 || seen[b]) continue;
        const list = [], todo = [b], inner = new Set(), outer = new Set(); seen[b] = 1;
        while (todo.length) { const x = todo.pop(); list.push(x); for (const e of open(s, x)) { const y = other(e, x); if (y !== undefined && s.sides[y] === 2) { inner.add(e); if (!seen[y]) { seen[y] = 1; todo.push(y); } } else outer.add(e); } }
        const loop = !outer.size;
        // Two boxes: drawing the line between them leaves no way to hand them back.
        r.push({ n: list.length, loop, line: list.length === 2 && !loop ? [...inner][0] : loop ? [...inner][0] : [...outer][0] });
      }
      return r.sort((a, b) => a.n - b.n || a.loop - b.loop);
    }
    // Only chains are left and the player to move must open one. A good estimate of how many boxes ahead they end up.
    function rest(list, i = 0) {
      if (i >= list.length) return 0;
      const { n, loop } = list[i], v = rest(list, i + 1), keep = loop ? 4 : 2;
      return -Math.max(n + v, i + 1 < list.length && n > keep ? n - 2 * keep - v : -99);
    }
    const shuffle = (a, from = 0) => { for (let i = a.length - 1; i > from; i--) { const j = from + Math.floor(Math.random() * (i - from + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const any = (a) => a[Math.floor(Math.random() * a.length)];

    // Plays safe lines at random until none are left, then counts the chains. For the player to move.
    function guess(s0) {
      const s = copy(s0), me = s.turn, was = s.score[me] - s.score[1 - me], todo = shuffle(all(s, () => true));
      for (let e; (e = todo.find((x) => !s.on[x] && closes(s, x))) !== undefined;) make(s, e);
      for (const e of todo) if (!s.on[e] && safe(s, e)) make(s, e);
      return s.score[me] - s.score[1 - me] - was + (s.turn === me ? 1 : -1) * rest(chains(s));
    }

    const Z = Array.from({ length: lines }, () => Math.floor(Math.random() * 2 ** 52)), flip = (k, e) => { const z = Z[e], hi = Math.floor(k / 2 ** 26) ^ Math.floor(z / 2 ** 26), lo = (k % 2 ** 26) ^ (z % 2 ** 26); return hi * 2 ** 26 + lo; };
    let stop = 0, nodes = 0, table = new Map();
    // The lines worth thinking about. Others are never better than one of these.
    function worth(s) {
      const take = all(s, closes);
      if (!take.length) return [...all(s, safe), ...chains(s).map((c) => c.line)];
      const hand = [];
      for (const e of take) {
        const b = by[e].find((x) => s.sides[x] === 3), n = other(e, b);
        if (n === undefined || s.sides[n] !== 2) return [e]; // costs nothing, so always take it
        // The last two boxes of a chain, or four of a loop, can be handed over to make the other player open the next one.
        const [f] = open(s, n, e), m = other(f, n);
        if (m === undefined || s.sides[m] < 2 || (s.sides[m] === 2 && open(s, m, f).some((g) => { const q = other(g, m); return q !== undefined && q !== n && s.sides[q] === 3; }))) hand.push(f);
      }
      // With two groups open at once, which is emptied first can matter, so every box on offer is looked at.
      return [...take, ...hand.filter((f) => !take.includes(f))];
    }
    // Most boxes the player to move can still gain over the other, looking to the very end.
    function search(s, k, a, z) {
      if (!s.left) return 0;
      if (!(++nodes & 127) && Date.now() > stop) throw 0;
      const hit = table.get(k), a0 = a; if (hit && (hit.f === 0 || (hit.f > 0 ? hit.v >= z : hit.v <= a))) return hit.v;
      let v = -999;
      for (const e of worth(s)) {
        const n = make(s, e); let x; try { x = n ? n + search(s, flip(k, e), a - n, z - n) : -search(s, flip(k, e), -z, -a); } finally { unmake(s, e, n); }
        if (x > v) v = x; if (v > a) a = v; if (a >= z) break;
      }
      if (table.size < 400000) table.set(k, { v, f: v >= z ? 1 : v <= a0 ? -1 : 0 });
      return v;
    }
    function best(s0, ms) {
      const s = copy(s0), list = worth(s); if (list.length === 1) return list[0];
      const begun = Date.now(), quiet = all(s, safe).length;
      // Near the end: work it out exactly.
      if (quiet <= 14) {
        stop = begun + ms * 0.7; table = new Map(); let a = -999, pick = -1;
        try { for (const e of quiet ? shuffle(list) : list) { const n = make(s, e); let x; try { x = n ? n + search(s, flip(0, e), a - n, 999) : -search(s, flip(0, e), -999, -a); } finally { unmake(s, e, n); } if (x > a) { a = x; pick = e; } } return pick; } catch (e) { if (e !== 0) throw e; }
      }
      // Earlier: try each line many times and keep the one that does best.
      const tries = (all(s, closes).length || !quiet ? list : all(s, safe)).map((e) => ({ e, v: 0, n: 0 })), end = Math.max(Date.now() + ms * 0.3, begun + ms * 0.6);
      do for (const t of tries) { const n = make(s, t.e), x = guess(s); t.v += n ? n + x : -x; t.n++; unmake(s, t.e, n); } while (Date.now() < end);
      return tries.reduce((p, t) => (t.v / t.n > p.v / p.n ? t : p)).e;
    }
    // Level 1 misses boxes and gives some away. 2 takes every box and avoids giving any. 3 plans the chains.
    function pick(s, level, ms = 600) {
      const take = all(s, closes), quiet = all(s, safe), free = all(s, () => true);
      if (level === 3) return best(s, ms);
      if (level === 1) return Math.random() < 0.3 ? any(free) : take.length && Math.random() < 0.8 ? any(take) : any(quiet.length ? quiet : free);
      return take.length ? any(take) : quiet.length ? any(quiet) : chains(s)[0].line;
    }
    return { W, H, lines, boxes, of, by, ends, across, down, start, copy, make, unmake, over, replay, chains, pick, closes, safe };
  }
  const game = (c) => grid(...SIZES[clean(c).size]);
  return { SIZES, DRAW, clean, grid, game };
})();
if (typeof module !== 'undefined') module.exports = Dots;

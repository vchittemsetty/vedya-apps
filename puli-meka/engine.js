// Puli Meka rules and computer player. No screen code here.
// Points use logical coordinates; three neighbours in a row on any line allow a jump.
const PuliMeka = (() => {
  const T = 1, G = 2, WIN = 100000, DRAW_SAME = 3, DRAW_QUIET = 4;

  // The board: a 5 by 5 grid with a triangle at each end.
  function twinBoard() {
    const P = [], ix = {}, add = (x, y) => { ix[x + ',' + y] = P.length; P.push([x, y]); };
    for (const x of [0, 2, 4]) add(x, -2);
    for (const x of [1, 2, 3]) add(x, -1);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) add(x, y);
    for (const x of [1, 2, 3]) add(x, 5);
    for (const x of [0, 2, 4]) add(x, 6);
    const run = (x, y, dx, dy, n) => Array.from({ length: n }, (_, i) => ix[(x + dx * i) + ',' + (y + dy * i)]);
    const L = [run(0, -2, 2, 0, 3), run(1, -1, 1, 0, 3), run(1, 5, 1, 0, 3), run(0, 6, 2, 0, 3), run(2, -2, 0, 1, 9),
      run(0, 0, 1, 1, 5), run(4, 0, -1, 1, 5), run(0, 2, 1, -1, 5), run(4, 2, -1, -1, 5), run(0, 2, 1, 1, 5), run(4, 2, -1, 1, 5)];
    for (let i = 0; i < 5; i++) { L.push(run(0, i, 1, 0, 5)); if (i !== 2) L.push(run(i, 0, 0, 1, 5)); }
    return { P, L, tigers: [ix['2,0'], ix['2,4']], goats: 21, targets: [5, 8, 10], target: 5 };
  }
  // The 23-point board: a peak, three rows of six and a row of four.
  function peakBoard() {
    const P = [[2.5, 0]];
    for (let y = 1; y < 4; y++) for (let x = 0; x < 6; x++) P.push([x, y]);
    for (let x = 1; x < 5; x++) P.push([x, 4]);
    const at = (x, y) => (y === 4 ? 18 + x : 1 + (y - 1) * 6 + x), L = [];
    for (let x = 1; x < 5; x++) L.push([0, at(x, 1), at(x, 2), at(x, 3), at(x, 4)]);
    for (let y = 1; y < 4; y++) L.push([0, 1, 2, 3, 4, 5].map((x) => at(x, y)));
    L.push([1, 2, 3, 4].map((x) => at(x, 4)), [1, 2, 3].map((y) => at(0, y)), [1, 2, 3].map((y) => at(5, y)));
    return { P, L, tigers: [0, at(2, 1), at(3, 1)], goats: 15, targets: [5, 6, 7], target: 6 };
  }

  // Bagh Chal, from Nepal: the 5 by 5 grid alone, with a tiger on each corner.
  function baghBoard() {
    const P = [], L = [], at = (x, y) => y * 5 + x, run = (x, y, dx, dy, n) => Array.from({ length: n }, (_, i) => at(x + dx * i, y + dy * i));
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) P.push([x, y]);
    for (let i = 0; i < 5; i++) L.push(run(0, i, 1, 0, 5), run(i, 0, 0, 1, 5));
    L.push(run(0, 0, 1, 1, 5), run(4, 0, -1, 1, 5), run(2, 0, -1, 1, 3), run(2, 0, 1, 1, 3), run(0, 2, 1, 1, 3), run(4, 2, -1, 1, 3));
    return { P, L, tigers: [0, 4, 20, 24], goats: 20, targets: [5], target: 5 };
  }

  function engine(board) {
    const { P, L } = board, N = P.length, adj = P.map(() => []), jmp = P.map(() => []);
    for (const l of L) for (let i = 0; i < l.length; i++) {
      if (i + 1 < l.length) { adj[l[i]].push(l[i + 1]); adj[l[i + 1]].push(l[i]); }
      if (i + 2 < l.length) { jmp[l[i]].push([l[i + 1], l[i + 2]]); jmp[l[i + 2]].push([l[i + 1], l[i]]); }
    }
    const start = (target) => { const b = Array(N).fill(0); for (const i of board.tigers) b[i] = T; return { b, hand: board.goats, cap: 0, turn: G, target }; };

    // A move is [from, to, over]; from -1 places a goat, over -1 captures nothing.
    function gen(s) {
      const r = [], b = s.b;
      if (s.turn === G) {
        if (s.hand) { for (let i = 0; i < N; i++) if (!b[i]) r.push([-1, i, -1]); }
        else for (let i = 0; i < N; i++) if (b[i] === G) for (const j of adj[i]) if (!b[j]) r.push([i, j, -1]);
      } else {
        for (let i = 0; i < N; i++) if (b[i] === T) for (const [o, t] of jmp[i]) if (b[o] === G && !b[t]) r.push([i, t, o]);
        for (let i = 0; i < N; i++) if (b[i] === T) for (const j of adj[i]) if (!b[j]) r.push([i, j, -1]);
      }
      return r;
    }
    function make(s, m) { const [f, t, o] = m; if (f < 0) s.hand--; else s.b[f] = 0; s.b[t] = s.turn; if (o >= 0) { s.b[o] = 0; s.cap++; } s.turn = 3 - s.turn; }
    function unmake(s, m) { const [f, t, o] = m; s.turn = 3 - s.turn; s.b[t] = 0; if (f < 0) s.hand++; else s.b[f] = s.turn; if (o >= 0) { s.b[o] = G; s.cap--; } }
    const winner = (s) => (s.cap >= s.target ? T : gen(s).length ? 0 : 3 - s.turn);
    const key = (s) => s.b.join('') + s.turn;

    // Replays a list of moves. Stops at the first move that isn't legal, so damaged saves are safe.
    function replay(moves, target) {
      const s = start(target), seen = {}, good = [];
      let quiet = 0, over = 0, tigers = 0, goats = 0;
      const ids = s.b.map((v) => (v ? 't' + tigers++ : 0));
      for (const m of moves) {
        if (over || !Array.isArray(m) || !gen(s).some((x) => x[0] === m[0] && x[1] === m[1] && x[2] === m[2])) break;
        const [f, t, o] = m;
        ids[t] = f < 0 ? 'g' + goats++ : ids[f]; if (f >= 0) ids[f] = 0; if (o >= 0) ids[o] = 0;
        make(s, m); good.push(m);
        over = winner(s);
        if (!s.hand) {
          const q = key(s); seen[q] = (seen[q] || 0) + 1; quiet = o >= 0 ? 0 : quiet + 1;
          if (!over) over = seen[q] >= 3 ? DRAW_SAME : quiet >= 100 ? DRAW_QUIET : 0;
        }
      }
      return { s, ids, seen, over, moves: good };
    }

    // Higher is better for tigers.
    function score(s) {
      let v = s.cap * 130, threats = 0; const b = s.b;
      for (let i = 0; i < N; i++) if (b[i] === T) {
        let m = 0;
        for (const j of adj[i]) if (!b[j]) m += 1 + adj[j].length * 0.15;
        for (const [o, t] of jmp[i]) if (!b[t] && b[o] === G) { threats++; m++; }
        v += m * 4; if (!m) v -= 70;
      }
      // Empty points the tigers can no longer walk to are safe ground for goats.
      const seen = new Uint8Array(N), q = [];
      for (let i = 0; i < N; i++) if (b[i] === T) { seen[i] = 1; q.push(i); }
      let reach = 0; while (q.length) for (const j of adj[q.pop()]) if (!seen[j] && !b[j]) { seen[j] = 1; reach++; q.push(j); }
      v += reach * 2;
      return v + (threats ? (s.turn === T ? 95 : 12 * threats) : 0);
    }
    let stop = 0, n = 0;
    function ab(s, d, a, z, ply) {
      if (s.cap >= s.target) return WIN - ply;
      if (!(++n & 255) && Date.now() > stop) throw 0;
      if (d <= 0) { const v = score(s); return s.turn === T && !gen(s).length ? -WIN + ply : v; }
      const ms = gen(s); if (!ms.length) return s.turn === T ? -WIN + ply : WIN - ply;
      const tiger = s.turn === T; let v = tiger ? -1e9 : 1e9;
      for (const m of ms) {
        make(s, m); let x; try { x = ab(s, d - 1, a, z, ply + 1); } finally { unmake(s, m); }
        if (tiger) { if (x > v) v = x; if (v > a) a = v; } else { if (x < v) v = x; if (v < z) z = v; }
        if (a >= z) break;
      }
      return v;
    }
    // Level 1 often plays at random, 2 looks two moves ahead, 3 looks as far as the time allows.
    function pick(s0, level, seen = {}, ms = 700) {
      const s = { ...s0, b: [...s0.b] }, sg = s.turn === T ? 1 : -1;
      const list = gen(s).map((m) => ({ m, v: 0, r: Math.random() })).sort((a, b) => a.r - b.r);
      if (level === 1 && Math.random() < 0.35) return list[0].m;
      stop = Date.now() + (level === 3 ? ms : 3000); const max = level === 3 ? 12 : level; let best = list[0].m;
      for (let d = 1; d <= max; d++) {
        try {
          let a = -1e9;
          for (const e of list) {
            make(s, e.m); const rep = (seen[key(s)] || 0) * 25;
            try { e.v = sg * ab(s, d - 1, sg > 0 ? a + rep : -1e9, sg > 0 ? 1e9 : -a - rep, 1) - rep; } finally { unmake(s, e.m); }
            if (e.v > a) { a = e.v; best = e.m; }
          }
          list.sort((x, y) => (y.m === best) - (x.m === best) || y.v - x.v); if (Math.abs(a) > WIN - 100) break;
        } catch (e) { if (e !== 0) throw e; break; }
      }
      return best;
    }
    return { ...board, N, adj, jmp, start, gen, make, unmake, winner, key, replay, pick };
  }
  return { T, G, DRAW_SAME, DRAW_QUIET, boards: { twin: engine(twinBoard()), peak: engine(peakBoard()), bagh: engine(baghBoard()) } };
})();
if (typeof module !== 'undefined') module.exports = PuliMeka;

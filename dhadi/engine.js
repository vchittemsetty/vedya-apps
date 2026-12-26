// Dhadi and Nine Men's Morris: rules and computer player. No screen code here.
// Points go round each square, outer square first: corner, side, corner, side...
const Dhadi = (() => {
  const DRAW_SAME = 3, DRAW_QUIET = 4, WIN = 100000;
  const P = [[0, 0], [3, 0], [6, 0], [6, 3], [6, 6], [3, 6], [0, 6], [0, 3], [1, 1], [3, 1], [5, 1], [5, 3], [5, 5], [3, 5], [1, 5], [1, 3], [2, 2], [3, 2], [4, 2], [4, 3], [4, 4], [3, 4], [2, 4], [2, 3]];
  // The ways to play. corners: lines join the corners of the squares, and count for a row of three.
  const STYLES = { dhadi: { men: 11, corners: false, fly: true }, nine: { men: 9, corners: false, fly: true } };
  const clean = (c) => {
    c = c && typeof c === 'object' ? c : {};
    const style = Object.keys(STYLES).includes(c.style) ? c.style : 'dhadi', d = STYLES[style];
    return { style, corners: style === 'nine' ? false : typeof c.corners === 'boolean' ? c.corners : d.corners, fly: typeof c.fly === 'boolean' ? c.fly : d.fly };
  };
  const bits = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };

  function board(corners) {
    const L = [], adj = P.map(() => []);
    for (let r = 0; r < 24; r += 8) for (let k = 0; k < 8; k += 2) L.push([r + k, r + k + 1, r + (k + 2) % 8]);
    for (let k = 0; k < 8; k++) if (k % 2 || corners) L.push([k, k + 8, k + 16]);
    for (const [a, b, c] of L) { adj[a].push(b); adj[b].push(a, c); adj[c].push(b); }
    const mills = L.map((l) => l.reduce((m, i) => m | 1 << i, 0));
    return { L, adj, mills, of: P.map((_, i) => mills.filter((m) => m & 1 << i)), near: adj.map((a) => a.reduce((m, i) => m | 1 << i, 0)) };
  }
  const boards = [board(false), board(true)], ALL = (1 << 24) - 1;

  // A position: the points each player holds (as bits), pieces still in hand, and whose turn it is (0 goes first).
  function game(settings) {
    const cfg = clean(settings), men = STYLES[cfg.style].men, B = boards[+cfg.corners], { adj, of, near, mills } = B;
    const start = () => ({ on: [0, 0], hand: [men, men], turn: 0 });
    const inMill = (own, i) => { for (const m of of[i]) if ((own & m) === m) return true; return false; };
    const flying = (s, p) => cfg.fly && !s.hand[p] && bits(s.on[p]) === 3;
    // Pieces in a row of three are safe, unless every piece is in one.
    function takeable(own) { let free = 0; for (let i = 0; i < 24; i++) if (own & 1 << i && !inMill(own, i)) free |= 1 << i; return free || own; }

    // A move is [from, to, taken]; from -1 places a piece, taken -1 takes nothing.
    function gen(s) {
      const r = [], p = s.turn, own = s.on[p], foe = s.on[1 - p], empty = ALL & ~(own | foe), fly = flying(s, p); let take = 0;
      const add = (f, t) => {
        const now = (f < 0 ? own : own & ~(1 << f)) | 1 << t;
        if (!inMill(now, t)) { r.push([f, t, -1]); return; }
        take = take || takeable(foe);
        if (!take) r.push([f, t, -1]); else for (let i = 0; i < 24; i++) if (take & 1 << i) r.push([f, t, i]);
      };
      if (s.hand[p]) { for (let t = 0; t < 24; t++) if (empty & 1 << t) add(-1, t); } else
        for (let f = 0; f < 24; f++) if (own & 1 << f) { const to = empty & (fly ? ALL : near[f]); if (to) for (let t = 0; t < 24; t++) if (to & 1 << t) add(f, t); }
      return r;
    }
    function make(s, [f, t, r]) { const p = s.turn; if (f < 0) s.hand[p]--; else s.on[p] &= ~(1 << f); s.on[p] |= 1 << t; if (r >= 0) s.on[1 - p] &= ~(1 << r); s.turn = 1 - p; }
    function unmake(s, [f, t, r]) { const p = s.turn = 1 - s.turn; s.on[p] &= ~(1 << t); if (f < 0) s.hand[p]++; else s.on[p] |= 1 << f; if (r >= 0) s.on[1 - p] |= 1 << r; }
    function stuck(s) {
      const p = s.turn, empty = ALL & ~(s.on[0] | s.on[1]); if (s.hand[p] || flying(s, p)) return !empty;
      for (let i = 0; i < 24; i++) if (s.on[p] & 1 << i && near[i] & empty) return false;
      return true;
    }
    // The player to move has lost if they have two pieces left or cannot move.
    const lost = (s) => bits(s.on[s.turn]) + s.hand[s.turn] < 3 || stuck(s);
    const key = (s) => { const h = s.hand[0] + s.hand[1]; return (h || (s.turn ? 23 : 0)) * 2 ** 48 + s.on[0] * 2 ** 24 + s.on[1]; };

    // Replays a list of moves. Stops at the first move that isn't legal, so damaged saves are safe.
    // over: 0 playing, 1 first player won, 2 second player won, 3 or 4 a draw.
    function replay(moves) {
      const s = start(), seen = {}, good = [], ids = Array(24).fill(0), n = [0, 0]; let quiet = 0, over = 0;
      for (const m of moves) {
        if (over || !Array.isArray(m) || !gen(s).some((x) => x[0] === m[0] && x[1] === m[1] && x[2] === m[2])) break;
        const [f, t, r] = m, p = s.turn;
        ids[t] = f < 0 ? 'ab'[p] + n[p]++ : ids[f]; if (f >= 0) ids[f] = 0; if (r >= 0) ids[r] = 0;
        make(s, m); good.push(m);
        if (lost(s)) over = p + 1;
        else if (!s.hand[0] && !s.hand[1]) {
          const q = key(s); seen[q] = (seen[q] || 0) + 1; quiet = r >= 0 ? 0 : quiet + 1;
          over = seen[q] >= 3 ? DRAW_SAME : quiet >= 100 ? DRAW_QUIET : 0;
        }
      }
      return { s, ids, seen, over, moves: good };
    }

    // How good a position is for the player to move.
    function side(s, p) {
      const own = s.on[p], foe = s.on[1 - p], empty = ALL & ~(own | foe); let v = (bits(own) + s.hand[p]) * 100;
      for (const m of mills) {
        const a = bits(own & m); if (a === 3) { v += 12; continue; }
        const gap = m & empty; if (a !== 2 || !gap) continue;
        // Two in a row matter most when a third piece can really get there.
        const i = 31 - Math.clz32(gap); v += s.hand[p] || flying(s, p) || near[i] & own & ~m ? 28 : 8;
      }
      for (let i = 0; i < 24; i++) if (own & 1 << i) { const go = bits(near[i] & empty); v += s.hand[p] ? adj[i].length * 2 : go ? go * 3 : -9; }
      return v;
    }
    const score = (s) => side(s, s.turn) - side(s, 1 - s.turn);

    let stop = 0, n = 0, table = new Map();
    const order = (ms, first) => ms.sort((a, b) => (b === first) - (a === first) || (b[2] >= 0) - (a[2] >= 0));
    function search(s, d, a, z, ply) {
      if (!(++n & 255) && Date.now() > stop) throw 0;
      if (lost(s)) return ply - WIN;
      if (d <= 0) return score(s);
      const k = key(s), hit = table.get(k), a0 = a; let first = null;
      const ms = gen(s);
      if (hit) {
        if (hit.d >= d && Math.abs(hit.v) < WIN - 200 && (hit.f === 0 || (hit.f > 0 ? hit.v >= z : hit.v <= a))) return hit.v;
        first = ms.find((m) => m[0] === hit.m[0] && m[1] === hit.m[1] && m[2] === hit.m[2]);
      }
      let v = -1e9, best = ms[0];
      for (const m of order(ms, first)) {
        make(s, m); let x; try { x = -search(s, d - 1, -z, -a, ply + 1); } finally { unmake(s, m); }
        if (x > v) { v = x; best = m; } if (v > a) a = v; if (a >= z) break;
      }
      if (table.size < 300000) table.set(k, { d, v, m: best, f: v >= z ? 1 : v <= a0 ? -1 : 0 });
      return v;
    }
    // Level 1 often plays at random, 2 looks two moves ahead, 3 looks as far as the time allows.
    function pick(s0, level, seen = {}, ms = 700) {
      const s = { on: [...s0.on], hand: [...s0.hand], turn: s0.turn };
      const list = gen(s).map((m) => ({ m, v: 0, r: Math.random() })).sort((a, b) => a.r - b.r);
      if (level === 1 && Math.random() < 0.35) return list[0].m;
      stop = Date.now() + (level === 3 ? ms : 3000); table = new Map(); const max = level === 3 ? 20 : level; let best = list[0].m;
      for (let d = 1; d <= max; d++) {
        try {
          let a = -1e9;
          for (const e of list) {
            make(s, e.m); const again = (seen[key(s)] || 0) * 25;
            try { e.v = -search(s, d - 1, -1e9, -a - again, 1) - again; } finally { unmake(s, e.m); }
            if (e.v > a) { a = e.v; best = e.m; }
          }
          list.sort((x, y) => (y.m === best) - (x.m === best) || y.v - x.v); if (Math.abs(a) > WIN - 200) break;
        } catch (e) { if (e !== 0) throw e; break; }
      }
      return best;
    }
    return { cfg, men, ...B, start, gen, make, unmake, lost, inMill, flying, takeable, key, replay, pick };
  }
  return { P, STYLES, DRAW_SAME, DRAW_QUIET, clean, game };
})();
if (typeof module !== 'undefined') module.exports = Dhadi;

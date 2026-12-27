// Chess and anti chess: rules and computer player. No screen code here.
// Squares are numbered 0 to 63 from the top left as White sees it: a8 is 0, h1 is 63. Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king; black ones are negative.
const Chess = (() => {
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  // How a game can end: 1 white won, 2 black won, and these draws.
  const DRAW_SAME = 3, DRAW_QUIET = 4, DRAW_STUCK = 5, DRAW_FEW = 6;
  const KINDS = ['chess', 'anti'], MATE = 100000;
  const clean = (c) => ({ kind: c && typeof c === 'object' && KINDS.includes(c.kind) ? c.kind : 'chess' });

  // Inside, the board has 16 columns, half of them off the edge, so leaving it is a single test (sq & 0x88).
  const wide = (i) => i + (i & 56), small = (sq) => (sq + (sq & 7)) >> 1;
  const KNIGHT = [-33, -31, -18, -14, 14, 18, 31, 33], DIAGONAL = [-17, -15, 15, 17], STRAIGHT = [-16, -1, 1, 16], ALL = [...DIAGONAL, ...STRAIGHT];
  const STEPS = [null, null, KNIGHT, DIAGONAL, STRAIGHT, ALL, ALL];
  const A8 = 0, E8 = 4, H8 = 7, A1 = 112, E1 = 116, H1 = 119;
  // Castling rights: 1 and 2 are White's king and queen side, 4 and 8 Black's. Anything moving from or to these squares ends them.
  const RIGHTS = new Uint8Array(128).fill(15); RIGHTS[E1] = 12; RIGHTS[H1] = 14; RIGHTS[A1] = 13; RIGHTS[E8] = 3; RIGHTS[H8] = 11; RIGHTS[A8] = 7;

  // Random numbers that stand for a position, always the same ones.
  let seed = 20261226; const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const table2 = (n) => { const t = new Int32Array(n); for (let i = 0; i < n; i++) t[i] = rnd(); return t; };
  const Z1 = table2(13 * 128), Z2 = table2(13 * 128), ZC1 = table2(16), ZC2 = table2(16), ZE1 = table2(128), ZE2 = table2(128), ZT1 = rnd(), ZT2 = rnd();

  // A move inside: from, to << 7, new piece << 14, kind << 17 (1 en passant, 2 castling, 3 pawn two steps).
  const from = (m) => m & 127, to = (m) => m >> 7 & 127, promo = (m) => m >> 14 & 7, kindOf = (m) => m >> 17;
  const out = (m) => [small(from(m)), small(to(m)), promo(m)];

  // What a piece is worth to the computer on each square, early and late in the game. Seen from White's side.
  const WORTH = [0, 100, 325, 335, 500, 975, 0], EARLY = new Int16Array(7 * 128), LATE = new Int16Array(7 * 128);
  for (let i = 0; i < 64; i++) {
    const sq = wide(i), y = 7 - (i >> 3), x = i & 7, mid = 3.5 - Math.abs(x - 3.5), up = 3.5 - Math.abs(y - 3.5), centre = mid + up; // centre: 0 in a corner, 6 in the middle
    const set = (p, a, b) => { EARLY[p * 128 + sq] = WORTH[p] + Math.round(a); LATE[p * 128 + sq] = WORTH[p] + Math.round(b); };
    set(P, [0, 0, 2, 8, 16, 30, 55, 0][y] + (mid >= 3 ? (y === 1 ? -14 : y === 3 ? 18 : 6) : mid === 2 ? 2 : 0), [0, 5, 8, 16, 32, 60, 95, 0][y]);
    set(N, centre * 9 - 38 - (y === 0 ? 8 : 0), centre * 7 - 30);
    set(B, centre * 4 - 12 - (y === 0 ? 10 : 0) + (y === 1 && (x === 1 || x === 6) ? 12 : 0), centre * 3 - 9);
    set(R, (y === 6 ? 18 : 0) + (y === 0 ? mid * 3 - 4 : 0), y === 6 ? 12 : 0);
    set(Q, centre * 1.5 - 4 - (y > 1 && y < 5 ? 3 : 0), centre * 5 - 15);
    set(K, y === 0 ? [22, 32, 12, -8, -4, -8, 34, 24][x] : -18 - y * 14 - mid * 4, centre * 11 - 38);
  }

  function game(settings) {
    const cfg = clean(settings), ANTI = cfg.kind === 'anti';

    // ---- The position: b the pieces, turn 0 white or 1 black, rights to castle, ep the square a pawn just skipped, half the moves since a pawn moved or a piece was taken. ----
    const blank = () => ({ b: new Int8Array(128), turn: 0, rights: 0, ep: -1, half: 0, king: [-1, -1], h1: 0, h2: 0 });
    const zi = (v, sq) => (v + 6) * 128 + sq;
    function rehash(s) {
      s.h1 = s.turn ? ZT1 : 0; s.h2 = s.turn ? ZT2 : 0; s.king = [-1, -1];
      for (let i = 0; i < 64; i++) { const sq = wide(i), v = s.b[sq]; if (!v) continue; s.h1 ^= Z1[zi(v, sq)]; s.h2 ^= Z2[zi(v, sq)]; if (v === K) s.king[0] = sq; else if (v === -K) s.king[1] = sq; }
      s.h1 ^= ZC1[s.rights]; s.h2 ^= ZC2[s.rights]; if (s.ep >= 0) { s.h1 ^= ZE1[s.ep]; s.h2 ^= ZE2[s.ep]; }
      return s;
    }
    // Reads the usual one-line description of a position (FEN). Used by the lessons and the tests.
    function read(text) {
      const s = blank(), [rows, turn, rights, ep, half] = text.split(' '); let i = 0;
      for (const c of rows) if (c === '/') continue; else if (c >= '1' && c <= '8') i += +c; else { const v = '.pnbrqk'.indexOf(c.toLowerCase()); s.b[wide(i++)] = c === c.toLowerCase() ? -v : v; }
      s.turn = turn === 'b' ? 1 : 0; for (const c of rights || '') s.rights |= { K: 1, Q: 2, k: 4, q: 8 }[c] || 0;
      if (ep && ep !== '-') s.ep = wide((8 - ep[1]) * 8 + ep.charCodeAt(0) - 97);
      s.half = +half || 0; return rehash(s);
    }
    const start = () => read('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w ' + (ANTI ? '-' : 'KQkq'));

    function attacked(b, sq, by) { // by: 1 white, -1 black
      let t = sq + 16 * by; if (!(t - 1 & 0x88) && b[t - 1] === by * P) return true; if (!(t + 1 & 0x88) && b[t + 1] === by * P) return true;
      for (const d of KNIGHT) { t = sq + d; if (!(t & 0x88) && b[t] === by * N) return true; }
      for (let k = 0; k < 8; k++) {
        const d = ALL[k], slide = by * (k < 4 ? B : R); t = sq + d; if (t & 0x88) continue; if (b[t] === by * K) return true;
        for (; !(t & 0x88); t += d) { const v = b[t]; if (v) { if (v === slide || v === by * Q) return true; break; } }
      }
      return false;
    }
    const inCheck = (s, p = s.turn) => !ANTI && attacked(s.b, s.king[p], p ? 1 : -1);

    // Every move the pieces can make, before asking whether the king is left in danger. takes: only moves that take something, or make a queen.
    function gen(s, takes, r) {
      const { b, turn } = s, me = turn ? -1 : 1, last = turn ? 7 : 0, home = turn ? 1 : 6;
      const pawn = (f, t, k) => { if (t >> 4 !== last) r.push(f | t << 7 | k << 17); else for (let p = ANTI ? K : Q; p >= (takes && !ANTI ? Q : N); p--) r.push(f | t << 7 | p << 14); };
      for (let f = 0; f < 120; f = f + 9 & ~8) {
        const v = b[f] * me; if (v <= 0) continue;
        if (v === P) {
          const up = f - 16 * me;
          for (const t of [up - 1, up + 1]) if (!(t & 0x88)) { if (b[t] * me < 0) pawn(f, t, 0); else if (t === s.ep) pawn(f, t, 1); }
          if (!b[up] && (!takes || up >> 4 === last)) { pawn(f, up, 0); if (f >> 4 === home && !takes && !b[up - 16 * me]) pawn(f, up - 16 * me, 3); }
          continue;
        }
        const slides = v >= B && v <= Q;
        for (const d of STEPS[v]) for (let t = f + d; !(t & 0x88); t += d) {
          const x = b[t] * me; if (x > 0) break;
          if (x < 0 || !takes) r.push(f | t << 7); if (x || !slides) break;
        }
      }
      if (!ANTI && !takes && s.rights & (turn ? 12 : 3)) {
        const k = turn ? E8 : E1, foe = -me, right = turn ? s.rights >> 2 : s.rights;
        if (right & 1 && !b[k + 1] && !b[k + 2] && !attacked(b, k, foe) && !attacked(b, k + 1, foe)) r.push(k | k + 2 << 7 | 2 << 17);
        if (right & 2 && !b[k - 1] && !b[k - 2] && !b[k - 3] && !attacked(b, k, foe) && !attacked(b, k - 1, foe)) r.push(k | k - 2 << 7 | 2 << 17);
      }
      return r;
    }
    const isTake = (s, m) => s.b[to(m)] !== 0 || kindOf(m) === 1;

    function put(s, sq, v) { const old = s.b[sq]; if (old) { s.h1 ^= Z1[zi(old, sq)]; s.h2 ^= Z2[zi(old, sq)]; } s.b[sq] = v; if (v) { s.h1 ^= Z1[zi(v, sq)]; s.h2 ^= Z2[zi(v, sq)]; if (v === K) s.king[0] = sq; else if (v === -K) s.king[1] = sq; } }
    // Makes a move and returns what is needed to take it back.
    function make(s, m) {
      const f = from(m), t = to(m), k = kindOf(m), v = s.b[f], me = v > 0 ? 1 : -1, was = { taken: s.b[t], v, rights: s.rights, ep: s.ep, half: s.half, h1: s.h1, h2: s.h2, k0: s.king[0], k1: s.king[1] };
      if (s.ep >= 0) { s.h1 ^= ZE1[s.ep]; s.h2 ^= ZE2[s.ep]; s.ep = -1; }
      s.half = v === me * P || was.taken || k === 1 ? 0 : s.half + 1;
      put(s, f, 0); put(s, t, promo(m) ? me * promo(m) : v);
      if (k === 1) put(s, t + 16 * me, 0);
      else if (k === 2) { const a = t > f ? f + 3 : f - 4; put(s, t > f ? f + 1 : f - 1, s.b[a]); put(s, a, 0); }
      else if (k === 3) { s.ep = (f + t) >> 1; s.h1 ^= ZE1[s.ep]; s.h2 ^= ZE2[s.ep]; }
      const rights = s.rights & RIGHTS[f] & RIGHTS[t]; if (rights !== s.rights) { s.h1 ^= ZC1[s.rights] ^ ZC1[rights]; s.h2 ^= ZC2[s.rights] ^ ZC2[rights]; s.rights = rights; }
      s.turn ^= 1; s.h1 ^= ZT1; s.h2 ^= ZT2; return was;
    }
    function unmake(s, m, was) {
      const f = from(m), t = to(m), k = kindOf(m), me = was.v > 0 ? 1 : -1, b = s.b;
      b[f] = was.v; b[t] = was.taken;
      if (k === 1) b[t + 16 * me] = -me * P; else if (k === 2) { const a = t > f ? f + 3 : f - 4, c = t > f ? f + 1 : f - 1; b[a] = b[c]; b[c] = 0; }
      s.rights = was.rights; s.ep = was.ep; s.half = was.half; s.h1 = was.h1; s.h2 = was.h2; s.king[0] = was.k0; s.king[1] = was.k1; s.turn ^= 1;
    }
    // The moves the rules allow. In anti chess, a player who can take must take.
    function legal(s) {
      const all = gen(s, false, []);
      if (ANTI) { const t = all.filter((m) => isTake(s, m)); return t.length ? t : all; }
      return all.filter((m) => { const was = make(s, m), ok = !inCheck(s, 1 - s.turn); unmake(s, m, was); return ok; });
    }

    // Too few pieces for anyone to win.
    function few(s) {
      const n = [0, 0]; let shades = 0, other = 0; const by = [0, 0];
      for (let i = 0; i < 64; i++) { const v = s.b[wide(i)], a = Math.abs(v); if (!v || (a === K && !ANTI)) continue; const shade = 1 << ((i >> 3) + i & 1); n[a === N ? 0 : 1]++; if (a === B) { shades |= shade; by[v > 0 ? 0 : 1] |= shade; } else if (a !== N) other = 1; }
      if (other) return false;
      if (ANTI) return !n[0] && by[0] > 0 && by[1] > 0 && !(by[0] & by[1]); // only bishops left, and they can never meet
      return n[0] + n[1] <= 1 || (!n[0] && shades !== 3);
    }
    // Two positions are the same if the pieces, the turn and the possible moves are.
    function same(s, moves) { return s.b.join('') + s.turn + s.rights + (s.ep >= 0 && moves.some((m) => kindOf(m) === 1) ? 'e' + s.ep : ''); }
    function ending(s, moves) {
      if (!moves.length) return ANTI ? s.turn + 1 : inCheck(s) ? 2 - s.turn : DRAW_STUCK;
      return few(s) ? DRAW_FEW : s.half >= 100 ? DRAW_QUIET : 0;
    }

    // Replays a list of moves [from, to, new piece]. Stops at the first move that isn't legal, so damaged saves are safe.
    // ids follow each piece around the board, so the screen can slide it. gone lists the pieces taken, in order.
    function replay(moves, first) {
      const s = first ? read(first) : start(), good = [], seen = {}, past = [], ids = Array(64).fill(0), gone = [];
      for (let i = 0; i < 64; i++) if (s.b[wide(i)]) ids[i] = 'p' + i;
      let can = legal(s), over = ending(s, can); seen[same(s, can)] = 1;
      for (const m of moves) {
        const x = !over && Array.isArray(m) ? can.find((c) => { const o = out(c); return o[0] === m[0] && o[1] === m[1] && o[2] === m[2]; }) : undefined;
        if (x === undefined) break;
        const [f, t] = m, k = kindOf(x), hit = k === 1 ? (f & 56) + (t & 7) : t, v = s.b[wide(hit)];
        if (v && k !== 2) { gone.push(v); ids[hit] = 0; }
        past.push([s.h1, s.h2]); make(s, x); good.push([m[0], m[1], m[2]]);
        ids[t] = ids[f]; ids[f] = 0; if (k === 2) { const a = t > f ? f + 3 : f - 4; ids[(f + t) / 2] = ids[a]; ids[a] = 0; }
        can = legal(s); const q = same(s, can); seen[q] = (seen[q] || 0) + 1;
        over = ending(s, can) || (seen[q] >= 3 ? DRAW_SAME : 0);
      }
      return { s, over, moves: good, ids, gone, past, can: over ? [] : can.map(out), board: Array.from({ length: 64 }, (_, i) => s.b[wide(i)]), check: inCheck(s) ? small(s.king[s.turn]) : -1 };
    }

    // ---- The computer player ----
    // How good a position is for the player to move.
    function score(s) {
      const b = s.b; let early = 0, late = 0, big = 0; const pawns = [new Uint8Array(10), new Uint8Array(10)], far = [new Uint8Array(10).fill(9), new Uint8Array(10)], bishops = [0, 0], rooks = [];
      for (let i = 0; i < 120; i = i + 9 & ~8) {
        const v = b[i]; if (!v) continue;
        const me = v > 0 ? 1 : -1, a = v * me, q = a * 128 + (me > 0 ? i : i ^ 112); early += me * EARLY[q]; late += me * LATE[q];
        if (a === P) { const x = (i & 7) + 1, y = i >> 4; if (me > 0) { pawns[0][x]++; if (y < far[0][x]) far[0][x] = y; } else { pawns[1][x]++; if (y > far[1][x]) far[1][x] = y; } continue; }
        if (a < K) { big += a === Q ? 4 : a === R ? 2 : 1;
          if (a === B) bishops[me > 0 ? 0 : 1]++; else if (a === R) rooks.push(i, me);
          if (a !== N) { let n = 0; for (const d of STEPS[a]) for (let t = i + d; !(t & 0x88); t += d) { n++; if (b[t]) break; } n *= a === B ? 4 : a === R ? 3 : 1; early += me * n; late += me * n; }
        }
      }
      for (const me of [1, -1]) {
        const p = me > 0 ? 0 : 1, own = pawns[p], foe = pawns[1 - p];
        if (bishops[p] > 1) { early += me * 30; late += me * 45; }
        for (let x = 1; x < 9; x++) {
          if (!own[x]) continue; if (own[x] > 1) { early -= me * 10; late -= me * 18; } if (!own[x - 1] && !own[x + 1]) { early -= me * 12; late -= me * 12; }
          // A pawn that no enemy pawn can stop any more.
          const y = far[p][x]; let free = true; for (let z = x - 1; z <= x + 1; z++) if (foe[z] && (me > 0 ? back(b, z, -P, y, -1) : back(b, z, P, y, 1))) free = false;
          if (free) { const went = me > 0 ? 6 - y : y - 1; early += me * went * 8; late += me * (went * went * 5 + 10); }
        }
        const k = s.king[p]; if (k >= 0 && big > 6) { const x = (k & 7) + 1; let bare = 0; for (let z = Math.max(1, x - 1); z <= Math.min(8, x + 1); z++) if (!own[z]) bare++; early -= me * bare * 16; }
      }
      for (let i = 0; i < rooks.length; i += 2) { const x = (rooks[i] & 7) + 1, p = rooks[i + 1] > 0 ? 0 : 1; if (!pawns[p][x]) { early += rooks[i + 1] * (pawns[1 - p][x] ? 12 : 26); late += rooks[i + 1] * 10; } }
      const part = Math.min(24, big), v = (early * part + late * (24 - part)) / 24; return Math.round(s.turn ? -v : v) + 10;
    }
    // Is there an enemy pawn on file z that is still ahead of row y? dir: the way our own pawn looks.
    function back(b, z, pawn, y, dir) { for (let r = y + dir; r > 0 && r < 7; r += dir) if (b[r * 16 + z - 1] === pawn) return true; return false; }

    // Anti chess: fewer pieces is better, and so is having a choice of moves while the other player has none.
    const BURDEN = [0, 100, 85, 95, 105, 120, 75];
    function antiScore(s) {
      const b = s.b; let v = 0; const n = [0, 0], go = [0, 0];
      for (let i = 0; i < 120; i = i + 9 & ~8) {
        const x = b[i]; if (!x) continue; const p = x > 0 ? 0 : 1, me = p ? -1 : 1, a = x * me; n[p]++; v -= me * BURDEN[a];
        if (a === P) { if (!b[i - 16 * me]) go[p]++; const y = p ? i >> 4 : 7 - (i >> 4); v += me * y * 3; continue; }
        let c = 0; const slides = a >= B && a <= Q; for (const d of STEPS[a]) for (let t = i + d; !(t & 0x88) && !b[t]; t += d) { c++; if (!slides) break; } go[p] += Math.min(c, 6);
      }
      v += (Math.min(go[0], 24) - Math.min(go[1], 24)) * 5 + (n[1] <= 2 ? -40 : 0) + (n[0] <= 2 ? 40 : 0);
      return s.turn ? -v : v;
    }

    const SIZE = 1 << 18; let tKey, tMove, tScore, tInfo; // positions already looked at
    let stop = 0, nodes = 0, killers = [], history = new Int32Array(1 << 14), line = [];
    const tick = () => { if (!(++nodes & 1023) && Date.now() > stop) throw 0; };
    // The best-looking moves first, so the rest can be skipped sooner.
    function rank(s, ms, first, ply) {
      const b = s.b, k = killers[ply] || [], v = ms.map((m) => (m === first ? 1e9 : isTake(s, m) || promo(m) === Q ? 1e8 + (ANTI ? 0 : Math.abs(b[to(m)]) * 100 - Math.abs(b[from(m)]) + promo(m) * 90) : m === k[0] ? 9e7 : m === k[1] ? 8e7 : history[m & 16383]));
      return ms.map((_, i) => i).sort((x, y) => v[y] - v[x]).map((i) => ms[i]);
    }
    // Follows captures to the end, so a position is never judged halfway through an exchange.
    function quiet(s, a, z, ply) {
      tick(); const check = ply < 40 && inCheck(s); let best = check ? ply - MATE : score(s), any = false;
      if (!check) { if (best >= z || ply > 60) return best; if (best > a) a = best; }
      for (const m of rank(s, gen(s, !check, []), 0, 99)) {
        if (!check && best + 200 + WORTH[Math.abs(s.b[to(m)])] + (promo(m) ? 900 : 0) < a) continue;
        const was = make(s, m); if (inCheck(s, 1 - s.turn)) { unmake(s, m, was); continue; }
        any = true; let v; try { v = -quiet(s, -z, -a, ply + 1); } finally { unmake(s, m, was); }
        if (v > best) { best = v; if (v > a) a = v; if (a >= z) break; }
      }
      return best;
    }
    function search(s, d, a, z, ply, nullOk = true) {
      tick();
      for (let i = line.length - 2; i >= 0 && i >= line.length - s.half; i -= 2) if (line[i][0] === s.h1 && line[i][1] === s.h2) return 0; // been here before: a draw
      if (s.half >= 100) return 0;
      const check = inCheck(s); if (check && ply < 40) d++;
      if (d <= 0 && !ANTI) return quiet(s, a, z, ply);
      const slot = s.h1 & SIZE - 1, hit = tKey[slot] === s.h2; let first = 0; const a0 = a;
      if (hit) { first = tMove[slot]; const info = tInfo[slot], v = tScore[slot], f = info & 3; if (info >> 2 >= d && Math.abs(v) < MATE - 500 && (f === 0 || (f === 1 ? v >= z : v <= a))) return v; }
      let ms;
      if (ANTI) {
        ms = legal(s); if (!ms.length) return MATE - ply;
        // A forced reply costs no thinking time, so long chains of taking are followed to the end.
        if (ms.length === 1 && ply < 50) d++; else if (d <= 0 && !(isTake(s, ms[0]) && ply < 24 && d > -4)) return antiScore(s);
      } else {
        // If passing the turn still wins, a real move will too.
        if (nullOk && !check && d >= 3 && z < MATE - 500 && strong(s) && score(s) >= z) {
          const ep = s.ep, h1 = s.h1, h2 = s.h2, half = s.half; line.push([h1, h2]); if (ep >= 0) { s.h1 ^= ZE1[ep]; s.h2 ^= ZE2[ep]; } s.ep = -1; s.turn ^= 1; s.h1 ^= ZT1; s.h2 ^= ZT2; s.half = 0; let v;
          try { v = -search(s, d - 3, -z, -z + 1, ply + 1, false); } finally { line.pop(); s.ep = ep; s.h1 = h1; s.h2 = h2; s.turn ^= 1; s.half = half; }
          if (v >= z) return v > MATE - 500 ? z : v;
        }
        ms = gen(s, false, []);
      }
      let best = -1e9, move = 0, n = 0;
      for (const m of rank(s, ms, first, ply)) {
        const loud = isTake(s, m) || promo(m) > 0; line.push([s.h1, s.h2]); const was = make(s, m);
        if (!ANTI && inCheck(s, 1 - s.turn)) { unmake(s, m, was); line.pop(); continue; }
        let v; n++;
        try {
          if (n === 1) v = -search(s, d - 1, -z, -a, ply + 1);
          else {
            const less = d >= 3 && n > 4 && !loud && !check ? (n > 14 ? 2 : 1) : 0;
            v = -search(s, d - 1 - less, -a - 1, -a, ply + 1);
            if (v > a && (less || v < z)) v = -search(s, d - 1, -z, -a, ply + 1);
          }
        } finally { unmake(s, m, was); line.pop(); }
        if (v > best) { best = v; move = m; if (v > a) a = v; }
        if (a >= z) { if (!loud) { const k = killers[ply] || (killers[ply] = [0, 0]); if (k[0] !== m) { k[1] = k[0]; k[0] = m; } history[m & 16383] += d * d; } break; }
      }
      if (!n) return check ? ply - MATE : 0;
      tKey[slot] = s.h2; tMove[slot] = move; tScore[slot] = best; tInfo[slot] = Math.max(0, d) << 2 | (best >= z ? 1 : best <= a0 ? 2 : 0);
      return best;
    }
    const strong = (s) => { const me = s.turn ? -1 : 1; for (let i = 0; i < 120; i = i + 9 & ~8) { const v = s.b[i] * me; if (v > P && v < K) return true; } return false; };

    // Easy looks one move ahead and misjudges a lot, medium looks two or three ahead, hard looks as far as the time allows.
    // now: what replay returned. Returns a move as [from, to, new piece].
    const LEVELS = ANTI ? { 1: [1, 400], 2: [2, 40], 3: [40, 0] } : { 1: [1, 240], 2: [2, 70], 3: [40, 0] };
    function pick(now, level, ms = 1000) {
      const s = { ...now.s, b: Int8Array.from(now.s.b), king: [...now.s.king] }, [deep, slip] = LEVELS[level], begun = Date.now();
      let list = legal(s).map((m) => ({ m, v: 0, r: Math.random() })).sort((x, y) => x.r - y.r); if (list.length < 2) return out(list[0].m);
      stop = begun + (level === 3 ? ms : 3000); nodes = 0; killers = []; history.fill(0); line = now.past.map((h) => [...h]);
      if (!tKey) { tKey = new Int32Array(SIZE); tMove = new Int32Array(SIZE); tScore = new Int32Array(SIZE); tInfo = new Int32Array(SIZE); } else { tKey.fill(0); tInfo.fill(0); }
      let best = list[0], d = 1;
      for (; d <= deep; d++) {
        try {
          let a = -1e9, top = null;
          for (const e of list) {
            line.push([s.h1, s.h2]); const was = make(s, e.m); let v;
            try {
              if (slip || !top) v = -search(s, d - 1, -1e9, 1e9, 1); else { v = -search(s, d - 1, -a - 1, -a, 1); if (v > a) v = -search(s, d - 1, -1e9, -a, 1); }
            } finally { unmake(s, e.m, was); line.pop(); }
            e.v = v; if (v > a) { a = v; top = e; best = e; }
          }
          list.sort((x, y) => (y === top) - (x === top) || y.v - x.v); if (Math.abs(a) > MATE - 500) break;
        } catch (e) { if (e !== 0) throw e; break; }
        if (level === 3 && Date.now() - begun > ms * 0.55) break;
      }
      // A weaker player sees every move as a little better or worse than it is, but never misses a win in one.
      if (slip && best.v < MATE - 3) { let a = -1e9; for (const e of list) { const v = e.v + Math.random() * slip; if (v > a) { a = v; best = e; } } }
      last = { depth: d, nodes, v: best.v }; return out(best.m);
    }
    let last = null;
    return { cfg, start, read, replay, pick, legal, make, unmake, get last() { return last; } };
  }
  return { KINDS, DRAW_SAME, DRAW_QUIET, DRAW_STUCK, DRAW_FEW, clean, game };
})();
if (typeof module !== 'undefined') module.exports = Chess;

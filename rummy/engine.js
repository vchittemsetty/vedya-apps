// 13 card rummy: the cards, the rules, the count and the computer players. Knows nothing about the screen.
// A game is its settings, a secret seed and a list of moves. Everything else is worked out from those three.
// Nobody is ever sent the seed or the list of moves: each player gets only view(), what their own eyes would see.
const Rummy = (() => {
  // Cards are 0 to 105: two packs of 52 with one printed joker each. In a pack, 0 to 51 are suit * 13 + rank (ace is 0) and 52 is the joker.
  const CARDS = 106, HAND = 13, MOST = 6, CAP = 80, DROP = 20, LATE = 40;
  const PASS = 0, DRAW = 1, TAKE = 2, FOLD = 3, THROW = 100, SHOW = 300;
  const kind = (id) => id % 53, joker = (id) => kind(id) === 52, suit = (id) => Math.floor(kind(id) / 13), rank = (id) => (joker(id) ? -1 : kind(id) % 13);
  // A printed joker turned up makes the aces wild.
  const wildRank = (id) => (joker(id) ? 0 : rank(id));
  const isWild = (id, w) => joker(id) || rank(id) === w;
  const points = (id, w) => (isWild(id, w) ? 0 : rank(id) === 0 || rank(id) > 8 ? 10 : rank(id) + 1);

  const whole = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d);
  function clean(c) {
    c = c && typeof c === 'object' ? c : {};
    const players = whole(c.players, 2, MOST, 2);
    // limit: 0 for a single deal, or the score that puts a player out.
    return { players, limit: [0, 101, 201].includes(c.limit) ? c.limit : 0, first: whole(c.first, 0, players - 1, 0) };
  }

  // ---- Shuffling ----
  const newSeed = () => [...crypto.getRandomValues(new Uint32Array(4))];
  const goodSeed = (s) => Array.isArray(s) && s.length === 4 && s.every((n) => Number.isInteger(n) && n >= 0 && n < 2 ** 32);
  // sfc32, started from the seed and the number of the shuffle, so every deal of a game is different.
  function chance(seed, n) {
    let [a, b, c, d] = seed; d = (d ^ Math.imul(n + 1, 0x9e3779b1)) | 0;
    const next = () => { const t = (((a + b) | 0) + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0; return t >>> 0; };
    for (let i = 0; i < 20; i++) next();
    return (k) => { const max = 2 ** 32 - (2 ** 32 % k); let v; do v = next(); while (v >= max); return v % k; };
  }
  function shuffle(list, r) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = r(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---- Groups ----
  // What a group of cards is: 'pure' (original sequence), 'run' (sequence with a joker), 'set' (triplet or four), or '' for none.
  function group(ids, w) {
    const n = ids.length; if (n < 3 || n > 13) return '';
    if (straight(ids, n) && !ids.some(joker)) return 'pure';
    const plain = ids.filter((c) => !isWild(c, w));
    if (plain.length && straight(plain, n)) return 'run';
    // Jokers alone can stand as a triplet.
    if (n < 5 && plain.every((c) => rank(c) === rank(plain[0])) && new Set(plain.map(suit)).size === plain.length) return 'set';
    return '';
  }
  // Same suit, no rank twice, and close enough to fit in n places in a row. The ace is below the 2 or above the king.
  function straight(ids, n) {
    if (ids.some((c) => joker(c) || suit(c) !== suit(ids[0]))) return false;
    const r = ids.map(rank); if (new Set(r).size !== r.length) return false;
    const fits = (a) => Math.max(...a) - Math.min(...a) < n;
    return fits(r) || (r.includes(0) && fits(r.map((x) => x || 13)));
  }

  const bits = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };
  // The best way to lay out up to 14 cards. points: what a loser pays. full: every card is in a proper group.
  // Paying: no original sequence, every card counts. An original but no second sequence, all but the original count. Both, only loose cards count.
  const known = new Map();
  function solve(hand, w) {
    const name = w + ':' + [...hand].sort((a, b) => a - b).join(); if (known.has(name)) return known.get(name);
    const n = hand.length, all = hand.map((c) => points(c, w)), total = all.reduce((a, b) => a + b, 0), melds = Array.from({ length: n }, () => []);
    // Longer sequences are the same as two short ones, so groups of 3 to 5 are enough.
    const grow = (from, picked, mask) => {
      if (picked.length > 2) { const g = group(picked, w); if (g) melds[Math.log2(mask & -mask)].push({ mask, g }); }
      if (picked.length < 5) for (let i = from; i < n; i++) grow(i + 1, [...picked, hand[i]], mask | (1 << i));
    };
    grow(0, [], 0);
    // Loose cards cost their points, and a little more each, so that the fewest are left over.
    const memo = new Map(), cost = all.map((p) => p * 20 + 1);
    const best = (at, mask, pure, runs) => {
      while (at < n && mask & (1 << at)) at++;
      if (at === n) return { v: pure && runs > 1 ? 0 : Infinity };
      const key = ((mask >>> at) * 16 + at) * 6 + pure * 3 + runs; const old = memo.get(key); if (old) return old;
      const skip = best(at + 1, mask, pure, runs); let r = { v: skip.v + cost[at], next: skip };
      for (const m of melds[at]) if (!(m.mask & mask)) { const t = best(at + 1, mask | m.mask, pure || m.g === 'pure' ? 1 : 0, Math.min(2, runs + (m.g !== 'set'))); if (t.v < r.v) r = { v: t.v, m, next: t }; }
      memo.set(key, r); return r;
    };
    let r = best(0, 0, 0, 0), out;
    const from = (list) => { const used = list.reduce((a, m) => a | m.mask, 0), pick = (mask) => hand.filter((_, i) => mask & (1 << i)); return { groups: list.map((m) => pick(m.mask)), loose: pick(((1 << n) - 1) & ~used) }; };
    if (r.v < Infinity) { const list = []; for (let x = r; x; x = x.next) if (x.m) list.push(x.m); const f = from(list); out = { points: Math.min(CAP, f.loose.reduce((a, c) => a + points(c, w), 0)), ...f, full: !f.loose.length, why: f.loose.length ? 'loose' : '' }; }
    // One original sequence on its own may still save more than the best complete pair.
    const sum = (m) => all.reduce((a, p, i) => a + (m.mask & (1 << i) ? p : 0), 0), pure = melds.flat().filter((m) => m.g === 'pure').sort((a, b) => sum(b) - sum(a))[0];
    if (pure && (!out || total - sum(pure) < out.points)) { const keep = out && out.full; if (!keep) out = { points: Math.min(CAP, total - sum(pure)), ...from([pure]), full: false, why: out ? 'loose' : 'second' }; }
    if (!out) out = { points: Math.min(CAP, total), groups: [], loose: [...hand], full: false, why: 'pure' };
    if (known.size > 4000) known.clear(); known.set(name, out); return out;
  }
  // The card to lay aside so that the other thirteen are complete, or -1.
  function winner(hand, w) { for (const c of [...hand].sort((a, b) => points(b, w) - points(a, w))) if (solve(hand.filter((x) => x !== c), w).full) return c; return -1; }
  // A tidy layout to show a player. Loose cards that nearly fit stand together.
  function arrange(hand, w) {
    const s = solve(hand, w); let left = s.loose; const groups = s.groups.map((g) => inOrder(g, w));
    if (s.why === 'second' || s.why === 'pure') {
      // Not there yet, but groups that are made already are still worth seeing.
      for (;;) { let top = null; const c = left; for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) for (let k = j + 1; k < c.length; k++) { const g = [c[i], c[j], c[k]]; if (group(g, w) && g.filter((x) => isWild(x, w)).length < 2) { const v = g.reduce((a, x) => a + points(x, w), 0); if (!top || v > top.v) top = { g, v }; } } if (!top) break; groups.push(inOrder(top.g, w)); left = left.filter((x) => !top.g.includes(x)); }
    }
    const wild = left.filter((c) => isWild(c, w)); left = left.filter((c) => !isWild(c, w)).sort((a, b) => kind(a) - kind(b));
    for (let i = 0; i < left.length; i++) {
      const near = left.slice(i + 1).find((c) => kind(c) !== kind(left[i]) && straight([left[i], c], 3)) ?? left.slice(i + 1).find((c) => rank(c) === rank(left[i]) && suit(c) !== suit(left[i]));
      if (near !== undefined) { groups.push(inOrder([left[i], near], w)); left = left.filter((c, j) => j !== i && c !== near); i--; }
    }
    if (left.length) groups.push(left); if (wild.length) groups.push(wild); return groups;
  }
  // Cards of a group in the order people lay them, with jokers in the gaps they fill.
  function inOrder(ids, w) {
    const g = group(ids, w), by = (hi) => (a, b) => (hi && !rank(a) ? 13 : rank(a)) - (hi && !rank(b) ? 13 : rank(b)), hi = (a) => a.some((c) => rank(c) === 0) && a.some((c) => rank(c) > 6);
    if (g === 'pure') return [...ids].sort(by(hi(ids)));
    const wild = ids.filter((c) => isWild(c, w)), plain = ids.filter((c) => !isWild(c, w));
    if (g !== 'run') return [...plain.sort((a, b) => rank(a) - rank(b) || suit(a) - suit(b)), ...wild];
    const h = hi(plain), out = [], at = (c) => (h && !rank(c) ? 13 : rank(c)); plain.sort(by(h));
    plain.forEach((c, i) => { if (i) for (let k = at(plain[i - 1]) + 1; k < at(c); k++) out.push(wild.pop()); out.push(c); });
    while (wild.length) { if (at(out.findLast((c) => !isWild(c, w))) + (out.length - 1 - out.findLastIndex((c) => !isWild(c, w))) < 13) out.push(wild.pop()); else out.unshift(wild.pop()); }
    return out;
  }

  // ---- The game ----
  function start(c, seed) {
    const s = { seed, n: 0, deal: -1, shuffles: 0, turn: 0, lead: c.first, scores: Array(c.players).fill(0), out: Array(c.players).fill(false), over: false, order: [], result: null, last: null };
    deal(c, s); return s;
  }
  function deal(c, s) {
    s.deal++; const r = chance(s.seed, s.shuffles++), pack = shuffle(Array.from({ length: CARDS }, (_, i) => i), r);
    s.hands = s.out.map((o) => (o ? [] : pack.splice(0, HAND))); s.wild = pack.pop(); s.w = wildRank(s.wild); s.pile = [pack.pop()]; s.stock = pack;
    s.fresh = true; s.down = [...s.out]; s.drew = s.out.map(() => false); s.need = 'draw'; s.got = -1; s.from = ''; s.turn = s.lead; s.last = { k: 'deal', p: s.lead };
  }
  const active = (s) => s.down.map((d, i) => (d ? -1 : i)).filter((i) => i >= 0);
  const after = (s, p, gone) => { const n = gone.length; for (let i = 1; i <= n; i++) if (!gone[(p + i) % n]) return (p + i) % n; return p; };
  const canTake = (s) => s.pile.length > 0 && (s.fresh || !isWild(s.pile.at(-1), s.w));
  function ends(c, s, won, how) {
    const hands = s.hands.map((h, p) => {
      if (s.out[p]) return null;
      const x = solve(h, s.w), folded = s.down[p]; const pts = p === won ? 0 : folded ? s.paid[p] : x.points;
      // Cards of someone who dropped stay hidden, and so do the winner's when everyone else dropped.
      return folded || how === 'drop' ? { pts, folded, groups: [], loose: [] } : { pts, folded: false, groups: x.groups.map((g) => inOrder(g, s.w)), loose: [...x.loose].sort((a, b) => kind(a) - kind(b)) };
    });
    hands.forEach((h, p) => { if (h) s.scores[p] += h.pts; });
    s.result = { deal: s.deal, won, how, wild: s.wild, hands }; const was = [...s.out];
    if (c.limit) s.out = s.out.map((o, p) => o || s.scores[p] >= c.limit);
    // First out comes last. Those who go out together are placed by score.
    const gone = s.scores.map((v, p) => [v, p]).filter(([, p]) => (c.limit ? s.out[p] && !was[p] : p !== won)).sort((a, b) => b[0] - a[0]).map(([, p]) => p); s.order.push(...gone);
    if (!c.limit || s.out.filter((o) => !o).length === 1) { s.over = true; s.order.push(won); s.order.reverse(); s.turn = won; s.need = ''; s.result.over = true; return; }
    s.lead = after(s, s.lead, s.out); deal(c, s);
  }
  const legal = (s, m) => {
    if (s.over || !Number.isInteger(m)) return false;
    if (m === PASS) return true;
    if (s.need === 'draw') return m === DRAW || m === FOLD || (m === TAKE && canTake(s));
    const hand = s.hands[s.turn], c = m >= SHOW ? m - SHOW : m - THROW;
    if (c < 0 || c >= CARDS || !hand.includes(c)) return false;
    // The card just taken from the open pile can't go straight back.
    if (m < SHOW) return !(s.from === 'pile' && c === s.got);
    return solve(hand.filter((x) => x !== c), s.w).full;
  };
  function draw(s) {
    if (!s.stock.length) { const top = s.pile.pop(); s.stock = shuffle(s.pile, chance(s.seed, s.shuffles++)); s.pile = [top]; }
    s.got = s.stock.pop(); s.from = 'stock';
  }
  function step(c, s, m) {
    const p = s.turn, hand = s.hands[p]; s.n++; s.paid = s.paid || {};
    const lay = (card) => { hand.splice(hand.indexOf(card), 1); s.pile.push(card); s.fresh = false; s.need = 'draw'; s.got = -1; s.from = ''; s.turn = after(s, p, s.down); };
    if (m === PASS) {
      // Someone who has left: the room draws for them and throws a card.
      if (s.need === 'draw') { draw(s); hand.push(s.got); s.drew[p] = true; }
      const card = s.from === 'stock' ? s.got : hand.filter((x) => x !== s.got).sort((a, b) => points(b, s.w) - points(a, s.w))[0];
      lay(card); s.last = { k: 'pass', p, card }; return;
    }
    if (m === FOLD) {
      s.paid[p] = s.drew[p] ? LATE : DROP; s.down[p] = true; const left = active(s); s.last = { k: 'fold', p, n: s.paid[p] };
      if (left.length === 1) ends(c, s, left[0], 'drop'); else s.turn = after(s, p, s.down); return;
    }
    if (m === DRAW || m === TAKE) {
      if (m === DRAW) draw(s); else { s.got = s.pile.pop(); s.from = 'pile'; }
      hand.push(s.got); s.drew[p] = true; s.need = 'throw'; s.last = { k: m === DRAW ? 'draw' : 'take', p, ...(m === TAKE ? { card: s.got } : {}) }; return;
    }
    if (m >= SHOW) { hand.splice(hand.indexOf(m - SHOW), 1); s.last = { k: 'show', p }; ends(c, s, p, 'show'); return; }
    lay(m - THROW); s.last = { k: 'throw', p, card: m - THROW };
  }
  // The room asks several things about the same game, so the last one worked out is kept. Treat the answer as read only.
  let kept = null;
  function replay(c, seed, moves) {
    const name = JSON.stringify([c.players, c.limit, c.first, seed]);
    if (!kept || kept.name !== name || kept.moves.length > moves.length || kept.moves.some((m, i) => m !== moves[i])) kept = { name, moves: [], s: start(c, seed) };
    while (kept.moves.length < moves.length) { const m = moves[kept.moves.length]; if (!legal(kept.s, m)) break; step(c, kept.s, m); kept.moves.push(m); }
    return kept.s;
  }
  // Everything player p may know, and nothing else.
  function view(c, s, p) {
    const me = s.hands[p];
    return {
      n: s.n, deal: s.deal, players: c.players, limit: c.limit, me: p, turn: s.turn, need: s.need, over: s.over, order: [...s.order],
      hand: [...me], counts: s.hands.map((h) => h.length), down: [...s.down], drew: [...s.drew], out: [...s.out], scores: [...s.scores],
      stock: s.stock.length, pile: [...s.pile], wild: s.wild, w: s.w, canTake: canTake(s),
      got: s.turn === p ? s.got : -1, from: s.turn === p ? s.from : '', last: s.last && { ...s.last }, result: s.result,
    };
  }

  // ---- Computer players. They are given a view(), the same as anyone. ----
  // How many more cards each choice needs. Returns, for every card, the fewest still missing if that card is thrown.
  function missing(hand, w) {
    const n = hand.length, frag = { pure: [], run: [], set: [] }, plain = [], wilds = [];
    hand.forEach((c, i) => { (isWild(c, w) ? wilds : plain).push(i); });
    const add = (list, idx, wild) => { const ids = idx.map((i) => hand[i]), mask = idx.reduce((a, i) => a | (1 << i), 0), k = idx.length;
      if (straight(ids, 3)) list.push({ mask, k, x: 0, j: wild(idx) }); else if (straight(ids, 4)) list.push({ mask, k, x: 1, j: wild(idx) }); };
    const cards = hand.map((c, i) => i).filter((i) => !joker(hand[i])), count = (idx) => idx.filter((i) => wilds.includes(i)).length;
    const suits = [0, 1, 2, 3].map((s) => cards.filter((i) => suit(hand[i]) === s));
    for (const own of suits) { const go = (from, idx) => { if (idx.length > 1) { add(frag.pure, idx, count); if (!count(idx)) add(frag.run, idx, () => 0); } if (idx.length < 4) for (let q = from; q < own.length; q++) { const next = [...idx, own[q]]; if (straight(next.map((i) => hand[i]), 4)) go(q + 1, next); } }; go(0, []); }
    const ranks = new Map(); for (const i of plain) { const r = rank(hand[i]); ranks.set(r, [...(ranks.get(r) || []), i]); }
    for (const own of ranks.values()) { const go = (from, idx) => { if (idx.length > 1) frag.set.push({ mask: idx.reduce((a, i) => a | (1 << i), 0), k: idx.length, x: idx.length > 3 ? 1 : 0, j: 0 }); if (idx.length < 4) for (let q = from; q < own.length; q++) if (!idx.some((i) => suit(hand[i]) === suit(hand[own[q]]))) go(q + 1, [...idx, own[q]]); }; go(0, []); }
    const none = { mask: 0, k: 1, x: 0, j: 0, empty: true }, any = [...frag.run, ...frag.set].map((f, i) => ({ ...f, i })), least = Array(n).fill(99), J = wilds.length;
    const score = (a, b, c, d) => {
      const x = a.x + b.x + c.x + d.x; if (x > 1) return; const used = a.mask | b.mask | c.mask | d.mask, room = 13 - (a.k + b.k + c.k + d.k) - (3 + a.x - a.k), loose = n - bits(used) - (J - a.j), empty = [a, b, c, d].filter((f) => f.empty).length;
      for (let i = 0; i < n; i++) {
        if (used & (1 << i)) continue; const wild = wilds.includes(i), jk = J - a.j - (wild ? 1 : 0), spare = loose - (wild ? 0 : 1);
        // An empty place can be started with any loose card.
        const kept = a.k + b.k + c.k + d.k - Math.max(0, empty - Math.max(0, spare)) + Math.min(jk, room); if (13 - kept < least[i]) least[i] = 13 - kept;
      }
    };
    for (const a of [none, ...frag.pure]) for (const b of [none, ...frag.run]) { if (a.mask & b.mask || a.x + b.x > 1) continue; const ab = a.mask | b.mask, rest = any.filter((f) => !(f.mask & ab) && a.x + b.x + f.x < 2);
      score(a, b, none, none); for (let i = 0; i < rest.length; i++) { score(a, b, rest[i], none); for (let j = i + 1; j < rest.length; j++) if (!(rest[i].mask & rest[j].mask)) score(a, b, rest[i], rest[j]); } }
    // Cards that are in every good plan are never in the loose pile, so throwing them costs at least one more.
    const low = Math.min(...least); return least.map((v) => (v === 99 ? low + 2 : v));
  }
  // How handy a loose card is: the cards still about that would go with it.
  function useful(c, v, seen) {
    if (isWild(c, v.w)) return 99; let u = 0; const r = rank(c), left = (k) => 2 - (seen.get(k) || 0);
    for (const d of [-2, -1, 1, 2]) for (const q of r === 0 ? [r + d, 13 + d] : [r + d]) if (q >= 0 && q <= 13) u += left(suit(c) * 13 + (q % 13)) * (Math.abs(d) === 1 ? 1 : 0.6);
    for (let s = 0; s < 4; s++) if (s !== suit(c)) u += left(s * 13 + r) * 0.8;
    return u;
  }
  // level: 0 easy, 1 medium, 2 hard. r(n) is a random number below n. Returns a move.
  function think(v, level, r) {
    const { hand, w } = v, top = v.pile.at(-1);
    if (v.need === 'draw') {
      const now = Math.min(...missing([...hand, 52 + 53 * 9], w).slice(-1)); // the extra card is a stand-in that gets thrown
      // A hopeless hand is cheaper to drop, but only when more deals follow.
      if (level === 2 && v.limit && !v.drew[v.me] && now >= 8 && !hand.some((c) => isWild(c, w))) return FOLD;
      if (v.canTake) {
        if (isWild(top, w) && level) return TAKE;
        const with_ = missing([...hand, top], w); let gain = now - Math.min(...with_.slice(0, -1)); if (level === 0 && r(10) < 7) gain = 0;
        // Taking shows the others what you collect, so a card has to bring the hand closer.
        if (gain > 0) return TAKE;
      }
      return DRAW;
    }
    const done = winner(hand, w); if (done >= 0) return SHOW + done;
    const free = hand.filter((c) => !(v.from === 'pile' && c === v.got));
    if (level === 0 && r(10) < 5) { const s = solve(hand, w), l = s.loose.filter((c) => free.includes(c) && !isWild(c, w)); if (l.length) return THROW + l[r(l.length)]; }
    const m = missing(hand, w), seen = new Map(); for (const c of [...hand, ...v.pile, v.wild]) seen.set(kind(c), (seen.get(kind(c)) || 0) + 1);
    let list = free.map((c) => ({ c, d: m[hand.indexOf(c)] + (isWild(c, w) ? 5 : 0), u: useful(c, v, seen), p: points(c, w) }));
    const low = Math.min(...list.map((x) => x.d)); list = list.filter((x) => x.d === low);
    // Early on keep handy cards. Later get rid of high ones, in case someone shows.
    const late = Math.min(1, v.pile.length / (v.players * 8)); for (const x of list) x.v = x.u - x.p * (0.12 + 0.25 * late);
    list.sort((a, b) => a.v - b.v);
    if (level === 2 && list.length > 1) {
      // Count the unseen cards that would help each of the best few choices.
      // Only cards near the hand can help. Jokers help every choice alike. Slow devices stop early, with the choices counted so far.
      const near = (k) => hand.some((c) => !joker(c) && (k % 13 === rank(c) || (Math.floor(k / 13) === suit(c) && (Math.abs((k % 13) - rank(c)) < 4 || Math.abs((k % 13) - rank(c)) > 9)))), help = []; for (let k = 0; k < 52; k++) if (k % 13 !== w && (seen.get(k) || 0) < 2 && near(k)) help.push(k);
      const began = Date.now(), done2 = [];
      for (const x of list.slice(0, 4)) { const rest = hand.filter((c) => c !== x.c); x.o = 0; for (const k of help) if (Math.min(...missing([...rest, k + 53 * 9], w).slice(0, -1)) < low) x.o += 2 - (seen.get(k) || 0); done2.push(x); if (Date.now() - began > 150) break; }
      list = done2;
      list.sort((a, b) => b.o - a.o || a.v - b.v);
    }
    return THROW + list[0].c;
  }

  return { CARDS, HAND, MOST, CAP, DROP, LATE, PASS, DRAW, TAKE, FOLD, THROW, SHOW, kind, joker, suit, rank, isWild, wildRank, points, clean, newSeed, goodSeed, group, solve, winner, arrange, inOrder, start, step, legal, replay, view, missing, think };
})();
if (typeof module !== 'undefined') module.exports = Rummy;

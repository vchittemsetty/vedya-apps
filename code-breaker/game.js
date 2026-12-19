// Code Breaker rules, kept separate from the UI so they can be tested.
const CodeBreaker = {
  LEVELS: {
    easy: { pegs: 4, colors: 6, repeats: false, tries: 10 },
    normal: { pegs: 4, colors: 6, repeats: true, tries: 10 },
    hard: { pegs: 5, colors: 8, repeats: true, tries: 12 },
  },
  randInt(n) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % n;
  },
  makeCode({ pegs, colors, repeats }) {
    const pool = Array.from({ length: colors }, (_, i) => i);
    const code = [];
    for (let i = 0; i < pegs; i++) {
      if (repeats) code.push(this.randInt(colors));
      else code.push(pool.splice(this.randInt(pool.length), 1)[0]);
    }
    return code;
  },
  // black = right color, right spot; white = right color, wrong spot.
  score(code, guess) {
    let black = 0;
    const left = {}, want = {};
    for (let i = 0; i < code.length; i++) {
      if (guess[i] === code[i]) black++;
      else { left[code[i]] = (left[code[i]] || 0) + 1; want[guess[i]] = (want[guess[i]] || 0) + 1; }
    }
    let white = 0;
    for (const c in want) white += Math.min(want[c], left[c] || 0);
    return { black, white };
  },
};
if (typeof module !== 'undefined') module.exports = CodeBreaker;

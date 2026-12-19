// Problem generator for All-in-One Math. Answers are always whole numbers, never negative.
const MathGen = {
  SIGNS: { '+': '+', '-': '−', x: '×', '/': '÷' },
  randInt(lo, hi) { // inclusive
    const n = hi - lo + 1;
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return lo + (buf[0] % n);
  },
  make(op, max) {
    let a, b, answer;
    if (op === '+') { a = this.randInt(0, max); b = this.randInt(0, max); answer = a + b; }
    else if (op === '-') { a = this.randInt(0, max); b = this.randInt(0, a); answer = a - b; }
    else if (op === 'x') { a = this.randInt(0, max); b = this.randInt(0, max); answer = a * b; }
    else { b = this.randInt(1, max); answer = this.randInt(0, max); a = b * answer; }
    return { op, a, b, answer, text: `${a} ${this.SIGNS[op]} ${b}` };
  },
  next(ops, max, prev) {
    for (let i = 0; i < 5; i++) { // avoid repeating the exact same problem twice in a row
      const p = this.make(ops[this.randInt(0, ops.length - 1)], max);
      if (!prev || p.text !== prev.text) return p;
    }
    return this.make(ops[0], max);
  },
};
if (typeof module !== 'undefined') module.exports = MathGen;

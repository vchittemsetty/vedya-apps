// Question generation for the KIDS math games. Every answer is a whole number >= 0.
(function (global) {
  'use strict';

  const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));

  const LEVELS = {
    addition: {
      easy: () => { const a = rnd(0, 10); return [a, rnd(0, 10 - a)]; },
      medium: () => { const a = rnd(1, 19); return [a, rnd(1, 20 - a)]; },
      hard: () => [rnd(10, 99), rnd(10, 99)],
    },
    subtraction: {
      easy: () => { const a = rnd(1, 10); return [a, rnd(0, a)]; },
      medium: () => { const a = rnd(10, 20); return [a, rnd(1, a)]; },
      hard: () => { const a = rnd(20, 99); return [a, rnd(10, a)]; },
    },
    multiplication: {
      easy: () => [rnd(1, 5), rnd(1, 5)],
      medium: () => [rnd(2, 10), rnd(1, 10)],
      hard: () => [rnd(3, 12), rnd(3, 12)],
    },
    division: {
      easy: () => { const b = rnd(1, 5), q = rnd(1, 5); return [b * q, b]; },
      medium: () => { const b = rnd(2, 10), q = rnd(1, 10); return [b * q, b]; },
      hard: () => { const b = rnd(3, 12), q = rnd(3, 12); return [b * q, b]; },
    },
  };

  const SIGN = { addition: '+', subtraction: '−', multiplication: '×', division: '÷' };

  function answer(op, a, b) {
    if (op === 'addition') return a + b;
    if (op === 'subtraction') return a - b;
    if (op === 'multiplication') return a * b;
    return a / b;
  }

  // A round of `count` questions with no repeats where the range allows it.
  function round(op, level, count) {
    const make = LEVELS[op][level];
    const seen = new Set(), out = [];
    for (let tries = 0; out.length < count && tries < count * 50; tries++) {
      const [a, b] = make();
      const key = a + ',' + b;
      if (seen.has(key) && tries < count * 40) continue;
      seen.add(key);
      out.push({ a, b, sign: SIGN[op], answer: answer(op, a, b) });
    }
    return out;
  }

  const api = { round, answer, LEVELS, SIGN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.KidsMath = api;
})(this);

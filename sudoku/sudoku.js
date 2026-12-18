// Sudoku engine: puzzle generation with a unique solution, solving and validation.
// Boards are flat arrays of 81 numbers, 0 = empty.
(function (global) {
  'use strict';

  const CLUES = { easy: 40, medium: 32, hard: 27, expert: 24 };

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function canPlace(b, idx, n) {
    const r = Math.floor(idx / 9), c = idx % 9;
    const br = r - (r % 3), bc = c - (c % 3);
    for (let k = 0; k < 9; k++) {
      if (b[r * 9 + k] === n || b[k * 9 + c] === n) return false;
      if (b[(br + Math.floor(k / 3)) * 9 + bc + (k % 3)] === n) return false;
    }
    return true;
  }

  // Counts solutions up to `limit`. Picks the most constrained empty cell first.
  function countSolutions(b, limit) {
    let best = -1, bestOpts = null;
    for (let i = 0; i < 81; i++) {
      if (b[i]) continue;
      const opts = [];
      for (let n = 1; n <= 9; n++) if (canPlace(b, i, n)) opts.push(n);
      if (opts.length === 0) return 0;
      if (!bestOpts || opts.length < bestOpts.length) { best = i; bestOpts = opts; if (opts.length === 1) break; }
    }
    if (best === -1) return 1;
    let total = 0;
    for (const n of bestOpts) {
      b[best] = n;
      total += countSolutions(b, limit - total);
      b[best] = 0;
      if (total >= limit) break;
    }
    return total;
  }

  function fill(b) {
    const i = b.indexOf(0);
    if (i === -1) return true;
    for (const n of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
      if (canPlace(b, i, n)) {
        b[i] = n;
        if (fill(b)) return true;
      }
    }
    b[i] = 0;
    return false;
  }

  function solve(puzzle) {
    const b = puzzle.slice();
    return fill(b) ? b : null;
  }

  function generate(level) {
    const target = CLUES[level] || CLUES.easy;
    const solution = new Array(81).fill(0);
    fill(solution);
    const puzzle = solution.slice();
    let clues = 81;
    // Remove cells in symmetric pairs while the solution stays unique.
    for (const i of shuffle([...Array(41).keys()])) {
      if (clues <= target) break;
      const j = 80 - i;
      const a = puzzle[i], c = puzzle[j];
      puzzle[i] = 0; puzzle[j] = 0;
      if (countSolutions(puzzle.slice(), 2) !== 1) {
        puzzle[i] = a; puzzle[j] = c;
      } else {
        clues -= i === j ? 1 : 2;
      }
    }
    // Second pass: single cells, for levels the symmetric pass could not reach.
    for (const i of shuffle([...Array(81).keys()])) {
      if (clues <= target) break;
      if (!puzzle[i]) continue;
      const a = puzzle[i];
      puzzle[i] = 0;
      if (countSolutions(puzzle.slice(), 2) !== 1) puzzle[i] = a;
      else clues--;
    }
    return { puzzle, solution, level };
  }

  // Indexes of cells that share a row, column or box with idx and hold the same value.
  function conflicts(b, idx) {
    const v = b[idx];
    if (!v) return [];
    const out = [];
    const r = Math.floor(idx / 9), c = idx % 9;
    const br = r - (r % 3), bc = c - (c % 3);
    for (let k = 0; k < 9; k++) {
      for (const j of [r * 9 + k, k * 9 + c, (br + Math.floor(k / 3)) * 9 + bc + (k % 3)]) {
        if (j !== idx && b[j] === v && !out.includes(j)) out.push(j);
      }
    }
    return out;
  }

  const api = { generate, solve, countSolutions, canPlace, conflicts, CLUES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.Sudoku = api;
})(this);

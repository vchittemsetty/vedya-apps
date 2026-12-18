(function () {
  'use strict';
  const SAVE_KEY = 'sunny-sudoku-v1';
  const $ = (id) => document.getElementById(id);
  const boardEl = $('board'), padEl = $('pad');

  let s = null;          // game state
  let cells = [];        // cell elements
  let tick = null;

  function newGame(level) {
    const g = Sudoku.generate(level);
    s = {
      level, puzzle: g.puzzle, solution: g.solution,
      values: g.puzzle.slice(), notes: new Array(81).fill(0),
      selected: g.puzzle.indexOf(0), notesMode: false,
      history: [], mistakes: 0, seconds: 0, done: false,
    };
    save();
    render();
  }

  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { /* storage full or blocked */ } }

  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (d && Array.isArray(d.values) && d.values.length === 81) { s = d; return true; }
    } catch (e) { /* ignore bad save */ }
    return false;
  }

  function buildBoard() {
    boardEl.innerHTML = '';
    cells = [];
    for (let i = 0; i < 81; i++) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'cell';
      el.setAttribute('role', 'gridcell');
      const r = Math.floor(i / 9), c = i % 9;
      if (c % 3 === 2 && c !== 8) el.classList.add('edge-r');
      if (r % 3 === 2 && r !== 8) el.classList.add('edge-b');
      el.addEventListener('click', () => { s.selected = i; render(); });
      boardEl.appendChild(el);
      cells.push(el);
    }
    padEl.innerHTML = '';
    for (let n = 1; n <= 9; n++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'num';
      b.dataset.n = n;
      b.innerHTML = `<span>${n}</span><small></small>`;
      b.addEventListener('click', () => input(n));
      padEl.appendChild(b);
    }
  }

  function input(n) {
    if (!s || s.done) return;
    const i = s.selected;
    if (i < 0 || s.puzzle[i]) return;
    if (s.notesMode && s.values[i]) return;
    s.history.push({ i, v: s.values[i], notes: s.notes[i] });
    if (s.notesMode) {
      s.notes[i] ^= 1 << n;
    } else {
      s.values[i] = s.values[i] === n ? 0 : n;
      s.notes[i] = 0;
      if (s.values[i] && s.values[i] !== s.solution[i]) s.mistakes++;
      if (s.values[i] === s.solution[i]) clearPeerNotes(i, n);
    }
    afterMove();
  }

  function clearPeerNotes(i, n) {
    const r = Math.floor(i / 9), c = i % 9, br = r - (r % 3), bc = c - (c % 3);
    for (let k = 0; k < 9; k++) {
      for (const j of [r * 9 + k, k * 9 + c, (br + Math.floor(k / 3)) * 9 + bc + (k % 3)]) s.notes[j] &= ~(1 << n);
    }
  }

  function erase() {
    const i = s.selected;
    if (i < 0 || s.puzzle[i] || s.done) return;
    s.history.push({ i, v: s.values[i], notes: s.notes[i] });
    s.values[i] = 0; s.notes[i] = 0;
    afterMove();
  }

  function undo() {
    const h = s.history.pop();
    if (!h || s.done) return;
    s.values[h.i] = h.v; s.notes[h.i] = h.notes; s.selected = h.i;
    afterMove();
  }

  function hint() {
    if (s.done) return;
    let i = s.selected;
    if (i < 0 || s.values[i] === s.solution[i]) {
      i = s.values.findIndex((v, k) => v !== s.solution[k]);
      if (i < 0) return;
    }
    s.history.push({ i, v: s.values[i], notes: s.notes[i] });
    s.values[i] = s.solution[i]; s.notes[i] = 0; s.selected = i;
    clearPeerNotes(i, s.solution[i]);
    afterMove();
  }

  function afterMove() {
    if (s.values.every((v, k) => v === s.solution[k])) {
      s.done = true;
      $('win-text').textContent = `${cap(s.level)} puzzle solved in ${fmt(s.seconds)} with ${s.mistakes} mistake${s.mistakes === 1 ? '' : 's'}.`;
      setTimeout(() => $('win').showModal(), 250);
    }
    save();
    render();
  }

  function render() {
    const sel = s.selected;
    const sr = Math.floor(sel / 9), sc = sel % 9;
    const sv = sel >= 0 ? s.values[sel] : 0;
    const bad = new Set();
    s.values.forEach((v, i) => { if (v && !s.puzzle[i] && v !== s.solution[i]) bad.add(i); });
    for (let i = 0; i < 81; i++) {
      const el = cells[i], v = s.values[i];
      const r = Math.floor(i / 9), c = i % 9;
      el.className = el.className.replace(/\b(given|sel|peer|same|bad|notes)\b/g, '').trim();
      if (s.puzzle[i]) el.classList.add('given');
      if (i === sel) el.classList.add('sel');
      else if (sel >= 0 && (r === sr || c === sc || (Math.floor(r / 3) === Math.floor(sr / 3) && Math.floor(c / 3) === Math.floor(sc / 3)))) el.classList.add('peer');
      if (v && v === sv && i !== sel) el.classList.add('same');
      if (bad.has(i)) el.classList.add('bad');
      if (v) {
        el.textContent = v;
        el.setAttribute('aria-label', `Row ${r + 1} column ${c + 1}, ${v}`);
      } else if (s.notes[i]) {
        el.classList.add('notes');
        let h = '';
        for (let n = 1; n <= 9; n++) h += `<i>${s.notes[i] & (1 << n) ? n : ''}</i>`;
        el.innerHTML = h;
        el.setAttribute('aria-label', `Row ${r + 1} column ${c + 1}, empty with notes`);
      } else {
        el.textContent = '';
        el.setAttribute('aria-label', `Row ${r + 1} column ${c + 1}, empty`);
      }
    }
    // Remaining count per number on the pad.
    padEl.querySelectorAll('.num').forEach((b) => {
      const n = +b.dataset.n;
      const left = 9 - s.values.filter((v, k) => v === n && v === s.solution[k]).length;
      b.querySelector('small').textContent = left || '';
      b.disabled = left === 0;
    });
    $('notes').textContent = `Notes: ${s.notesMode ? 'on' : 'off'}`;
    $('notes').setAttribute('aria-pressed', String(s.notesMode));
    $('difficulty-label').textContent = cap(s.level);
    $('mistakes').textContent = `Mistakes ${s.mistakes}`;
    $('timer').textContent = fmt(s.seconds);
    $('level').value = s.level;
  }

  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const fmt = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;

  function startClock() {
    clearInterval(tick);
    tick = setInterval(() => {
      if (!s || s.done || document.hidden) return;
      s.seconds++;
      $('timer').textContent = fmt(s.seconds);
      if (s.seconds % 10 === 0) save();
    }, 1000);
  }

  document.addEventListener('keydown', (e) => {
    if (!s || $('win').open) return;
    const k = e.key;
    if (/^[1-9]$/.test(k)) { input(+k); e.preventDefault(); return; }
    if (k === 'Backspace' || k === 'Delete' || k === '0') { erase(); e.preventDefault(); return; }
    if (k === 'n' || k === 'N') { s.notesMode = !s.notesMode; render(); return; }
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) { undo(); e.preventDefault(); return; }
    const moves = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 };
    if (moves[k] !== undefined) {
      let i = s.selected < 0 ? 0 : s.selected;
      const r = Math.floor(i / 9), c = i % 9;
      if (k === 'ArrowUp') i = ((r + 8) % 9) * 9 + c;
      if (k === 'ArrowDown') i = ((r + 1) % 9) * 9 + c;
      if (k === 'ArrowLeft') i = r * 9 + (c + 8) % 9;
      if (k === 'ArrowRight') i = r * 9 + (c + 1) % 9;
      s.selected = i;
      render();
      cells[i].focus();
      e.preventDefault();
    }
  });

  $('undo').addEventListener('click', undo);
  $('erase').addEventListener('click', erase);
  $('hint').addEventListener('click', hint);
  $('notes').addEventListener('click', () => { s.notesMode = !s.notesMode; render(); });
  $('new').addEventListener('click', () => newGame($('level').value));
  $('win').addEventListener('close', () => newGame(s.level));

  buildBoard();
  if (load()) render(); else newGame('easy');
  startClock();
})();

// Code Breaker UI.
(() => {
  const KEY = 'vedya-code-breaker-v1';
  const NAMES = ['Red', 'Orange', 'Green', 'Blue', 'Purple', 'Pink', 'Teal', 'Gray'];
  const $ = (id) => document.getElementById(id);
  let g;

  function newGame(level) {
    const cfg = CodeBreaker.LEVELS[level];
    g = { level, cfg, code: CodeBreaker.makeCode(cfg), guesses: [], current: [], over: false };
    save(); render();
  }
  const save = () => localStorage.setItem(KEY, JSON.stringify(g));
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && CodeBreaker.LEVELS[s.level] && Array.isArray(s.code)) { g = s; g.cfg = CodeBreaker.LEVELS[s.level]; return true; }
    } catch { /* ignore bad saved data */ }
    return false;
  }

  const peg = (c) => {
    const d = document.createElement('div');
    d.className = 'peg' + (c == null ? '' : ' filled');
    if (c != null) { d.style.background = `var(--c${c})`; d.title = NAMES[c]; }
    return d;
  };

  function row(n, guess, result, current) {
    const r = document.createElement('div');
    r.className = 'guess' + (current ? ' current' : '');
    const num = document.createElement('span'); num.className = 'n'; num.textContent = n;
    const pegs = document.createElement('div'); pegs.className = 'pegs';
    for (let i = 0; i < g.cfg.pegs; i++) pegs.append(peg(guess[i]));
    r.append(num, pegs);
    if (result) {
      const keys = document.createElement('div'); keys.className = 'keys';
      keys.setAttribute('aria-label', `${result.black} black, ${result.white} white`);
      for (let i = 0; i < g.cfg.pegs; i++) {
        const k = document.createElement('div');
        k.className = 'key' + (i < result.black ? ' b' : i < result.black + result.white ? ' w' : '');
        keys.append(k);
      }
      r.append(keys);
      const sr = document.createElement('span'); sr.className = 'sr-only';
      sr.textContent = guess.map((c) => NAMES[c]).join(', ') + `: ${result.black} black, ${result.white} white`;
      r.append(sr);
    }
    return r;
  }

  function render() {
    $('level').value = g.level;
    const board = $('board');
    board.replaceChildren();
    g.guesses.forEach((x, i) => board.append(row(i + 1, x.guess, x.result, false)));
    if (!g.over) board.append(row(g.guesses.length + 1, g.current, null, true));
    const left = g.cfg.tries - g.guesses.length - (g.over ? 0 : 1);
    if (!g.over && left > 0) {
      const p = document.createElement('p'); p.className = 'muted small'; p.style.margin = '4px 0 0';
      p.textContent = `${left} more ${left === 1 ? 'try' : 'tries'} after this one.`;
      board.append(p);
    }
    const pal = $('palette');
    pal.replaceChildren();
    for (let c = 0; c < g.cfg.colors; c++) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch'; b.style.background = `var(--c${c})`;
      b.setAttribute('aria-label', NAMES[c]);
      const k = document.createElement('span'); k.textContent = c + 1; b.append(k);
      b.disabled = g.over || g.current.length >= g.cfg.pegs || (!g.cfg.repeats && g.current.includes(c));
      b.addEventListener('click', () => pick(c));
      pal.append(b);
    }
    $('back').disabled = g.over || g.current.length === 0;
    $('check').disabled = g.over || g.current.length < g.cfg.pegs;
  }

  function pick(c) {
    if (g.over || g.current.length >= g.cfg.pegs) return;
    if (!g.cfg.repeats && g.current.includes(c)) return;
    g.current.push(c); save(); render();
  }
  function back() { if (!g.over && g.current.length) { g.current.pop(); save(); render(); } }
  function check() {
    if (g.over || g.current.length < g.cfg.pegs) return;
    const result = CodeBreaker.score(g.code, g.current);
    g.guesses.push({ guess: g.current, result });
    g.current = [];
    const won = result.black === g.cfg.pegs;
    if (won || g.guesses.length >= g.cfg.tries) {
      g.over = true;
      $('end-title').textContent = won ? 'You cracked it!' : 'Out of tries';
      $('end-text').textContent = won
        ? `Solved in ${g.guesses.length} ${g.guesses.length === 1 ? 'guess' : 'guesses'}.`
        : 'The secret code was:';
      $('end-code').replaceChildren(...g.code.map(peg));
      $('end-code').hidden = won;
      $('end').showModal();
    }
    save(); render();
  }

  $('new').addEventListener('click', () => newGame($('level').value));
  $('level').addEventListener('change', () => newGame($('level').value));
  $('back').addEventListener('click', back);
  $('check').addEventListener('click', check);
  $('end').addEventListener('close', () => newGame(g.level));
  document.addEventListener('keydown', (e) => {
    if ($('end').open || e.target.tagName === 'SELECT') return;
    const n = Number(e.key);
    if (n >= 1 && n <= g.cfg.colors) pick(n - 1);
    else if (e.key === 'Backspace') back();
    else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') {
      e.preventDefault(); // keep this Enter from also pressing the result dialog's button
      check();
    }
  });

  if (!load()) newGame('normal'); else render();
})();

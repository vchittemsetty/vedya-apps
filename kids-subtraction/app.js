(function () {
  'use strict';
  const OP = document.body.dataset.op;
  const ROUND = 10;
  const KEY = `kids-math-${OP}-v1`;
  const $ = (id) => document.getElementById(id);

  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  saved.best = saved.best || {};
  if (saved.sound === false) $('sound').checked = false;
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* ignore */ } };

  let level = 'easy', qs = [], i = 0, typed = '', tries = 0, score = 0, locked = false;

  function show(id) {
    for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  }

  function renderBest() {
    document.querySelectorAll('[data-best]').forEach((el) => {
      const b = saved.best[el.dataset.best];
      el.textContent = b === undefined ? '' : '★'.repeat(stars(b)) + '☆'.repeat(3 - stars(b));
    });
  }

  const stars = (s) => (s >= 10 ? 3 : s >= 8 ? 2 : s >= 5 ? 1 : 0);

  function start(lv) {
    level = lv;
    qs = KidsMath.round(OP, level, ROUND);
    i = 0; score = 0;
    show('play');
    next();
  }

  function next() {
    const q = qs[i];
    typed = ''; tries = 0; locked = false;
    $('qa').textContent = q.a; $('qs').textContent = q.sign; $('qb').textContent = q.b;
    $('entry').textContent = '?';
    $('entry').className = 'entry';
    $('feedback').textContent = '';
    $('visual').innerHTML = '';
    $('show').hidden = !canShow(q);
    $('count').textContent = `${i + 1} / ${ROUND}`;
    $('bar').style.width = `${(i / ROUND) * 100}%`;
  }

  function key(k) {
    if (locked) return;
    if (k === 'del') typed = typed.slice(0, -1);
    else if (k === 'ok') return check();
    else if (typed.length < 4) typed = (typed === '0' ? '' : typed) + k;
    $('entry').textContent = typed || '?';
  }

  function check() {
    if (!typed) return;
    const q = qs[i];
    if (+typed === q.answer) {
      if (tries === 0) score++;
      locked = true;
      $('entry').className = 'entry right';
      $('feedback').textContent = pick(['Great job!', 'Correct!', 'Well done!', 'Super!', 'You got it!']);
      beep(true);
      setTimeout(advance, 900);
    } else {
      tries++;
      beep(false);
      $('entry').className = 'entry wrong';
      if (tries === 1) {
        $('feedback').textContent = 'Not quite. Try again!';
        visual(q);
        setTimeout(() => { if (!locked) { typed = ''; $('entry').textContent = '?'; $('entry').className = 'entry'; } }, 700);
      } else {
        locked = true;
        $('feedback').textContent = `The answer is ${q.answer}.`;
        $('entry').textContent = q.answer;
        $('entry').className = 'entry shown';
        setTimeout(advance, 1800);
      }
    }
  }

  function advance() {
    i++;
    if (i < ROUND) return next();
    $('bar').style.width = '100%';
    const st = stars(score);
    if (saved.best[level] === undefined || score > saved.best[level]) saved.best[level] = score;
    persist();
    $('stars').textContent = '★'.repeat(st) + '☆'.repeat(3 - st);
    $('done-title').textContent = st === 3 ? 'Perfect!' : st === 2 ? 'Great work!' : st === 1 ? 'Good try!' : 'Keep practicing!';
    $('done-text').textContent = `You got ${score} out of ${ROUND} right on the first try.`;
    show('done');
  }

  // Picture help for small numbers: dots for + and −, groups for × and ÷.
  const canShow = (q) => (OP === 'addition' || OP === 'subtraction' ? Math.max(q.a, q.b) <= 20 : q.a <= 60 && q.b <= 10);

  function visual(q) {
    const v = $('visual');
    v.innerHTML = '';
    const dot = (cls) => { const d = document.createElement('i'); d.className = cls; return d; };
    const group = () => { const g = document.createElement('div'); g.className = 'group'; v.appendChild(g); return g; };
    if (!canShow(q)) return;
    if (OP === 'addition') {
      const g1 = group(); for (let k = 0; k < q.a; k++) g1.appendChild(dot('a'));
      const g2 = group(); for (let k = 0; k < q.b; k++) g2.appendChild(dot('b'));
    } else if (OP === 'subtraction') {
      const g = group(); for (let k = 0; k < q.a; k++) g.appendChild(dot(k >= q.a - q.b ? 'gone' : 'a'));
    } else if (OP === 'multiplication') {
      for (let r = 0; r < q.a; r++) { const g = group(); for (let k = 0; k < q.b; k++) g.appendChild(dot(r % 2 ? 'b' : 'a')); }
    } else {
      const per = q.a / q.b;
      for (let r = 0; r < q.b; r++) { const g = group(); for (let k = 0; k < per; k++) g.appendChild(dot(r % 2 ? 'b' : 'a')); }
      const note = document.createElement('p'); note.className = 'note';
      note.textContent = `${q.a} shared into ${q.b} equal groups`;
      v.appendChild(note);
    }
  }

  let ctx = null;
  function beep(good) {
    if (!$('sound').checked) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const notes = good ? [523, 659, 784] : [220, 180];
      notes.forEach((f, n) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = good ? 'triangle' : 'sine';
        o.frequency.value = f;
        const t = ctx.currentTime + n * 0.1;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        o.connect(g).connect(ctx.destination);
        o.start(t); o.stop(t + 0.2);
      });
    } catch (e) { /* audio unavailable */ }
  }

  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  document.querySelectorAll('.level').forEach((b) => b.addEventListener('click', () => start(b.dataset.level)));
  $('keypad').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) key(b.dataset.k); });
  $('show').addEventListener('click', () => visual(qs[i]));
  $('quit').addEventListener('click', () => { renderBest(); show('home'); });
  $('again').addEventListener('click', () => start(level));
  $('home-btn').addEventListener('click', () => { renderBest(); show('home'); });
  $('sound').addEventListener('change', () => { saved.sound = $('sound').checked; persist(); });
  document.addEventListener('keydown', (e) => {
    if ($('play').hidden) return;
    if (/^[0-9]$/.test(e.key)) key(e.key);
    else if (e.key === 'Backspace') key('del');
    else if (e.key === 'Enter') key('ok');
    else if (e.key === 'Escape') $('quit').click();
  });

  renderBest();
})();

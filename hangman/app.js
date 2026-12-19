// Vedya Hangman.
(() => {
  const KEY = 'vedya-hangman-v1';
  const MAX_MISSES = 6;
  const $ = (id) => document.getElementById(id);
  const cats = Object.keys(WORDS);
  const lists = Object.fromEntries(cats.map((c) => [c, WORDS[c].trim().split(/\s+/)]));
  let s = { category: 'Any', word: '', wordCat: '', guessed: [], wins: 0, losses: 0, over: false, recent: [] };

  function randInt(n) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % n;
  }
  const save = () => localStorage.setItem(KEY, JSON.stringify(s));
  const misses = () => s.guessed.filter((l) => !s.word.includes(l)).length;
  const solved = () => [...s.word].every((l) => s.guessed.includes(l));

  function newWord() {
    const cat = s.category === 'Any' ? cats[randInt(cats.length)] : s.category;
    const pool = lists[cat].filter((w) => !s.recent.includes(w));
    const word = (pool.length ? pool : lists[cat])[randInt(pool.length || lists[cat].length)];
    s.recent = [word, ...s.recent].slice(0, 50);
    Object.assign(s, { word, wordCat: cat, guessed: [], over: false });
    save(); render();
  }

  function guess(letter) {
    if (s.over || s.guessed.includes(letter)) return;
    s.guessed.push(letter);
    if (solved()) finish(true);
    else if (misses() >= MAX_MISSES) finish(false);
    save(); render();
  }

  function finish(won) {
    s.over = true;
    if (won) s.wins++; else s.losses++;
    $('end-title').textContent = won ? 'You got it!' : 'Out of guesses';
    $('end-text').textContent = won ? `The word was ${s.word.toUpperCase()}.` : `The word was ${s.word.toUpperCase()}. Better luck with the next one!`;
    setTimeout(() => $('end').showModal(), won ? 300 : 600);
  }

  function render() {
    $('category').value = s.category;
    $('cat-label').textContent = `Category: ${s.wordCat}`;
    $('score').textContent = `Won ${s.wins} · Lost ${s.losses}`;
    const shown = [...s.word].map((l) => (s.guessed.includes(l) || s.over ? l : '_')).join('');
    $('word').textContent = shown;
    $('word').setAttribute('aria-label', [...shown].map((c) => (c === '_' ? 'blank' : c)).join(' '));
    const m = misses();
    $('left').textContent = s.over ? '' : `${MAX_MISSES - m} wrong ${MAX_MISSES - m === 1 ? 'guess' : 'guesses'} left`;
    document.querySelectorAll('#drawing .parts > *').forEach((el, i) => el.classList.toggle('on', i < m));
    $('drawing').classList.toggle('lost', m >= MAX_MISSES);
    document.querySelectorAll('#keyboard button').forEach((b) => {
      const l = b.dataset.l, used = s.guessed.includes(l);
      b.disabled = used || s.over;
      b.className = used ? (s.word.includes(l) ? 'hit' : 'miss') : '';
    });
  }

  const sel = $('category');
  for (const c of ['Any', ...cats]) {
    const o = document.createElement('option'); o.value = c; o.textContent = c === 'Any' ? 'Any category' : c; sel.append(o);
  }
  for (const l of 'abcdefghijklmnopqrstuvwxyz') {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = l; b.dataset.l = l; b.setAttribute('aria-label', `Letter ${l.toUpperCase()}`);
    b.addEventListener('click', () => guess(l));
    $('keyboard').append(b);
  }
  sel.addEventListener('change', () => { s.category = sel.value; newWord(); });
  $('new').addEventListener('click', newWord);
  $('end').addEventListener('close', newWord);
  document.addEventListener('keydown', (e) => {
    if ($('end').open || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'SELECT') return;
    const l = e.key.toLowerCase();
    if (/^[a-z]$/.test(l)) guess(l);
  });

  try { Object.assign(s, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* ignore bad saved data */ }
  if (s.category !== 'Any' && !lists[s.category]) s.category = 'Any';
  if (!s.word || s.over || !lists[s.wordCat]?.includes(s.word)) newWord(); else render();
})();

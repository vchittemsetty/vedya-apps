// Who's First: picks a random, fair turn order for 1-12 players.
(() => {
  const KEY = 'vedya-whos-first-v1';
  const MIN = 1, MAX = 12;
  const $ = (id) => document.getElementById(id);
  let state = { count: 4, names: [] };
  try { Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* ignore bad saved data */ }

  const save = () => localStorage.setItem(KEY, JSON.stringify(state));
  const label = (i) => (state.names[i] || '').trim() || `Player ${i + 1}`;

  // Unbiased random integer in [0, n) using the browser's crypto source.
  function randInt(n) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % n;
  }
  function shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function renderNames() {
    $('count').textContent = state.count;
    $('minus').disabled = state.count <= MIN;
    $('plus').disabled = state.count >= MAX;
    const list = $('names');
    list.replaceChildren();
    for (let i = 0; i < state.count; i++) {
      const li = document.createElement('li');
      const input = document.createElement('input');
      input.type = 'text'; input.maxLength = 24; input.placeholder = `Player ${i + 1}`;
      input.value = state.names[i] || ''; input.setAttribute('aria-label', `Name for player ${i + 1}`);
      input.addEventListener('input', () => { state.names[i] = input.value; save(); });
      li.append(input); list.append(li);
    }
  }

  function show(title, names) {
    $('result').hidden = false;
    $('result-title').textContent = title;
    const ol = $('result-list');
    ol.classList.remove('reveal');
    ol.classList.add('spin');
    const players = Array.from({ length: state.count }, (_, i) => label(i));
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let ticks = reduce ? 0 : 8;
    const step = () => {
      const fill = ticks > 0 ? shuffled(players).slice(0, names.length) : names;
      ol.replaceChildren(...fill.map((n) => { const li = document.createElement('li'); li.textContent = n; return li; }));
      if (ticks-- > 0) setTimeout(step, 70);
      else { ol.classList.remove('spin'); ol.classList.add('reveal'); }
    };
    step();
  }

  $('minus').addEventListener('click', () => { state.count = Math.max(MIN, state.count - 1); save(); renderNames(); });
  $('plus').addEventListener('click', () => { state.count = Math.min(MAX, state.count + 1); save(); renderNames(); });
  $('order').addEventListener('click', () => {
    const players = Array.from({ length: state.count }, (_, i) => label(i));
    show('Playing order', shuffled(players));
  });
  $('first').addEventListener('click', () => {
    show('Goes first', [label(randInt(state.count))]);
  });

  renderNames();
})();

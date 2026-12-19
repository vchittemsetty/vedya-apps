// Yes or No: a random decision maker.
(() => {
  const KEY = 'vedya-yes-or-no-v1';
  const $ = (id) => document.getElementById(id);
  let state = { maybe: false, history: [] };
  try { Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* ignore bad saved data */ }
  const save = () => localStorage.setItem(KEY, JSON.stringify(state));

  function randInt(n) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % n;
  }

  function renderHistory() {
    $('history-card').hidden = state.history.length === 0;
    $('history').replaceChildren(...state.history.map((h) => {
      const li = document.createElement('li');
      const q = document.createElement('span'); q.textContent = h.q || '(no question)';
      const a = document.createElement('b'); a.textContent = h.a; a.className = h.a.toLowerCase();
      li.append(q, a); return li;
    }));
  }

  let busy = false;
  function ask() {
    if (busy) return;
    busy = true;
    const btn = $('ask'), out = $('answer');
    btn.className = 'answer thinking';
    out.textContent = '…';
    const options = state.maybe ? ['Yes', 'No', 'Maybe'] : ['Yes', 'No'];
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => {
      const a = options[randInt(options.length)];
      btn.className = `answer done ${a.toLowerCase()}`;
      out.textContent = a;
      state.history.unshift({ q: $('question').value.trim(), a });
      state.history = state.history.slice(0, 10);
      save(); renderHistory();
      busy = false;
    }, reduce ? 0 : 900);
  }

  $('ask').addEventListener('click', ask);
  $('question').addEventListener('keydown', (e) => { if (e.key === 'Enter') ask(); });
  $('maybe').checked = state.maybe;
  $('maybe').addEventListener('change', (e) => { state.maybe = e.target.checked; save(); });
  $('clear').addEventListener('click', () => { state.history = []; save(); renderHistory(); });
  renderHistory();
})();

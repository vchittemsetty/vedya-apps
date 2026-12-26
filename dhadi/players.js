// Logging in, ratings and finding someone to play. Used by every VMC game with rated games. The room itself is online.js.
// how: { lang(), settings(), describe(settings), canMake(), needFull(), match({code, key}) }
function Players(url, game, how) {
  const SAVE = 'vmc-player';
  let ws = null, limit = 0, view = '', me = null, games = [], top = [], spare = '', say = '', wait = null, tab = 'signup', then = null, saved = {};
  try { saved = JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { /* damaged or blocked: log in again */ }
  if (typeof saved !== 'object') saved = {};
  const keep = (more) => { saved = { ...saved, ...more }; try { localStorage.setItem(SAVE, JSON.stringify(saved)); } catch { /* logged in until the app closes */ } };
  const w = () => WORDS[how.lang()].players, fill = (t, m) => t.replace(/\{(\w)\}/g, (_, k) => m[k]);

  const box = document.createElement('dialog'); box.id = 'players-dlg'; box.setAttribute('aria-labelledby', 'players-title'); document.body.insertBefore(box, document.getElementById('full-dlg')); // below the purchase box, so the back button closes that first
  // Text always goes in as text, never as markup, because usernames come from other people.
  const el = (tag, more = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const k in more) { if (k === 'on') e.addEventListener(tag === 'form' ? 'submit' : 'click', more.on); else if (k in e && k !== 'list') e[k] = more[k]; else e.setAttribute(k, more[k]); }
    e.append(...kids.filter((x) => x || x === 0)); return e;
  };
  const button = (text, on, cls = '', more = {}) => el('button', { type: 'button', className: cls, on, ...more }, text);
  const field = (id, label, more, hint) => el('div', { className: 'field' }, el('label', { htmlFor: 'p-' + id }, label), el('input', { id: 'p-' + id, autocapitalize: 'none', spellcheck: false, required: true, 'aria-describedby': hint ? 'p-' + id + '-hint' : '', ...more }), hint && el('p', { id: 'p-' + id + '-hint', className: 'hint' }, hint));
  // Microsoft wants the rules for usernames to be reachable inside the game.
  const rules = () => el('a', { className: 'rules', href: 'https://vchittemsetty.github.io/vedya-apps/privacy.html#rules', target: '_blank', rel: 'noopener' }, w().rules);
  const NAME = { type: 'text', maxLength: 14, autocomplete: 'username', lang: 'en' }, PASS = { type: 'password', maxLength: 64, lang: 'en' };
  const val = (id) => box.querySelector('#p-' + id).value;
  const form = (send, ...kids) => el('form', { noValidate: true, on: (e) => { e.preventDefault(); if (box.querySelector('.busy')) return; say = ''; send(); } }, ...kids);
  const ask = (d) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(d)); else connect(d); };

  const VIEWS = {
    wait: () => [w().title, [el('p', {}, w().connecting)]],
    lost: () => [w().title, [el('p', {}, w().noService), button(w().retry, () => connect(), 'main wide-b')]],
    in() {
      const make = tab === 'signup', go = () => ask(make ? { t: 'signup', name: val('name').trim(), pass: val('pass') } : { t: 'login', name: val('name').trim(), pass: val('pass') });
      return [w().title, [
        el('div', { className: 'tabs' }, ...['signup', 'login'].map((t) => button(w()[t], () => { const n = val('name'); tab = t; say = ''; show('in'); box.querySelector('#p-name').value = n; }, t === tab ? 'main' : '', { 'aria-pressed': String(t === tab) }))),
        form(go, field('name', w().name, NAME, make && w().nameHint), field('pass', w().pass, { ...PASS, autocomplete: make ? 'new-password' : 'current-password' }, make && w().passHint), note(), el('button', { className: 'main wide-b' }, make ? w().make : w().login)),
        !make && button(w().forgot, () => { say = ''; show('reset'); }, 'plain'), rules()]];
    },
    reset: () => [w().forgot, [el('p', {}, w().resetText), form(() => ask({ t: 'reset', name: val('name').trim(), code: val('code'), pass: val('pass') }), field('name', w().name, NAME), field('code', w().code, { type: 'text', maxLength: 20, autocomplete: 'off', lang: 'en' }), field('pass', w().newPass, { ...PASS, autocomplete: 'new-password' }, w().passHint), note(), el('button', { className: 'main wide-b' }, w().reset)), button(w().back, () => { tab = 'login'; say = ''; show('in'); }, 'plain')]],
    spare: () => [w().spareTitle, [el('p', {}, w().spareText), el('p', { className: 'spare', lang: 'en' }, spare), el('div', { className: 'acts' }, button(w().copy, async (e) => { const b = e.currentTarget; try { await navigator.clipboard.writeText(spare); b.textContent = w().copied; } catch { getSelection().selectAllChildren(box.querySelector('.spare')); } }), button(w().spareOk, () => { spare = ''; lobby(); }, 'main'))]],
    lobby() {
      const can = how.canMake();
      return [w().title, [
        card(), note(),
        button(w().play, () => ask({ t: 'pair', settings: how.settings() }), 'main wide-b'), el('p', { className: 'hint' }, w().playHint),
        el('h3', {}, w().open),
        games.length ? el('ul', { className: 'open' }, ...games.map((g) => el('li', {}, el('span', {}, el('b', {}, g.name), ` ${g.rating}`, el('small', {}, how.describe(g.settings))), button(w().join, () => { say = ''; ask({ t: 'take', id: g.id }); }, '', { 'aria-label': `${w().join}: ${g.name}` })))) : el('p', { className: 'hint' }, w().none),
        button(w().create, () => { if (how.canMake()) ask({ t: 'wait', settings: how.settings() }); else how.needFull(); }, 'wide-b' + (can ? '' : ' locked-b')), el('p', { className: 'hint' }, fill(w().createHint, { s: how.describe(how.settings()) })),
        el('div', { className: 'acts' }, button(w().top, () => { top = null; ask({ t: 'top' }); }), button(w().account, () => { say = ''; show('account'); }))]];
    },
    look: () => [w().looking, [el('div', { className: 'dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), el('p', {}, w().lookingText), el('p', {}, fill(w().yours, { s: how.describe(wait) })), button(w().cancel, () => { wait = null; ask({ t: 'stop' }); lobby(); }, 'wide-b')]],
    top: () => [w().top, [top && top.length ? el('ol', { className: 'top' }, ...top.map((p) => el('li', { className: me && p.name === me.name ? 'me' : '' }, el('span', {}, p.name), el('b', {}, p.rating)))) : el('p', {}, w().noTop), button(w().back, () => lobby(), 'wide-b')]],
    account: () => [w().account, [
      card(), note(),
      saved.last && el('div', { className: 'part' }, el('p', {}, fill(w().last, { n: saved.last.name })), el('div', { className: 'acts' }, button(w().block, () => ask({ t: 'block', game: saved.last.id })), button(w().report, () => ask({ t: 'report', game: saved.last.id })))),
      el('div', { className: 'part stack' }, button(w().change, () => { say = ''; show('change'); }), button(w().unblock, () => ask({ t: 'unblock' })), button(w().logout, () => { ask({ t: 'logout', token: saved.token }); keep({ token: '' }); }), button(w().del, () => { say = ''; show('del'); }, 'risk')),
      rules(), button(w().back, () => { say = ''; lobby(); }, 'plain')]],
    change: () => [w().change, [form(() => { then = 'changed'; ask({ t: 'password', pass: val('old'), next: val('pass') }); }, field('old', w().nowPass, { ...PASS, autocomplete: 'current-password' }), field('pass', w().newPass, { ...PASS, autocomplete: 'new-password' }, w().passHint), note(), el('button', { className: 'main wide-b' }, w().change)), button(w().back, () => { say = ''; show('account'); }, 'plain')]],
    del: () => [w().del, [el('p', {}, w().delText), form(() => ask({ t: 'delete', pass: val('pass') }), field('pass', w().pass, { ...PASS, autocomplete: 'current-password' }), note(), el('button', { className: 'risk wide-b' }, w().delYes)), button(w().back, () => { say = ''; show('account'); }, 'plain')]],
  };
  const note = () => el('p', { className: 'note', role: 'status' }, say);
  const card = () => el('div', { className: 'who' }, el('b', {}, me.name), el('span', {}, fill(w().rating, { r: me.rating })), el('small', {}, fill(w().score, { w: me.won, l: me.lost, d: me.drawn })));
  function show(v) {
    const kept = box.scrollTop, stay = v === view; view = v;
    const [title, kids] = VIEWS[v]();
    box.replaceChildren(el('div', { className: 'bar' }, el('h2', { id: 'players-title', tabIndex: -1 }, title), button('✕', () => box.close(), 'x', { 'aria-label': w().close })), ...kids.filter(Boolean));
    if (stay) box.scrollTop = kept; else if (box.open) box.querySelector('h2').focus();
  }
  function lobby() { show('lobby'); ask({ t: 'look' }); }

  // ---- The connection to the hall. Open only while this box is open. ----
  function connect(first) {
    drop(); show('wait'); const s = ws = new WebSocket(`${url}/hall/${typeof game === 'function' ? game() : game}`);
    limit = setTimeout(() => lost(s), 10000);
    s.onopen = () => { clearTimeout(limit); if (first) s.send(JSON.stringify(first)); else if (saved.token) s.send(JSON.stringify({ t: 'token', token: saved.token })); else show('in'); };
    s.onclose = () => lost(s); s.onmessage = (e) => { if (s === ws && e.data !== 'pong') heard(JSON.parse(e.data)); };
  }
  function drop() { clearTimeout(limit); const s = ws; ws = null; if (s) s.close(); }
  function lost(s) { if (s !== ws) return; drop(); wait = null; if (box.open) show('lost'); }
  setInterval(() => { if (ws && ws.readyState === 1) ws.send('ping'); }, 20000);
  function heard(d) {
    if (d.t === 'me') {
      me = d; if (d.token) keep({ token: d.token }); say = then ? w()[then] : ''; then = null;
      if (d.spare) { spare = d.spare; show('spare'); } else lobby();
    } else if (d.t === 'out') { me = null; keep({ token: '' }); wait = null; tab = 'login'; show('in'); }
    else if (d.t === 'no') { then = null; say = d.why === 'out' ? '' : w().no[d.why] || w().no.busy; if (d.why === 'out') { heard({ t: 'out' }); return; } if (view === 'look') { wait = null; lobby(); return; } const typed = [...box.querySelectorAll('input')].map((i) => i.value); const at = document.activeElement && document.activeElement.id; show(view); box.querySelectorAll('input').forEach((i, n) => { i.value = typed[n]; }); if (at) box.querySelector('#' + at)?.focus(); }
    else if (d.t === 'games') { games = d.list; if (view === 'lobby') show('lobby'); }
    else if (d.t === 'waiting') { wait = d.settings; say = ''; show('look'); }
    else if (d.t === 'stopped') { wait = null; if (view === 'look') lobby(); }
    else if (d.t === 'top') { top = d.list; show('top'); }
    else if (d.t === 'done') { if (d.of !== 'unblock') keep({ last: null }); say = w()[d.of + 'Done']; show('account'); }
    else if (d.t === 'deleted') { me = null; try { localStorage.removeItem(SAVE); } catch { /* nothing was saved */ } saved = {}; tab = 'signup'; say = w().deleted; show('in'); }
    else if (d.t === 'match') { wait = null; drop(); box.close(); how.match(d); }
  }
  box.addEventListener('close', () => { drop(); wait = null; spare = ''; say = ''; });

  return {
    open() { say = ''; if (!box.open) box.showModal(); connect(); },
    met(id, name) { keep({ last: { id, name } }); },
    words() { if (box.open) show(view); },
  };
}

// Game Night screens. The rules live in game.js.
(() => {
  const KEY = 'game-night-v1';
  const COLORS = ['#d9383a', '#2f7fd1', '#e0a100', '#2f9e55', '#8b4fc9', '#e8722a', '#12a3a3', '#d6489a', '#7a5a3a', '#5865c9', '#8aa31a', '#7b8794'];
  const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const $ = (id) => document.getElementById(id);
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (text, onClick, aria) => { const b = make('button', '', text); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); b.addEventListener('click', onClick); return b; };
  const tint = (el, color) => { el.style.setProperty('--c', COLORS[color]); return el; };
  const dot = (color) => tint(make('span', 'dot'), color);
  const ordinal = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
  const num = (n) => String(n).replace('-', '−');

  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged data: start fresh */ }
  const state = Game.cleanState(raw);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or off: keep playing */ } };

  // ---- Tabs ----
  let tab = 'score';
  function showTab(name) {
    tab = name;
    document.querySelectorAll('nav button').forEach((b) => {
      const on = b.dataset.tab === name;
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      $('tab-' + b.dataset.tab).hidden = !on;
    });
    if (name === 'order') renderOrder();
    if (name === 'timer') renderTimer();
    if (name === 'past') renderPast();
    scrollTo(0, 0);
  }
  document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

  let onYes = null;
  function ask(text, yes, action) { $('ask-text').textContent = text; $('ask-yes').textContent = yes; onYes = action; $('ask-dialog').showModal(); }
  $('ask-yes').addEventListener('click', () => { $('ask-dialog').close(); onYes(); });

  // ---- New game ----
  function renderSetup() {
    $('players').replaceChildren(...state.players.map((p, i) => {
      const li = make('li'), input = make('input');
      input.type = 'text'; input.maxLength = 20; input.value = p.name; input.placeholder = `Player ${p.color + 1}`;
      input.setAttribute('aria-label', `Name for player ${i + 1}`);
      input.addEventListener('input', () => { p.name = input.value; save(); });
      const remove = button('×', () => { state.players.splice(i, 1); save(); renderSetup(); }, `Remove ${Game.label(p)}`);
      remove.disabled = state.players.length === 1;
      li.append(dot(p.color), input, remove);
      return li;
    }));
    $('add-player').disabled = state.players.length >= Game.MAX_PLAYERS;
    $('title').value = state.title;
    $('target').value = state.target || '';
    document.querySelector(`input[name=low][value="${state.low ? 1 : 0}"]`).checked = true;
  }
  $('add-player').addEventListener('click', () => {
    state.players = Game.addPlayer(state.players); save(); renderSetup();
    $('players').lastChild.querySelector('input').focus();
  });
  $('title').addEventListener('input', () => { state.title = $('title').value; save(); });
  document.querySelectorAll('input[name=low]').forEach((r) => r.addEventListener('change', () => { state.low = r.value === '1'; save(); }));
  $('setup').addEventListener('submit', (e) => {
    e.preventDefault();
    const target = Game.parseScore($('target').value);
    if (target === undefined || target < 0) { $('setup-error').textContent = 'The score to reach must be a whole number, like 100.'; return; }
    $('setup-error').textContent = '';
    state.target = target || 0;
    start(Game.newGame(state.players, state));
  });
  function start(game) {
    state.game = game; state.draft = null; undoStack.length = 0;
    pauseTimer(); state.timer.turn = 0; state.timer.left = state.timer.secs * 1000;
    save(); renderScore(); showTab('score');
  }

  // ---- Score sheet ----
  const undoStack = [];
  function change(next) { undoStack.push(state.game); if (undoStack.length > 50) undoStack.shift(); state.game = next; save(); renderScore(); }

  function renderScore() {
    const g = state.game;
    $('setup').hidden = !!g; $('sheet').hidden = !g;
    if (!g) { closeBig(); renderSetup(); return; }
    $('game-title').textContent = g.title || 'Score sheet';
    $('game-rule').textContent = (g.low ? 'Lowest score wins' : 'Highest score wins') + (g.target ? `, play to ${g.target}` : '');
    const reached = Game.reachedTarget(g);
    $('target-note').hidden = !reached.length;
    $('target-note').textContent = reached.length ? `${reached.join(' and ')} reached ${g.target}. Finish the game when you're ready.` : '';
    $('undo').disabled = !undoStack.length;

    const places = placesByIndex(g), totals = Game.totals(g);
    const head = make('tr'), corner = make('th', '', '#');
    corner.setAttribute('aria-label', 'Round'); head.append(corner);
    g.players.forEach((p) => { const th = tint(make('th'), p.color); th.scope = 'col'; th.append(make('span', 'name', p.name)); head.append(th); });
    const body = make('tbody');
    g.rounds.forEach((r, i) => {
      const tr = make('tr'), th = make('th');
      th.scope = 'row';
      th.append(button(String(i + 1), (e) => { e.stopPropagation(); openRound(i); }, `Change round ${i + 1}`));
      tr.append(th, ...r.map((v) => make('td', '', v === null ? '·' : num(v))));
      tr.addEventListener('click', () => openRound(i));
      body.append(tr);
    });
    if (!g.rounds.length) {
      const tr = make('tr', 'empty'), td = make('td', '', 'Tap Add round to enter the first scores. Tap a round later to fix it.');
      td.colSpan = g.players.length + 1; tr.append(td); body.append(tr);
    }
    const foot = make('tr'), sum = make('th', '', 'Total'); sum.scope = 'row'; sum.style.fontSize = '0.85rem'; foot.append(sum);
    totals.forEach((t, i) => {
      const td = make('td', places[i] === 1 ? 'lead' : '', num(t));
      if (places[i]) td.append(make('span', 'place', ordinal(places[i])));
      foot.append(td);
    });
    const thead = make('thead'), tfoot = make('tfoot'); thead.append(head); tfoot.append(foot);
    $('table').replaceChildren(thead, body, tfoot);
    if (!$('big').hidden) renderBig();
  }
  // Places only mean something once there are scores and someone to beat.
  function placesByIndex(g) {
    const out = [];
    if (g.rounds.length && g.players.length > 1) for (const s of Game.standings(g)) out[s.index] = s.place;
    return out;
  }
  $('undo').addEventListener('click', () => { if (undoStack.length) { state.game = undoStack.pop(); save(); renderScore(); } });

  // ---- Round entry ----
  let editing = -1; // round being changed, or -1 for a new one
  const scoreInputs = () => [...$('round-rows').querySelectorAll('input')];
  function openRound(index) {
    const g = state.game;
    editing = index;
    const values = index >= 0 ? g.rounds[index].map((v) => (v === null ? '' : String(v))) : state.draft || [];
    $('round-title').textContent = `Round ${index >= 0 ? index + 1 : g.rounds.length + 1}`;
    $('round-error').textContent = '';
    $('delete-round').hidden = index < 0;
    $('round-rows').replaceChildren(...g.players.map((p, i) => {
      const row = tint(make('div', 'round-row'), p.color), input = make('input'), label = make('label', '', p.name);
      input.type = 'text'; input.inputMode = 'numeric'; input.maxLength = 6; input.id = 'score-' + i; input.value = values[i] || '';
      input.enterKeyHint = i < g.players.length - 1 ? 'next' : 'done';
      label.htmlFor = input.id;
      input.addEventListener('input', keepDraft);
      input.addEventListener('keydown', (e) => {
        const next = scoreInputs()[i + 1];
        if (e.key === 'Enter' && next) { e.preventDefault(); next.focus(); next.select(); }
      });
      const edit = (fn) => () => {
        const v = Game.parseScore(input.value);
        if (v === undefined) return;
        input.value = String(Math.max(-Game.MAX_SCORE, Math.min(Game.MAX_SCORE, fn(v || 0)))); keepDraft();
      };
      row.append(label, button('±', edit((v) => -v || 0), `Switch ${p.name} between plus and minus`),
        button('−', edit((v) => v - 1), `One less for ${p.name}`), input, button('+', edit((v) => v + 1), `One more for ${p.name}`));
      return row;
    }));
    $('round-dialog').showModal();
    // On touch screens the keyboard would cover the list, so only focus for mouse and keyboard users.
    if (matchMedia('(pointer: fine)').matches) scoreInputs()[0].select(); else $('round-title').focus();
  }
  // A half-typed new round survives closing the app.
  function keepDraft() { if (editing < 0) { state.draft = scoreInputs().map((i) => i.value); save(); } }
  $('add-round').addEventListener('click', () => openRound(-1));
  $('round-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const scores = scoreInputs().map((i) => Game.parseScore(i.value));
    const bad = scores.indexOf(undefined);
    if (bad >= 0) { $('round-error').textContent = `Check the score for ${state.game.players[bad].name}. Use a whole number up to 99999.`; scoreInputs()[bad].focus(); return; }
    if (scores.every((s) => s === null)) { $('round-error').textContent = 'Enter at least one score.'; return; }
    const rounds = state.game.rounds.slice();
    if (editing < 0) { rounds.push(scores); state.draft = null; } else rounds[editing] = scores;
    $('round-dialog').close();
    change({ ...state.game, rounds });
    if (editing < 0) $('table').tFoot.scrollIntoView({ block: 'nearest' });
  });
  $('delete-round').addEventListener('click', () => {
    $('round-dialog').close();
    change({ ...state.game, rounds: state.game.rounds.filter((_, i) => i !== editing) });
  });

  // ---- Finish ----
  function headline(g) {
    const w = Game.winners(g);
    if (g.players.length === 1) return `Final score: ${num(w[0].total)}`;
    if (w.length === g.players.length) return `Everyone ties on ${num(w[0].total)}`;
    return w.length > 1 ? `${w.map((x) => x.name).join(' and ')} tie on ${num(w[0].total)}` : `${w[0].name} wins with ${num(w[0].total)}`;
  }
  $('finish').addEventListener('click', () => {
    const g = state.game, played = g.rounds.length > 0;
    $('finish-title').textContent = played ? headline(g) : 'No scores yet';
    $('save-game').hidden = !played;
    $('drop-game').textContent = played ? 'Finish without saving' : 'Cancel this game';
    $('finish-list').replaceChildren(...(played ? Game.standings(g) : []).map((s) => {
      const li = make('li', s.place === 1 ? 'win' : '');
      li.append(make('b', '', String(s.place)), dot(s.color), make('span', 'who', s.name), make('span', '', num(s.total)));
      return li;
    }));
    $('finish-dialog').showModal();
  });
  function endGame(keep) {
    if (keep) state.past = [{ ...state.game, ended: Date.now() }, ...state.past].slice(0, Game.MAX_PAST);
    state.game = null; state.draft = null; undoStack.length = 0;
    pauseTimer(); save(); $('finish-dialog').close(); renderScore(); showTab(keep ? 'past' : 'score');
  }
  $('save-game').addEventListener('click', () => endGame(true));
  $('drop-game').addEventListener('click', () => endGame(false));

  // ---- Big screen ----
  function renderBig() {
    const g = state.game, n = g.players.length, places = placesByIndex(g), totals = Game.totals(g);
    const wide = innerWidth > innerHeight;
    // Pick the grid whose tiles come closest to a comfortable 4:3.
    let best = null;
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols), ratio = (innerWidth / cols) / (innerHeight / rows);
      const cost = Math.abs(Math.log(ratio / 1.33)) + (cols * rows - n) * 0.3;
      if (!best || cost < best.cost) best = { cols, rows, cost };
    }
    if (n === 2) best = wide ? { cols: 2, rows: 1 } : { cols: 1, rows: 2 };
    const grid = $('big-grid');
    grid.style.setProperty('--cols', best.cols); grid.style.setProperty('--rows', best.rows);
    grid.style.setProperty('--digits', Math.max(3, ...totals.map((t) => String(t).length)));
    $('big-title').textContent = `${g.title || 'Scores'}, ${g.rounds.length ? `after round ${g.rounds.length}` : 'no rounds yet'}`;
    grid.replaceChildren(...g.players.map((p, i) => {
      const seat = tint(make('div', 'seat' + (places[i] === 1 ? ' lead' : '')), p.color);
      seat.append(make('div', 'name', p.name), make('div', 'total', num(totals[i])));
      if (places[i]) seat.append(make('div', 'place', ordinal(places[i])));
      return seat;
    }));
  }
  function openBig() { $('big').hidden = false; renderBig(); keepAwake(); if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); $('close-big').focus(); }
  function closeBig() { if ($('big').hidden) return; $('big').hidden = true; keepAwake(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  $('open-big').addEventListener('click', openBig);
  $('close-big').addEventListener('click', closeBig);
  $('big-round').addEventListener('click', () => openRound(-1));
  addEventListener('resize', () => { if (!$('big').hidden) renderBig(); });
  // Leaving full screen with Esc or a gesture also leaves this view.
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) closeBig(); });

  // ---- Turn order ----
  const people = () => (state.game ? state.game.players : state.players);
  function renderOrder() {
    $('order-list').replaceChildren(...people().map((p, i) => {
      const li = make('li'); li.append(make('b', '', String(i + 1)), dot(p.color), make('span', '', Game.label(p))); return li;
    }));
    const alone = people().length < 2;
    $('shuffle').disabled = alone; $('starter').disabled = alone;
    if (alone) $('order-note').textContent = 'Add more players on the Scores tab first.';
  }
  function useOrder(list) {
    if (state.game) change(Game.reorder(state.game, list.map((p) => p.color))); else { state.players = list; renderSetup(); }
    // A half-typed round belongs to the old order.
    state.draft = null; state.timer.turn = 0; save(); renderOrder();
    $('order-note').textContent = `${Game.label(people()[0])} goes first.`;
  }
  $('shuffle').addEventListener('click', () => useOrder(Game.shuffle(people())));
  $('starter').addEventListener('click', () => useOrder(Game.rotate(people(), Game.randInt(people().length))));

  // ---- Turn timer ----
  let endsAt = 0, ticker = 0, audio = null;
  const left = () => (endsAt ? Math.max(0, endsAt - Date.now()) : state.timer.left);
  function renderTimer() {
    const t = state.timer, list = people(), p = list[t.turn % list.length], ms = left(), up = ms === 0;
    $('turn-name').textContent = Game.label(p); tint($('turn-name'), p.color);
    $('time').textContent = Game.clock(ms);
    const note = up ? "Time's up" : '';
    if ($('time-note').textContent !== note) $('time-note').textContent = note;
    $('timer-card').classList.toggle('up', up);
    $('start-pause').textContent = endsAt ? 'Pause' : 'Start'; $('start-pause').disabled = up;
    $('next-turn').textContent = list.length > 1 ? 'Next player' : 'Next turn';
    $('per-turn').textContent = Game.clock(t.secs * 1000);
    $('less-time').disabled = t.secs <= 5; $('more-time').disabled = t.secs >= 3600;
    $('sound').checked = t.sound;
    document.querySelector('[data-tab=timer]').textContent = endsAt ? Game.clock(ms) : 'Timer';
  }
  function runTimer() {
    if (!audio && window.AudioContext) audio = new AudioContext();
    if (audio && audio.state === 'suspended') audio.resume();
    endsAt = Date.now() + state.timer.left;
    clearInterval(ticker); ticker = setInterval(tick, 200); keepAwake(); renderTimer();
  }
  function pauseTimer() { state.timer.left = left(); endsAt = 0; clearInterval(ticker); keepAwake(); renderTimer(); }
  function tick() {
    if (left() > 0) { renderTimer(); return; }
    pauseTimer(); save(); beep();
  }
  function beep() {
    if (!state.timer.sound || !audio) return;
    for (let i = 0; i < 3; i++) {
      const o = audio.createOscillator(), v = audio.createGain(), at = audio.currentTime + i * 0.28;
      o.frequency.value = 880; v.gain.setValueAtTime(0.25, at); v.gain.exponentialRampToValueAtTime(0.001, at + 0.2);
      o.connect(v).connect(audio.destination); o.start(at); o.stop(at + 0.22);
    }
  }
  $('start-pause').addEventListener('click', () => { if (endsAt) pauseTimer(); else runTimer(); save(); });
  $('next-turn').addEventListener('click', () => {
    endsAt = 0; state.timer.turn = (state.timer.turn + 1) % people().length; state.timer.left = state.timer.secs * 1000; runTimer(); save();
  });
  $('reset-time').addEventListener('click', () => { pauseTimer(); state.timer.left = state.timer.secs * 1000; renderTimer(); save(); });
  function setTime(dir) {
    const s = state.timer.secs, step = (dir > 0 ? s < 30 : s <= 30) ? 5 : (dir > 0 ? s < 120 : s <= 120) ? 15 : 60;
    pauseTimer(); state.timer.secs = Math.max(5, Math.min(3600, s + dir * step)); state.timer.left = state.timer.secs * 1000; renderTimer(); save();
  }
  $('less-time').addEventListener('click', () => setTime(-1));
  $('more-time').addEventListener('click', () => setTime(1));
  $('sound').addEventListener('change', () => { state.timer.sound = $('sound').checked; save(); });
  addEventListener('pagehide', () => { state.timer.left = left(); save(); });

  // Keep the screen on while the timer runs or the big screen is open, where the browser allows it.
  let lock = null;
  async function keepAwake() {
    const want = !!endsAt || !$('big').hidden;
    try {
      if (want && !lock && navigator.wakeLock && !document.hidden) {
        lock = await navigator.wakeLock.request('screen');
        lock.addEventListener('release', () => { lock = null; });
        if (!endsAt && $('big').hidden && lock) lock.release();
      } else if (!want && lock) await lock.release();
    } catch { lock = null; }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (endsAt) { state.timer.left = left(); save(); } } else keepAwake(); });

  // ---- Dice and quick decisions ----
  const log = [];
  function drawDice(values, sides) {
    $('dice').replaceChildren(...values.map((v) => {
      if (sides !== 6) return make('div', 'die', String(v));
      const die = make('div', 'die pips');
      for (const at of PIPS[v]) { const pip = make('span', 'pip'); pip.style.gridArea = `${Math.ceil(at / 3)} / ${((at - 1) % 3) + 1}`; die.append(pip); }
      return die;
    }));
  }
  function renderDice() {
    const d = state.dice;
    $('dice-count').textContent = d.count; $('sides').value = d.sides; $('maybe').checked = d.maybe;
    $('less-dice').disabled = d.count <= 1; $('more-dice').disabled = d.count >= 6;
    drawDice(Array(d.count).fill(d.sides), d.sides); $('dice-total').textContent = '';
    save();
  }
  $('less-dice').addEventListener('click', () => { state.dice.count--; renderDice(); });
  $('more-dice').addEventListener('click', () => { state.dice.count++; renderDice(); });
  $('sides').addEventListener('change', () => { state.dice.sides = Number($('sides').value); renderDice(); });
  $('roll').addEventListener('click', () => {
    const { count, sides } = state.dice, values = Game.roll(count, sides), total = values.reduce((a, b) => a + b, 0);
    drawDice(values, sides);
    const box = $('dice'); box.classList.remove('rolling'); void box.offsetWidth; box.classList.add('rolling');
    $('dice-total').textContent = count > 1 ? `${values.join(' + ')} = ${total}` : `You rolled ${total}`;
    log.unshift(total); log.length = Math.min(log.length, 8);
    $('roll-log').textContent = log.length > 1 ? `Earlier rolls: ${log.slice(1).join(', ')}` : '';
  });
  let deciding = 0;
  function decide(options) {
    clearTimeout(deciding);
    $('decision').textContent = '…';
    deciding = setTimeout(() => { $('decision').textContent = options[Game.randInt(options.length)]; }, 350);
  }
  $('coin').addEventListener('click', () => decide(['Heads', 'Tails']));
  $('yesno').addEventListener('click', () => decide(state.dice.maybe ? ['Yes', 'No', 'Maybe'] : ['Yes', 'No']));
  $('maybe').addEventListener('change', () => { state.dice.maybe = $('maybe').checked; save(); });

  // ---- Past games ----
  function renderPast() {
    $('past-empty').hidden = state.past.length > 0; $('clear-past').hidden = !state.past.length;
    $('past-list').replaceChildren(...state.past.map((g, i) => {
      const li = make('li'), acts = make('div', 'actions');
      const when = g.ended ? new Date(g.ended).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
      const rounds = `${g.rounds.length} round${g.rounds.length === 1 ? '' : 's'}`;
      const again = button('Rematch', () => {
        if (state.game) ask('Finish the game you are scoring now before starting a rematch.', 'Go to scores', () => showTab('score'));
        else start(Game.newGame(g.players, g));
      });
      acts.append(again, button('Delete', () => ask('Delete this game? This can\'t be undone.', 'Delete', () => { state.past.splice(i, 1); save(); renderPast(); })));
      li.append(make('h2', '', headline(g)), make('p', 'muted', [g.title, when, rounds].filter(Boolean).join(', ')),
        make('p', 'scores', Game.standings(g).map((s) => `${s.name} ${num(s.total)}`).join(', ')), acts);
      return li;
    }));
  }
  $('clear-past').addEventListener('click', () => ask(`Delete all ${state.past.length} past games? This can't be undone.`, 'Delete all', () => { state.past = []; save(); renderPast(); }));

  // The Android app's back button: go up one level, or return false to leave.
  window.vedyaBack = () => {
    if (!$('big').hidden) { closeBig(); return true; }
    if (tab !== 'score') { showTab('score'); return true; }
    return false;
  };

  renderScore(); renderTimer(); renderDice();
})();

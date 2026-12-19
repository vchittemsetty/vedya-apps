// All-in-One Math UI.
(() => {
  const KEY = 'vedya-all-in-one-math-v1';
  const $ = (id) => document.getElementById(id);
  let cfg = { ops: ['+'], max: 10, count: 20, solveOn: false };
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* ignore bad saved data */ }
  let run = null; // { problem, results: [], solvedThis }

  function show(id) { for (const s of ['setup', 'practice', 'review']) $(s).hidden = s !== id; $('settings-btn').hidden = id === 'setup'; }

  function loadSetup() {
    document.querySelectorAll('input[name=op]').forEach((c) => { c.checked = cfg.ops.includes(c.value); });
    $('max').value = String(cfg.max); $('count').value = String(cfg.count); $('solve-on').checked = cfg.solveOn;
  }

  function start() {
    const ops = [...document.querySelectorAll('input[name=op]:checked')].map((c) => c.value);
    if (!ops.length) { $('setup-error').textContent = 'Pick at least one operation.'; return; }
    $('setup-error').textContent = '';
    cfg = { ops, max: Number($('max').value), count: Number($('count').value), solveOn: $('solve-on').checked };
    localStorage.setItem(KEY, JSON.stringify(cfg));
    run = { problem: null, results: [] };
    show('practice');
    $('solve').hidden = !cfg.solveOn;
    nextProblem();
  }

  function nextProblem() {
    if (cfg.count && run.results.length >= cfg.count) { review(); return; }
    run.problem = MathGen.next(cfg.ops, cfg.max, run.problem);
    run.solvedThis = false;
    $('problem').textContent = `${run.problem.text} = ?`;
    $('answer').value = ''; $('feedback').textContent = ''; $('feedback').className = 'feedback';
    updateProgress();
    if (matchMedia('(pointer: fine)').matches) $('answer').focus();
  }

  function updateProgress() {
    const done = run.results.length;
    $('progress').textContent = cfg.count ? `Problem ${Math.min(done + 1, cfg.count)} of ${cfg.count}` : `Problem ${done + 1}`;
    const right = run.results.filter((r) => r.right).length;
    $('tally').textContent = `${right} right · ${done - right} wrong`;
  }

  let waiting = false;
  function check(e) {
    e.preventDefault();
    if (waiting) return;
    const raw = $('answer').value.trim();
    if (!/^\d+$/.test(raw)) { $('feedback').textContent = 'Type a number first.'; $('feedback').className = 'feedback'; return; }
    const given = Number(raw), p = run.problem;
    const right = given === p.answer && !run.solvedThis;
    run.results.push({ text: p.text, answer: p.answer, given, right, solved: run.solvedThis });
    $('feedback').textContent = given === p.answer ? (run.solvedThis ? 'That\'s it. Now try one on your own!' : 'Correct!') : `Not quite. ${p.text} = ${p.answer}`;
    $('feedback').className = 'feedback ' + (given === p.answer ? 'good' : 'bad');
    updateProgress();
    waiting = true;
    setTimeout(() => { waiting = false; nextProblem(); }, given === p.answer ? 700 : 1800);
  }

  function solve() {
    run.solvedThis = true;
    $('answer').value = String(run.problem.answer);
    $('feedback').textContent = `${run.problem.text} = ${run.problem.answer}. Press Check to continue.`;
    $('feedback').className = 'feedback';
  }

  function review() {
    show('review');
    const total = run.results.length, right = run.results.filter((r) => r.right).length;
    $('review-title').textContent = total && right === total ? 'Perfect score!' : 'Review';
    $('review-summary').textContent = total ? `${right} of ${total} right (${Math.round((100 * right) / total)}%).` : 'No problems answered yet.';
    renderReview();
  }
  function renderReview() {
    const only = $('only-wrong').checked;
    $('review-list').replaceChildren(...run.results.filter((r) => !only || !r.right).map((r) => {
      const li = document.createElement('li');
      li.className = r.right ? 'right' : 'wrong';
      li.textContent = `${r.text} = ${r.answer} `;
      const note = document.createElement('span');
      note.textContent = r.right ? '✓' : r.solved ? '(used Solve)' : `(you said ${r.given})`;
      li.append(note); return li;
    }));
  }

  const pad = $('pad');
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '⌫']) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = k; b.setAttribute('aria-label', k === '⌫' ? 'Delete' : k);
    b.addEventListener('click', () => {
      const inp = $('answer');
      if (k === '⌫') inp.value = inp.value.slice(0, -1);
      else if (inp.value.length < 7) inp.value += k;
    });
    pad.append(b);
  }
  const enter = document.createElement('button');
  enter.type = 'submit'; enter.setAttribute('form', 'answer-form'); enter.textContent = '✓'; enter.className = 'primary';
  enter.setAttribute('aria-label', 'Check'); enter.style.gridColumn = 'span 4';
  pad.append(enter);

  $('start').addEventListener('click', start);
  $('answer-form').addEventListener('submit', check);
  $('solve').addEventListener('click', solve);
  $('finish').addEventListener('click', review);
  $('again').addEventListener('click', () => { loadSetup(); start(); });
  $('change').addEventListener('click', () => { loadSetup(); show('setup'); });
  $('settings-btn').addEventListener('click', () => { loadSetup(); show('setup'); });
  $('only-wrong').addEventListener('change', renderReview);
  loadSetup();
})();

// Connection to a game room. Used by every VMC game that can be played online.
// game: its name on the service, or a function that gives it.
// on.message(data): the room sent something. on.lost(): dropped, trying again. on.end(code): stopped for good (0 = could not reach it).
function Online(url, game, on) {
  let ws = null, code = '', hello = null, tries = 0, retry = 0, limit = 0, heard = 0, active = false, joined = false;

  function drop(s, why) {
    if (s !== ws) return;
    ws = null; clearTimeout(limit); s.close();
    if (!active) return;
    if (why >= 4000 || !joined) { active = false; on.end(why >= 4000 ? why : 0); return; }
    on.lost(); retry = setTimeout(open, Math.min(15000, 1000 * 2 ** tries++));
  }
  function open() {
    clearTimeout(retry);
    const s = ws = new WebSocket(`${url}/${code ? 'join' : 'new'}/${typeof game === 'function' ? game() : game}${code ? '/' + code : ''}`);
    limit = setTimeout(() => drop(s, 0), 10000);
    s.onopen = () => s.send(JSON.stringify(hello));
    s.onclose = (e) => drop(s, e.code);
    s.onmessage = (e) => {
      if (s !== ws) return;
      heard = Date.now(); if (e.data === 'pong') return;
      const d = JSON.parse(e.data);
      if (d.t === 'state') { clearTimeout(limit); code = d.code; joined = true; tries = 0; }
      on.message(d);
    };
  }
  // A phone can lose its connection without being told, so check that the room still answers.
  setInterval(() => {
    if (!active || !ws || ws.readyState !== 1) return;
    if (Date.now() - heard > 50000) drop(ws, 0); else ws.send('ping');
  }, 20000);
  const hurry = () => { if (active && !ws && !document.hidden) { tries = 0; open(); } };
  addEventListener('online', hurry); document.addEventListener('visibilitychange', hurry);

  return {
    // resume: this device was already in the game, so keep trying even if the first attempt fails.
    start({ code: c = '', key, settings, resume = false }) { this.stop(); code = c; hello = { t: 'hello', key, settings }; tries = 0; joined = resume; active = true; open(); },
    stop() { active = false; clearTimeout(retry); clearTimeout(limit); const s = ws; ws = null; if (s) s.close(); },
    send(d) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(d)); },
  };
}

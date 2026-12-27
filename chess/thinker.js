// The computer player, off to one side so the board stays smooth while it thinks.
importScripts('engine.js');
const games = {};
onmessage = ({ data: { id, kind, moves, level } }) => { const E = games[kind] = games[kind] || Chess.game({ kind }); postMessage({ id, m: E.pick(E.replay(moves), level) }); };

// Puts the numbers and words on the painted board. Everything here is our own drawing.
// board.webp and below.webp are painted by tools/param-art.py, and snakes.webp by tools/paint-snakes.py, from the positions in engine.js.
const BoardArt = (() => {
  const { LADDERS, SNAKES, GOAL, place } = Paramapada;
  const S = 100, TOP = 270, W = 1100, H = 1640, SHORT = TOP + 1275;
  const mid = (n) => { const [c, r] = place(n); return [c * S + S / 2, TOP + r * S + S / 2]; };
  // names: {id: [first end, other end]} to write in the squares, or nothing on small screens.
  // title: 11 syllables that spell the name of the game along the top row, read from 132 to 122.
  function draw(names, title) {
    const end = {}; for (const l of LADDERS) { end[l.from] = [l, 0]; end[l.to] = [l, 1]; } for (const s of SNAKES) end[s.from] = [s, 0];
    let words = '';
    for (let n = 1; n <= GOAL; n++) {
      const [c, r] = place(n), x = c * S, y = TOP + r * S, e = end[n];
      words += `<text class="num" x="${x + 11}" y="${y + 29}">${n}</text>`;
      if (n > 121) words += `<text class="big${title[0] < '\u0900' ? ' latin' : title[0] > '\u0b7f' && title[0] < '\u0c00' ? ' tamil' : ''}" x="${x + 50}" y="${y + 84}" text-anchor="middle">${title[GOAL - n]}</text>`;
      const name = names && (e && names[e[0].id] ? names[e[0].id][e[1]] : '');
      if (name) words += `<text class="nm" x="${x + 50}" y="${y + 92}" text-anchor="middle"${name.length > 9 ? ' textLength="92" lengthAdjust="spacingAndGlyphs"' : ''}>${name}</text>`;
    }
    const shade = (h, cls) => `<g class="${cls}" fill="#1b1020" fill-opacity=".055">${[0, 3, 6, 9, 12, 15, 18, 21].map((s) => `<rect x="${-s}" y="${12 - s}" width="${W + 2 * s}" height="${h + 2 * s}" rx="${60 + s}"/>`).join('')}</g>`;
    return `<g>${shade(SHORT, 'above')}${shade(H, 'below')}<image href="board.webp" width="1100" height="1545"/><image class="below" href="below.webp" y="1470" width="1100" height="170"/><image href="snakes.webp" x="0" y="${TOP - 70}" width="1100" height="1270"/><g class="words">${words}</g></g>`;
  }
  // Where players wait before their first throw: along the bottom edge.
  const wait = (p) => [60 + p * 70, TOP + 1200 + 38];
  return { W, H, SHORT, mid, wait, draw };
})();

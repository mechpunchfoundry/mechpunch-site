// The built-in opponent: a small chess engine that speaks UCI from a Web Worker.
// It takes text commands by postMessage and answers with text lines, like any other UCI engine.
import { Chess, search, sqName, TYPES } from './chess.js';
let g = new Chess(), skill = 20;
const say = s => postMessage(s), uciOf = m => sqName(m.from) + sqName(m.to) + (m.promo ? TYPES[m.promo].toLowerCase() : '');
onmessage = e => {
  for (const line of String(e.data).split('\n')) {
    const w = line.trim().split(/\s+/), arg = k => { const i = w.indexOf(k); return i < 0 ? undefined : w[i + 1]; };
    if (w[0] === 'uci') { say('id name Faction Chess'); say('id author Faction Chess'); say('option name Skill Level type spin default 20 min 0 max 20'); say('uciok'); }
    else if (w[0] === 'isready') say('readyok');
    else if (w[0] === 'setoption' && /skill level/i.test(line)) skill = Math.max(0, Math.min(20, +arg('value') || 0));
    else if (w[0] === 'ucinewgame') g = new Chess();
    else if (w[0] === 'position') {
      const mi = w.indexOf('moves'); g = w[1] === 'fen' ? new Chess(w.slice(2, mi < 0 ? undefined : mi).join(' ')) : new Chess();
      if (mi > 0) for (const u of w.slice(mi + 1)) { const m = g.moves().find(x => uciOf(x) === u); if (!m) break; g.play(m); }
    } else if (w[0] === 'go') {
      if (!g.moves().length) { say('bestmove (none)'); continue; }
      const side = g.turn > 0 ? 'w' : 'b', clock = +arg(side + 'time'), ms = +arg('movetime') || (clock ? clock / 30 + (+arg(side + 'inc') || 0) * .8 : 1000), cap = 1 + Math.round(skill * .55);
      const r = search(g, { depth: Math.min(+arg('depth') || 64, skill >= 20 ? 64 : cap), ms, noise: (20 - skill) * 7, info: say });
      say('bestmove ' + uciOf(r));
    } else if (w[0] === 'quit') close();
  }
};

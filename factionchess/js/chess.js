// Chess rules and search. Squares are 0..63 = rank*8+file (a1 = 0).
// Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king; negative = black.
export const TYPES = ['', 'P', 'N', 'B', 'R', 'Q', 'K'];
export const sqName = s => 'abcdefgh'[s & 7] + ((s >> 3) + 1);
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]], ALL = [...DIAG, ...ORTH];
const LEAP = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const DIRS = { 2: LEAP, 3: DIAG, 4: ORTH, 5: ALL, 6: ALL };

export class Chess {
  constructor(fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1') { this.load(fen); }
  load(fen) {
    const [b, t, c, e, h] = fen.split(' ');
    this.b = new Int8Array(64);
    b.split('/').forEach((row, i) => {
      let f = 0;
      for (const ch of row) {
        if (ch > '0' && ch < '9') { f += +ch; continue; }
        const p = TYPES.indexOf(ch.toUpperCase());
        this.b[(7 - i) * 8 + f++] = ch === ch.toUpperCase() ? p : -p;
      }
    });
    this.turn = t === 'w' ? 1 : -1;
    this.castle = (c.includes('K') ? 1 : 0) | (c.includes('Q') ? 2 : 0) | (c.includes('k') ? 4 : 0) | (c.includes('q') ? 8 : 0);
    this.ep = e === '-' ? -1 : (+e[1] - 1) * 8 + 'abcdefgh'.indexOf(e[0]);
    this.half = +h || 0; this.hist = []; this.keys = [this.key()];
  }
  key() { return this.b.join('') + this.turn + '/' + this.castle + '/' + this.ep; }
  attacked(s, by) {
    const b = this.b, f = s & 7, r = s >> 3;
    for (const df of [-1, 1]) { const x = f + df, y = r - by; if (x >= 0 && x < 8 && y >= 0 && y < 8 && b[y * 8 + x] === by) return true; }
    for (const [dx, dy] of LEAP) { const x = f + dx, y = r + dy; if (x >= 0 && x < 8 && y >= 0 && y < 8 && b[y * 8 + x] === 2 * by) return true; }
    for (let i = 0; i < 8; i++) {
      const [dx, dy] = ALL[i], sl = i < 4 ? 3 : 4;
      for (let x = f + dx, y = r + dy, n = 1; x >= 0 && x < 8 && y >= 0 && y < 8; x += dx, y += dy, n++) {
        const p = b[y * 8 + x] * by;
        if (p) { if (p === sl || p === 5 || (n === 1 && p === 6)) return true; break; }
      }
    }
    return false;
  }
  king(c) { return this.b.indexOf(6 * c); }
  inCheck(c = this.turn) { return this.attacked(this.king(c), -c); }
  pseudo(capsOnly) {
    const out = [], b = this.b, t = this.turn;
    for (let s = 0; s < 64; s++) {
      const p = b[s] * t; if (p <= 0) continue;
      const f = s & 7, r = s >> 3;
      if (p === 1) {
        const push = (to, cap, ep) => {
          const y = to >> 3;
          if (y === 0 || y === 7) for (const pr of capsOnly ? [5] : [5, 2, 4, 3]) out.push({ from: s, to, p, cap, promo: pr });
          else out.push({ from: s, to, p, cap, ep });
        };
        const a = s + 8 * t;
        if (!b[a]) {
          if (!capsOnly || a >> 3 === 0 || a >> 3 === 7) push(a, 0);
          if (!capsOnly && r === (t > 0 ? 1 : 6) && !b[a + 8 * t]) out.push({ from: s, to: a + 8 * t, p, cap: 0, dbl: 1 });
        }
        for (const df of [-1, 1]) {
          if (f + df < 0 || f + df > 7) continue;
          const c = a + df;
          if (b[c] * t < 0) push(c, -b[c] * t); else if (c === this.ep) push(c, 1, 1);
        }
      } else {
        for (const [dx, dy] of DIRS[p]) for (let x = f + dx, y = r + dy; x >= 0 && x < 8 && y >= 0 && y < 8; x += dx, y += dy) {
          const to = y * 8 + x, q = b[to] * t;
          if (q > 0) break;
          if (q || !capsOnly) out.push({ from: s, to, p, cap: -q });
          if (q || p === 2 || p === 6) break;
        }
        if (p === 6 && !capsOnly) {
          const k = t > 0 ? 1 : 4, h = t > 0 ? 0 : 56;
          if (s === h + 4 && this.castle & (k | k * 2) && !this.attacked(s, -t)) {
            if (this.castle & k && !b[h + 5] && !b[h + 6] && !this.attacked(h + 5, -t)) out.push({ from: s, to: h + 6, p, cap: 0, castle: [h + 7, h + 5] });
            if (this.castle & k * 2 && !b[h + 3] && !b[h + 2] && !b[h + 1] && !this.attacked(h + 3, -t)) out.push({ from: s, to: h + 2, p, cap: 0, castle: [h, h + 3] });
          }
        }
      }
    }
    return out;
  }
  make(m) {
    const b = this.b, t = this.turn;
    this.hist.push([m, this.castle, this.ep, this.half]);
    b[m.from] = 0; if (m.ep) b[m.to - 8 * t] = 0;
    b[m.to] = (m.promo || m.p) * t;
    if (m.castle) { b[m.castle[1]] = b[m.castle[0]]; b[m.castle[0]] = 0; }
    for (const s of [m.from, m.to]) this.castle &= ~({ 4: 3, 60: 12, 7: 1, 0: 2, 63: 4, 56: 8 }[s] || 0);
    this.ep = m.dbl ? m.from + 8 * t : -1;
    this.half = m.p === 1 || m.cap ? 0 : this.half + 1;
    this.turn = -t;
  }
  unmake() {
    const [m, c, e, h] = this.hist.pop(), b = this.b, t = this.turn = -this.turn;
    if (m.castle) { b[m.castle[0]] = b[m.castle[1]]; b[m.castle[1]] = 0; }
    b[m.from] = m.p * t; b[m.to] = m.ep ? 0 : -m.cap * t;
    if (m.ep) b[m.to - 8 * t] = -t;
    this.castle = c; this.ep = e; this.half = h; return m;
  }
  moves() {
    return this.pseudo().filter(m => { this.make(m); const ok = !this.inCheck(-this.turn); this.unmake(); return ok; });
  }
  play(m) { this.make(m); this.keys.push(this.key()); }
  undo() { this.keys.pop(); return this.unmake(); }
  san(m) { // call before play()
    if (m.castle) return (m.to & 7) === 6 ? 'O-O' : 'O-O-O';
    const legal = this.moves();
    let s = m.p === 1 ? (m.cap ? 'abcdefgh'[m.from & 7] : '') : TYPES[m.p];
    const same = m.p > 1 ? legal.filter(x => x.p === m.p && x.to === m.to && x.from !== m.from) : [];
    if (same.length) s += !same.some(x => (x.from & 7) === (m.from & 7)) ? sqName(m.from)[0] : !same.some(x => x.from >> 3 === m.from >> 3) ? sqName(m.from)[1] : sqName(m.from);
    s += (m.cap ? 'x' : '') + sqName(m.to) + (m.promo ? '=' + TYPES[m.promo] : '');
    this.make(m); if (this.inCheck()) s += this.moves().length ? '+' : '#'; this.unmake();
    return s;
  }
  status() {
    if (!this.moves().length) return this.inCheck() ? 'checkmate' : 'stalemate';
    if (this.half >= 100) return 'fifty-move draw';
    const k = this.keys[this.keys.length - 1];
    if (this.keys.filter(x => x === k).length >= 3) return 'draw by repetition';
    const rest = [...this.b].map(Math.abs).filter(p => p && p !== 6);
    if (!rest.length || (rest.length === 1 && (rest[0] === 2 || rest[0] === 3))) return 'draw, too few pieces';
    return this.inCheck() ? 'check' : '';
  }
}

const VAL = [0, 100, 320, 335, 500, 950, 0];
const PST = (() => {
  const t = [];
  for (let p = 0; p < 7; p++) {
    t[p] = new Int16Array(64);
    for (let s = 0; s < 64; s++) {
      const f = s & 7, r = s >> 3, c = 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5)), m = 7 - Math.abs(f - 3.5) - Math.abs(r - 3.5);
      t[p][s] = [0,
        r * r * 1.5 + (r > 1 && f > 1 && f < 6 ? 6 * Math.min(r, 4) - 4 : 0) - (r === 1 && (f === 3 || f === 4) ? 14 : 0),
        m * 9 - 32, m * 4 - 10 - (r === 0 ? 10 : 0), (r === 6 ? 22 : 0) + (f === 3 || f === 4 ? 6 : 0), c * 3 - (r === 0 ? 0 : 2),
        r === 0 ? (f === 6 || f === 2 ? 34 : f === 3 || f === 5 ? -8 : 4) : -14 * r][p];
    }
  }
  return t;
})();
function evaluate(g) {
  let s = 0, mat = 0;
  for (let i = 0; i < 64; i++) { const p = g.b[i]; if (p) mat += VAL[Math.abs(p)]; }
  for (let i = 0; i < 64; i++) {
    const p = g.b[i]; if (!p) continue;
    const c = p > 0 ? 1 : -1, a = p * c, q = c > 0 ? i : i ^ 56;
    s += c * (VAL[a] + (a === 6 && mat < 2600 ? 24 - 6 * (Math.abs((q & 7) - 3.5) + Math.abs((q >> 3) - 3.5)) : PST[a][q]));
  }
  return s * g.turn + 8;
}
const order = (ms, pv) => ms.sort((a, b) => sc(b) - sc(a)), sc = m => (m.hot || 0) + (m.cap ? m.cap * 100 - m.p + 50 : 0) + (m.promo || 0) * 90;
// Iterative-deepening alpha-beta with a transposition table, killers and quiescence.
const Z = (() => { let a = 1234567, r = () => { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return a | 0; }; return Array.from({ length: 2 }, () => Int32Array.from({ length: 13 * 64 + 100 }, r)); })();
const TT = new Map();
function hash(g) {
  let a = g.turn > 0 ? 0 : Z[0][850], b = g.turn > 0 ? 0 : Z[1][850];
  for (let s = 0; s < 64; s++) { const p = g.b[s]; if (p) { const i = (p + 6) * 64 + s; a ^= Z[0][i]; b ^= Z[1][i]; } }
  a ^= Z[0][832 + g.castle]; b ^= Z[1][832 + g.castle]; if (g.ep >= 0) { a ^= Z[0][860 + (g.ep & 7)]; b ^= Z[1][860 + (g.ep & 7)]; }
  return (a >>> 0) * 1048576 + (b & 1048575);
}
export function search(g, { depth = 64, ms = 900, noise = 0, info } = {}) {
  const t0 = Date.now(), end = t0 + ms, stop = {}, seen = new Set(g.keys.slice(0, -1)), killers = []; let n = 0; TT.clear();
  const q = (a, b, d) => {
    if ((++n & 1023) === 0 && Date.now() > end) throw stop;
    const e = evaluate(g); if (e >= b) return b; if (e > a) a = e; if (d <= 0) return a;
    for (const m of order(g.pseudo(true))) {
      if (e + VAL[m.cap] + 200 < a && !m.promo) continue;
      g.make(m); if (g.inCheck(-g.turn)) { g.unmake(); continue; }
      let v; try { v = -q(-b, -a, d - 1); } finally { g.unmake(); } if (v >= b) return b; if (v > a) a = v;
    }
    return a;
  };
  const ab = (a, b, d, ply) => {
    const chk = g.inCheck(); if (chk) d++;
    if (d <= 0) return q(a, b, 8);
    if ((++n & 1023) === 0 && Date.now() > end) throw stop;
    if (g.half >= 100) return 0;
    const h = hash(g), t = TT.get(h);
    if (t && t.d >= d && Math.abs(t.v) < 29000 && (t.f === 0 || (t.f > 0 ? t.v >= b : t.v <= a))) return t.v;
    if (!chk && d >= 3 && b < 29000 && ply > 1 && evaluate(g) >= b && g.b.some(p => p * g.turn > 1 && p * g.turn < 6)) { // null move
      const ep = g.ep; g.turn = -g.turn; g.ep = -1; let v; try { v = -ab(-b, -b + 1, d - 3, ply + 1); } finally { g.turn = -g.turn; g.ep = ep; } if (v >= b) return b;
    }
    let any = 0, best = -1e6, bm = 0; const a0 = a, ks = killers[ply] || 0, ms = g.pseudo();
    for (const m of ms) { const k = m.from * 64 + m.to + 1; m.hot = t && t.m === k ? 1e6 : k === ks ? 90 : 0; }
    for (const m of order(ms)) {
      g.make(m); if (g.inCheck(-g.turn)) { g.unmake(); continue; }
      any++; let v; try {
        if (any === 1) v = -ab(-b, -a, d - 1, ply + 1);
        else { const r = any > 4 && d >= 3 && !m.cap && !m.promo && !chk ? 1 : 0; v = -ab(-a - 1, -a, d - 1 - r, ply + 1); if (v > a && (r || v < b)) v = -ab(-b, -a, d - 1, ply + 1); }
      } finally { g.unmake(); }
      if (v > best) { best = v; bm = m.from * 64 + m.to + 1; }
      if (v > a) a = v;
      if (a >= b) { if (!m.cap) killers[ply] = bm; break; }
    }
    if (!any) return chk ? -30000 + ply : 0;
    if (TT.size > 4e5) TT.clear(); TT.set(h, { d, v: best, f: best >= b ? 1 : best <= a0 ? -1 : 0, m: bm }); return best;
  };
  const root = g.moves(); root.forEach(m => m.n = (Math.random() - .5) * noise + Math.random() * 6);
  let best = root[0];
  try {
    for (let d = 1; d <= depth; d++) {
      let a = -1e6, cur = null; order(root);
      for (const m of root) {
        g.make(m); let v; try { v = seen.has(g.key()) ? -40 : -ab(-1e6, -a + noise + 7, d - 1, 1); } finally { g.unmake(); }
        v += m.n; if (v > a) { a = v; cur = m; }
      }
      best = cur; root.forEach(m => m.hot = m === best ? 1e6 : 0);
      const dt = Date.now() - t0; info?.(`info depth ${d} score cp ${Math.round(a)} nodes ${n} time ${dt} nps ${Math.round(n / (dt + 1) * 1000)} pv ${sqName(best.from)}${sqName(best.to)}`);
      if (Math.abs(a) > 29000 || root.length === 1 && d > 1 || dt > ms * .6) break;
    }
  } catch (e) { if (e !== stop) throw e; }
  return best;
}
export function fenOf(g) {
  let s = '';
  for (let r = 7; r >= 0; r--) {
    let e = 0;
    for (let f = 0; f < 8; f++) { const p = g.b[r * 8 + f]; if (!p) { e++; continue; } if (e) s += e; e = 0; s += p > 0 ? TYPES[p] : TYPES[-p].toLowerCase(); }
    if (e) s += e; if (r) s += '/';
  }
  return `${s} ${g.turn > 0 ? 'w' : 'b'} ${['K', 'Q', 'k', 'q'].filter((_, i) => g.castle >> i & 1).join('') || '-'} ${g.ep < 0 ? '-' : sqName(g.ep)} ${g.half} 1`;
}

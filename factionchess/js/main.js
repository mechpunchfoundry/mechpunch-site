import * as T from 'three';
import { Chess, sqName, TYPES } from './chess.js';
import { UciEngine } from './uci.js';
import { Stage } from './stage.js';
import { FX } from './fx.js';
import { Sfx } from './audio.js';
import { Actor, pose, setDetail } from './rig.js';
import { Director, parse } from './fights.js';
import { FACTIONS } from './factions/index.js';
const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), qs = new URLSearchParams(location.search);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b), sleep = ms => new Promise(r => setTimeout(r, ms));
const LEVELS = { Novice: { skill: 1, ms: 250 }, Captain: { skill: 7, ms: 600 }, Warlord: { skill: 13, ms: 1000 }, Grandmaster: { skill: 20, ms: 1800 } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sqPos = s => [(s & 7) - 3.5, 3.5 - (s >> 3)];

/* ---------- game clock: fights run on it, so hit-stops and slow motion affect everything ---------- */
class Clock {
  constructor() { this.jobs = []; this.real = []; this.scale = 1; this.stopT = 0; this.slow = 1; this.slowT = 0; this.fast = 1; }
  wait(s) { return s <= 0 ? Promise.resolve() : this.run(s, null); }
  run(d, fn) { return new Promise(ok => this.jobs.push({ t: 0, d: Math.max(d, .001), fn, ok })); }
  stop(s) { if (this.fast > 1) return Promise.resolve(); this.stopT = Math.max(this.stopT, s); return new Promise(ok => this.real.push({ t: s, ok })); }
  slowmo(k, s) { if (this.fast > 1) return Promise.resolve(); this.slow = k; this.slowT = s; return new Promise(ok => this.real.push({ t: s, ok })); }
  tick(rdt) {
    this.stopT -= rdt; this.slowT -= rdt; const target = this.slowT > 0 ? this.slow : 1; this.scale += (target - this.scale) * Math.min(1, rdt * 9);
    const dt = rdt * (this.stopT > 0 ? .03 : this.scale) * this.fast;
    this.real = this.real.filter(j => (j.t -= rdt) > 0 || (j.ok(), false));
    const J = this.jobs; this.jobs = []; const keep = []; for (const j of J) { j.t += dt; j.fn?.(Math.min(1, j.t / j.d)); j.t >= j.d ? j.ok() : keep.push(j); } this.jobs = keep.concat(this.jobs); return dt;
  }
}

const g = window.game = { clock: new Clock(), sfx: new Sfx(), actors: new Map(), extra: new Set(), tray: [], mode: 'title', busy: 0 };
const cfg = { f: ['knights', 'clockwork'], opp: 'Captain', side: 'White', fights: calm ? 'Swift' : 'Mixed', engine: 'builtin' };
try { Object.assign(cfg, JSON.parse(localStorage.fc_cfg || '{}')); } catch { } if (!cfg.f.every(id => FACTIONS.some(f => f.id === id))) cfg.f = ['knights', 'clockwork'];
const store = (k, v) => { try { localStorage[k] = JSON.stringify(v); } catch { } };
const fac = id => FACTIONS.find(f => f.id === id);
const toast = (t, ms = 4000) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('on'), ms); };

/* ---------- actors ---------- */
const geos = new Map();
const geo = (f, k, pal) => { const id = f.id + k + pal; if (!geos.has(id)) geos.set(id, f.pieces[k].build(pal)); return geos.get(id); };
function spawn(f, k, side, x, z, yaw = side > 0 ? Math.PI : 0) {
  const pal = side > 0 ? 'light' : 'dark', a = new Actor(f.pieces[k], geo(f, k, pal), g.st.scene); a.faction = f; a.side = side; a.k = k; a.home = yaw; if (f.pieces[k].spin) a.spin = f.pieces[k].spin;
  a.u.uEmber.value.set(f.fx.spark).multiplyScalar(5); a.place(x, z, yaw); a.toIdle(.01); a.stepCb = b => { if (b.vel.length() > .8) g.sfx.step(b.spec.size > 1.2 ? 1 : .5); }; a.landCb = (p, v) => { if (v > 1.6) g.sfx.step(.7); }; g.extra.add(a); return a;
}
const drop = a => { a.dispose(); g.extra.delete(a); };
function trayPut(f, k, side) { // the fallen stand beside the board
  const n = g.tray.filter(t => t.side === side).length, s = side > 0 ? 1 : -1, a = spawn(f, k, side, ...(portrait() ? [s * (-2.6 + (n & 7) * .72), -s * (5.75 + (n >> 3) * .72), s > 0 ? 0 : Math.PI] : [s * (5.75 + (n >> 3) * .72), s * (-2.6 + (n & 7) * .72), s > 0 ? -Math.PI / 2 : Math.PI / 2]));
  a.pos.y = -.56; a.trayed = 1; a.life = 0; a.s *= .62; a.b = { ...a.b }; a.place(a.pos.x, a.pos.z, a.yaw); a.pos.y = -.56; g.tray.push(a); return a;
}
function setup() {
  for (const a of g.extra) a.dispose(); g.extra.clear(); g.actors.clear(); g.tray = [];
  g.chess.b.forEach((p, s) => { if (p) { const c = Math.sign(p), [x, z] = sqPos(s); g.actors.set(s, spawn(fac(cfg.f[c > 0 ? 0 : 1]), TYPES[p * c], c, x, z)); } });
  const count = { '1': [0, 8, 2, 2, 2, 1, 1], '-1': [0, 8, 2, 2, 2, 1, 1] }; g.chess.hist.forEach(([m], i) => { const c = i % 2 ? -1 : 1; if (m.cap) trayPut(fac(cfg.f[c > 0 ? 1 : 0]), TYPES[m.cap], -c); }); void count;
}

/* ---------- camera ---------- */
const cam = { th: .5, ph: .6, d: 15, tth: .5, tph: .6, zoom: 1, tgt: V(0, .2, 0), pos: V(6, 6, 12), look: V(), cine: null, top: false, idle: 0, fov: 36 };
const portrait = () => innerWidth < innerHeight * .8;
function camUpdate(dt) {
  const asp = innerWidth / innerHeight, c = g.st.cam, want = V(), look = V(); let fov = portrait() ? 50 : 36, k = 5, ap = .11, cut = false;
  if (cam.cine) {
    const s = cam.cine, A = s.A, D = s.D; s.t += dt; k = 3.4; const off = D.pos.clone().sub(A.pos); off.x += D.push.x; off.y = 0; if (off.length() > 1.9) off.setLength(1.9); /* a victim thrown off the board does not drag the camera along */ const mid = A.pos.clone().addScaledVector(off, D.dead ? .45 : .5); mid.x += A.push.x / 2; const size = (A.s + D.s) / 2, kill = g.dir.ctx?.kill;
    s.zoom += ((kill ? .8 : 1) - s.zoom) * Math.min(1, dt * 5); const az = s.az + Math.sin(s.t * .33 + .4) * .5 * s.dirn, el = .24 + .1 * Math.sin(s.t * .21 + 1), gap = Math.min(A.pos.distanceTo(D.pos), 2.4);
    fov = portrait() ? 46 : 34; const dist = (2.05 + gap * .7) * size * s.zoom * Math.max(1, 1.05 / Math.min(asp, 1.05)) ** .8 * (portrait() ? .94 : 1.05);
    look.set(mid.x, .56 * size, mid.z); want.set(mid.x + Math.sin(az) * Math.cos(el) * dist, look.y + Math.sin(el) * dist, mid.z + Math.cos(az) * Math.cos(el) * dist); ap = .6; s.mid = mid;
    if (portrait() && g.mode !== 'play') look.y -= .5 * size; else if (g.mode !== 'play') { const o = -.16 * dist; for (const v of [look, want]) { v.x += Math.cos(az) * o; v.z -= Math.sin(az) * o; } }
  } else {
    if (g.mode === 'title') { cam.tth += dt * .07; cam.tph = .27 + .05 * Math.sin(g.time * .1); }
    cam.th += (cam.tth - cam.th) * Math.min(1, dt * 7); cam.ph += (cam.tph - cam.ph) * Math.min(1, dt * 7);
    const half = Math.tan(fov * Math.PI / 360), fit = g.mode === 'title' ? (portrait() ? 15 : 11.5) : Math.max(14, 4.75 / (half * asp) + (portrait() ? 1.7 : 3)); const d = clamp(fit * cam.zoom, 5, 40);
    look.copy(cam.tgt); if (g.mode === 'title') { if (portrait()) look.y = -2.4; else look.addScaledVector(V(-Math.cos(cam.th), 0, Math.sin(cam.th)), 2.6); } else if (portrait()) look.y = -.2; else look.y = -.1 * (1 - clamp((cam.ph - .5) / .8, 0, 1));
    want.set(Math.sin(cam.th) * Math.cos(cam.ph) * d, .3 + Math.sin(cam.ph) * d, Math.cos(cam.th) * Math.cos(cam.ph) * d); k = cam.snap ? 60 : 9; ap = g.mode === 'title' ? .34 : .1;
  }
  if (cam.ret > 0) { cam.ret -= dt; if (!cam.cine) k = 3.6; }
  const e = 1 - Math.exp(-dt * k); if (cam.jump) { cam.pos.copy(want); cam.look.copy(look); cam.jump = 0; cam.fov = fov; } else { cam.pos.lerp(want, e); cam.look.lerp(look, e); cam.fov += (fov - cam.fov) * e; }
  if (cam.pos.y < .35) cam.pos.y = .35; c.position.copy(cam.pos); c.up.set(0, 1, 0); c.lookAt(cam.look); if (c.fov !== cam.fov) c.fov = cam.fov;
  const F = g.st.focus, fd = cam.cine ? Math.hypot(cam.pos.x - cam.cine.mid.x, cam.pos.y - .6, cam.pos.z - cam.cine.mid.z) : g.mode === 'title' ? cam.pos.length() : cam.pos.length(); F.dist += (fd - F.dist) * Math.min(1, dt * 8); F.aperture += (ap - F.aperture) * Math.min(1, dt * 4);
  // pieces between the lens and the duel fade out
  const a2 = cam.cine; for (const a of g.extra) { let f = 0; if (a2 && a !== a2.A && a !== a2.D) { const px = a.pos.x + a.push.x, pz = a.pos.z + a.push.z, dx = cam.look.x - cam.pos.x, dz = cam.look.z - cam.pos.z, L = dx * dx + dz * dz, t = ((px - cam.pos.x) * dx + (pz - cam.pos.z) * dz) / L; if (t > -.35 && t < .82 && Math.hypot(cam.pos.x + dx * t - px, cam.pos.z + dz * t - pz) < .38 + .75 * Math.max(t, .25)) f = 1; } const u = a.u.uFade; u.value += (f - u.value) * Math.min(1, dt * 9); if (u.value < .01) u.value = 0; }
}

/* ---------- moving and fighting ---------- */
async function walk(a, x, z, { leap, speed = 2.9, final = true } = {}) {
  const from = a.pos.clone(), dx = x - from.x, dz = z - from.z, d = Math.hypot(dx, dz); if (d < .02) return; a.baseT = 0; a.yawT = Math.atan2(dx, dz); a.toGuard(.22); await g.clock.wait(.16);
  if (leap) {
    const G = a.poseGuard; a.play([[.14, pose({ h: [0, -.17, 0], c: [.35, 0, 0] }, G), 'out'], [.24, pose({ air: 1, c: [.2, -.2, 0], hr: [.15, 0, 0], fR: [.16, .1, -.7], fL: [-.16, .28, .4] }, G), 'out'], [.3, pose({ air: 1, c: [.05, 0, 0], fR: [.16, .1, .2], fL: [-.16, .06, .35] }, G), 'io'], [.12, pose({ h: [0, -.17, 0], c: [.4, 0, 0] }, G), 'out'], [.25, G, 'io']]);
    await g.clock.wait(.14); g.sfx.swish(.8, 1); await g.clock.run(.54, k => { a.pos.x = from.x + dx * k; a.pos.z = from.z + dz * k; a.pos.y = Math.sin(Math.PI * k) * 1.35; }); a.pos.y = 0; g.sfx.thud(.8); g.st.trauma += calm ? 0 : .2; g.fx.smoke(V(x, .05, z), 6, '#c4b69c', .3, 1.2, .2); await g.clock.wait(.12);
  } else { const T_ = Math.max(.35, d / speed); await g.clock.run(T_, k => { const e = k * k * (3 - 2 * k) * .6 + k * .4; a.pos.x = from.x + dx * e; a.pos.z = from.z + dz * e; }); }
  if (final) settle(a);
}
function settle(a) { a.baseT = 1; a.basePos.set(a.pos.x, 0, a.pos.z); a.yawT = a.home; a.toIdle(.45); g.sfx.place(); }
function crowd(c) {
  for (const a of g.extra) { if (a.trayed || a === c?.A || a === c?.D) { a.pushT.set(0, 0, 0); continue; } if (!c) { a.pushT.set(0, 0, 0); a.yawT = a.home; continue; }
    const x = a.pos.x - c.at.x, z = a.pos.z - c.at.z, d = Math.hypot(x, z) || .01, R = 3.6; if (d < R) { const nd = 1.95 + d / R * (R - 1.95); a.pushT.set(x / d * (nd - d), 0, z / d * (nd - d)); } else a.pushT.set(0, 0, 0); if (d < 5) a.yawT = Math.atan2(-x, -z); }
}
async function duel(A, D, str, { gallery } = {}) {
  const at = D.pos.clone(), dir = V().subVectors(D.pos, A.pos).setY(0), len = dir.length(); dir.normalize();
  const axis = Math.atan2(dir.x, dir.z), here = Math.atan2(cam.pos.x - at.x, cam.pos.z - at.z), dl = a => Math.abs(Math.atan2(Math.sin(a - here), Math.cos(a - here))), az = dl(axis + Math.PI / 2) < dl(axis - Math.PI / 2) ? axis + Math.PI / 2 : axis - Math.PI / 2;
  crowd({ A, D, at }); cam.cine = { A, D, az, t: 0, zoom: 1, dirn: Math.random() < .5 ? 1 : -1 }; g.dir.ctx = null; document.body.classList.add('cine'); $('skip').hidden = false; g.fighting = 1;
  A.baseT = D.baseT = 0; g.dir.face(A, D); g.dir.face(D, A); A.toGuard(.35); D.toGuard(.45); g.sfx.clash(.35); await g.clock.wait(.35);
  const near = 1.35 * (A.s + D.s) / 2, stop = at.clone().addScaledVector(dir, -near); if (Math.abs(len - near) > .05) await g.dir.glide(A, stop, Math.max(.4, Math.abs(len - near) / 3)); await g.clock.wait(gallery ? .15 : .1);
  await g.dir.fight(A, D, parse(str, A.faction.moves), 1); g.fighting = 0; $('skip').hidden = true; g.clock.fast = 1; g.sfx.quiet = false;
}
function endCine() { cam.cine = null; cam.ret = 1.4; crowd(null); document.body.classList.remove('cine'); }
function pickFight(A, D, vk = D.k) { const v = A.faction.fights[A.k][vk], big = 'NBRQK'.includes(vk); return v[cfg.fights === 'Swift' ? 0 : cfg.fights === 'Duels' ? 1 : Math.random() < (big ? .65 : .4) ? 1 : 0]; }

/* ---------- playing chess ---------- */
const uci = m => sqName(m.from) + sqName(m.to) + (m.promo ? TYPES[m.promo].toLowerCase() : '');
const human = c => cfg.opp === 'Friend' || c === g.me;
const names = c => fac(cfg.f[c > 0 ? 0 : 1]).name;
function status(t) { $('status').textContent = t; }
function refresh() {
  const c = g.chess, s = c.status(), L = []; g.sans.forEach((m, i) => { if (i % 2) L[L.length - 1].push(m); else L.push([m]); });
  $('moves').innerHTML = L.map((r, i) => `<li><b>${i + 1}</b><span>${r[0]}</span><span>${r[1] || ''}</span></li>`).join(''); $('moves').scrollTop = 1e6; $('moves').scrollLeft = 1e6;
  g.over = s && s !== 'check' ? s : ''; $('undo').disabled = !g.sans.length || (g.sans.length < 2 && g.me < 0 && cfg.opp !== 'Friend');
  const who = names(c.turn), same = cfg.f[0] === cfg.f[1] ? (c.turn > 0 ? 'White' : 'Black') : who;
  status(g.over ? (s === 'checkmate' ? 'Checkmate' : s[0].toUpperCase() + s.slice(1)) : (s ? 'Check. ' : '') + (cfg.opp === 'Friend' ? same + ' to move' : human(c.turn) ? 'Your move' : same + ' considering'));
  store('fc_game', { moves: c.hist.map(h => uci(h[0])), cfg, me: g.me, over: g.over });
}
function marks() {
  const L = [], h = g.chess.hist, last = h.length && h[h.length - 1][0], add = (s, kind, color) => { const [x, z] = sqPos(s); L.push({ x, z, kind, color }); };
  if (last) { add(last.from, 'last', '#d8a24a'); add(last.to, 'last', '#d8a24a'); }
  if (g.mode === 'play' && !g.busy) { if (g.cur !== undefined) add(g.cur, 'sel', '#5f86b8'); if (g.sel !== undefined) { add(g.sel, 'sel', '#e8b45a'); for (const m of g.legal.filter(m => m.from === g.sel)) add(m.to, m.cap ? 'take' : 'dot', m.cap ? '#e0301a' : '#d8542a'); } if (!g.over && g.chess.inCheck()) add(g.chess.king(g.chess.turn), 'take', '#ff2a1a'); }
  g.st.mark(L);
  for (const [s, a] of g.actors) a.glow = g.sel === s && !g.busy ? 1 : 0;
}
async function perform(m) {
  const tok = g.token, dead = () => tok !== g.token, c = g.chess, mover = g.actors.get(m.from), [x, z] = sqPos(m.to), vs = m.ep ? m.to - 8 * c.turn : m.to, side = c.turn;
  g.busy = 1; g.sel = undefined; g.sans.push(c.san(m)); const mate = g.sans[g.sans.length - 1].endsWith('#'); c.play(m); refresh(); marks();
  if (m.cap) {
    const vic = g.actors.get(vs), key = vic.k; g.actors.delete(vs);
    if (cfg.fights === 'Off') { vic.baseT = 0; g.clock.run(.6, k => { vic.u.uDis.value = k; }); await walk(mover, x, z, { leap: m.p === 2, final: false }); }
    else { await duel(mover, vic, pickFight(mover, vic)); if (dead()) return; }
    drop(vic); trayPut(vic.faction, key, vic.side); mover.pos.y = 0; await walk(mover, x, z, { final: false, speed: 2.4 }); if (dead()) return; settle(mover); if (cam.cine && !mate) endCine();
  } else { const j = [walk(mover, x, z, { leap: m.p === 2 })]; if (m.castle) { const r = g.actors.get(m.castle[0]), [rx, rz] = sqPos(m.castle[1]); g.actors.delete(m.castle[0]); g.actors.set(m.castle[1], r); j.push(g.clock.wait(.5).then(() => walk(r, rx, rz, { leap: true }))); } await Promise.all(j); }
  if (dead()) return; g.actors.delete(m.from); g.actors.set(m.to, mover);
  if (m.promo) { g.sfx.holy(1); g.fx.ring(mover.pos, mover.faction.fx.spark, 1.3); g.fx.light(V(x, 1, z), mover.faction.fx.spark, 20); g.fx.sparks(V(x, .7, z), 50, mover.faction.fx.spark, 1); const n = spawn(mover.faction, TYPES[m.promo], side, x, z); n.u.uDis.value = 1; g.actors.set(m.to, n); await g.clock.run(.8, k => { mover.u.uDis.value = k; n.u.uDis.value = 1 - k; }); drop(mover); if (dead()) return; }
  if (mate) { await finale(side); if (dead()) return; }
  g.busy = 0; refresh(); marks();
  if (g.over) { await g.clock.wait(mate ? .4 : .8); if (dead()) return; g.sfx.bell(); $('overh').textContent = g.over === 'checkmate' ? 'Checkmate' : 'Drawn'; const w = side > 0 ? 'White' : 'Black'; $('overp').textContent = g.over === 'checkmate' ? `${cfg.opp === 'Friend' ? `${names(side)} (${w}) win` : side === g.me ? 'You win' : `${names(side)} win`} in ${Math.ceil(g.sans.length / 2)} moves.` : `The game ends as a ${g.over.includes('draw') ? g.over : g.over + ', a draw'}.`; $('over').showModal(); }
  else turn();
}
async function finale(side) { // the piece giving mate cuts the king down
  const c = g.chess, ks = c.king(-side), K = g.actors.get(ks); let by = null; for (const [s, a] of g.actors) if (a.side === side) { const sv = c.b[s]; c.b[s] = 0; const still = c.attacked(ks, side); c.b[s] = sv; if (!still) by = a; } if (!by) { let bd = 1e9; for (const a of g.actors.values()) if (a.side === side) { const d = a.pos.distanceTo(K.pos); if (d < bd) { bd = d; by = a; } } }
  g.sfx.bell(); await g.clock.wait(.6); if (cfg.fights === 'Off') { K.baseT = 0; K.play([[.6, pose({ h: [0, -.24, 0], fR: [.16, 0, -.5], c: [.4, 0, 0], hd: [.5, 0, 0] }, K.poseGuard), 'io']]); return; }
  const back = by.pos.clone(); await duel(by, K, pickFight(by, K, 'K')); drop(K); g.actors.delete(ks); by.pos.y = 0; const G = by.poseGuard; by.play([[.5, pose({ R: [.35, .9, .2], rd: [.1, 1, .1], g2: 0, c: [-.15, 0, 0], hd: [-.2, 0, 0] }, G), 'io'], [1.2, pose({ R: [.35, .95, .2], rd: [.1, 1, .1], g2: 0, c: [-.18, 0, 0], hd: [-.25, 0, 0] }, G), 'lin']]); await g.clock.wait(1.5); endCine(); await walk(by, back.x, back.z);
}
async function turn() {
  const tok = g.token; if (g.over || g.mode !== 'play') return; g.legal = g.chess.moves(); marks(); if (human(g.chess.turn)) return;
  g.busy = 1; const moves = g.chess.hist.map(h => uci(h[0])), t0 = performance.now(); let u;
  try { u = await g.engine.best(moves, LEVELS[cfg.opp]); } catch (e) { if (tok !== g.token) return; toast(`${e.message}. Using the built-in engine.`); await useEngine('builtin'); u = await g.engine.best(moves, LEVELS[cfg.opp]); }
  await sleep(Math.max(0, 450 - (performance.now() - t0))); if (tok !== g.token) return; const m = g.legal.find(m => uci(m) === u) || g.legal[0]; perform(m);
}
async function useEngine(id) { g.engine?.quit(); const d = g.engines.find(e => e.id === id) || g.engines[0]; g.engine = new UciEngine(d); g.engine.ready.catch(() => { }); g.engineId = d.id; }
function start(moves = []) {
  g.token = (g.token || 0) + 1; g.clock.jobs = []; g.clock.fast = 1; g.sfx.quiet = false; endCine(); g.fighting = 0; $('skip').hidden = true; for (const t of [...g.fx.trails]) g.fx.dropTrail(t); g.mode = 'play'; g.busy = 0; g.sel = g.cur = undefined; g.sans = []; g.chess = new Chess();
  for (const u of moves) { const m = g.chess.moves().find(x => uci(x) === u); if (!m) break; g.sans.push(g.chess.san(m)); g.chess.play(m); }
  g.me = cfg.opp === 'Friend' ? 1 : g.meSaved || (cfg.side === 'White' ? 1 : cfg.side === 'Black' ? -1 : Math.random() < .5 ? 1 : -1); setup(); cam.top = false; view(); cam.th = cam.tth - 1.1; cam.ph = .3; cam.zoom = 1; cam.ret = 1.6;
  $('title').hidden = $('gallery').hidden = true; $('hud').hidden = false; g.over = ''; refresh(); if (cfg.opp !== 'Friend') { if (!g.engine || g.engineId !== cfg.engine) useEngine(cfg.engine); g.engine.newGame().catch(() => { }); } turn();
}
function view() { cam.tth = g.me > 0 ? .0 : Math.PI; if (!cam.top) cam.tth += portrait() ? 0 : .22; cam.tph = cam.top ? 1.45 : portrait() ? .92 : .56; $('cam').textContent = cam.top ? 'Room view' : 'Top view'; }
function undo() { if (!g.sans.length) return; const h = g.chess.hist.map(x => uci(x[0])); let n = 1; if (cfg.opp !== 'Friend') n = g.chess.turn === g.me ? 2 : 1; if (h.length < n) return; g.engine?.stop(); if (g.engine && g.busy) { g.engine.quit(); g.engine = null; } const th = [cam.tth, cam.tph, cam.th, cam.ph, cam.zoom, cam.top]; g.meSaved = g.me; start(h.slice(0, -n)); g.meSaved = 0;[cam.tth, cam.tph, cam.th, cam.ph, cam.zoom, cam.top] = th; $('cam').textContent = cam.top ? 'Room view' : 'Top view'; }

/* ---------- title and gallery ---------- */
async function title() {
  const tok = g.token = (g.token || 0) + 1; g.mode = 'title'; g.clock.jobs = []; g.clock.fast = 1; g.fighting = 0; endCine(); for (const t of [...g.fx.trails]) g.fx.dropTrail(t); $('hud').hidden = $('gallery').hidden = true; $('title').hidden = false; document.body.classList.remove('gal'); $('skip').hidden = true; g.chess = new Chess(); g.sans = []; setup(); g.st.mark([]); cam.zoom = 1; resumable(); g.sfx.quiet = true;
  while (tok === g.token) { // a duel in the middle of the board every so often
    await g.clock.wait(7); if (tok !== g.token || g.mode !== 'title' || calm) return;
    const ks = 'PNBRQK', s = Math.random() < .5 ? 1 : -1, fa = fac(cfg.f[s > 0 ? 0 : 1]), fd = fac(cfg.f[s > 0 ? 1 : 0]), a = ks[Math.random() * 6 | 0], d = ks[Math.random() * 6 | 0]; await stageFight(fa, a, fd, d, 1, s, tok);
  }
}
async function stageFight(fa, a, fd, d, ver, s, tok) {
  const A = spawn(fa, a, s, -.95, 0, Math.PI / 2), D = spawn(fd, d, -s, .75, 0, -Math.PI / 2); A.u.uDis.value = D.u.uDis.value = 1; A.baseK = A.baseT = D.baseK = D.baseT = 0; g.clock.run(.5, k => { A.u.uDis.value = D.u.uDis.value = 1 - k; });
  A.home = Math.PI / 2; await g.clock.wait(.1); if (tok !== g.token) return; const q = g.sfx.quiet; await duel(A, D, fa.fights[a][d][ver], { gallery: 1 }); if (tok !== g.token) return; g.sfx.quiet = q && g.mode === 'title'; $('skip').hidden = true;
  drop(D); await g.clock.wait(.5); if (tok !== g.token) return; if (g.mode === 'title') endCine(); await g.clock.run(.6, k => { A.u.uDis.value = k; }); if (tok === g.token) drop(A);
}
const gx = { ver: 1 };
async function gallery() { g.token++; g.mode = 'gallery'; g.clock.jobs = []; endCine(); $('title').hidden = true; $('gallery').hidden = false; document.body.classList.add('gal'); g.sfx.quiet = false; for (const t of [...g.fx.trails]) g.fx.dropTrail(t); g.chess = new Chess(); g.sans = []; setup(); cam.tth = .35; cam.tph = .42; gnum(); galPlay(); }
function gnum() { const i = 'PNBRQK'.indexOf($('gap').value) * 12 + 'PNBRQK'.indexOf($('gdp').value) * 2 + gx.ver; $('gnum').textContent = `${fac($('gaf').value).name}, fight ${i + 1} of 72`; return i; }
async function galPlay() { const tok = ++g.token; g.clock.jobs = []; g.clock.fast = 1; for (const t of [...g.fx.trails]) g.fx.dropTrail(t); for (const a of [...g.extra]) if (![...g.actors.values()].includes(a) && !a.trayed) drop(a); gnum(); g.sfx.quiet = false; cam.cine = null; await stageFight(fac($('gaf').value), $('gap').value, fac($('gdf').value), $('gdp').value, gx.ver, 1, tok); if (tok === g.token) endCine(); }

/* ---------- controls ---------- */
const radios = (id, list, get, set) => { const f = $(id); f.querySelectorAll('label').forEach(l => l.remove()); f.insertAdjacentHTML('beforeend', list.map((n, i) => `<label><input type="radio" name="${id}" id="${id}${i}" value="${n}" ${get() === n ? 'checked' : ''}><span>${n}</span></label>`).join('')); f.onchange = e => { set(e.target.value); store('fc_cfg', cfg); }; };
const resumable = () => { try { const s = JSON.parse(localStorage.fc_game || 'null'); $('resume').hidden = !(s && s.moves.length && !s.over); } catch { $('resume').hidden = true; } };
function ui() {
  const opts = FACTIONS.map(f => `<option value="${f.id}">${f.name}</option>`).join(''), P = Object.entries({ P: 'Pawn', N: 'Knight', B: 'Bishop', R: 'Rook', Q: 'Queen', K: 'King' }).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  [0, 1].forEach(i => { $('side' + i).innerHTML = `<label><span>${i ? 'Black' : 'White'}</span><select id="fac${i}">${opts}</select></label>`; $('fac' + i).value = cfg.f[i]; $('fac' + i).onchange = e => { cfg.f[i] = e.target.value; store('fc_cfg', cfg); if (g.mode === 'title') title(); }; });
  $('swap').onclick = () => { cfg.f.reverse();[0, 1].forEach(i => $('fac' + i).value = cfg.f[i]); store('fc_cfg', cfg); title(); };
  radios('opp', [...Object.keys(LEVELS), 'Friend'], () => cfg.opp, v => { cfg.opp = v; $('col').hidden = v === 'Friend'; }); $('col').hidden = cfg.opp === 'Friend'; radios('col', ['White', 'Black', 'Random'], () => cfg.side, v => cfg.side = v); radios('fig', ['Mixed', 'Swift', 'Duels', 'Off'], () => cfg.fights, v => cfg.fights = v); radios('gver', ['Swift', 'Duel'], () => gx.ver ? 'Duel' : 'Swift', v => { gx.ver = v === 'Duel' ? 1 : 0; gnum(); });
  $('engine').innerHTML = g.engines.map(e => `<option value="${e.id}"></option>`).join(''); [...$('engine').options].forEach((o, i) => o.textContent = g.engines[i].name); if (!g.engines.some(e => e.id === cfg.engine)) cfg.engine = g.engines[0].id; $('engine').value = cfg.engine; $('engine').onchange = e => { cfg.engine = e.target.value; store('fc_cfg', cfg); }; $('engrow').hidden = g.engines.length < 2;
  for (const [id, v] of [['gaf', cfg.f[0]], ['gdf', cfg.f[1]]]) { $(id).innerHTML = opts; $(id).value = v; $(id).onchange = gnum; } for (const [id, v] of [['gap', 'K'], ['gdp', 'N']]) { $(id).innerHTML = P; $(id).value = v; $(id).onchange = gnum; }
  const on = (id, f) => $(id).onclick = () => { g.sfx.start(); g.sfx.tick(); f(); };
  on('start', () => { g.meSaved = 0; start(); }); on('gal', gallery); on('resume', () => { try { const s = JSON.parse(localStorage.fc_game); Object.assign(cfg, s.cfg); g.meSaved = s.me || (s.cfg.side === 'Black' ? -1 : 1); start(s.moves); g.meSaved = 0; } catch { start(); } });
  on('undo', undo); on('menu', title); on('cam', () => { cam.top = !cam.top; view(); }); on('gplay', galPlay); on('gback', title); on('gnext', () => { const i = (gnum() + 1) % 72; gx.ver = i % 2; $('gver' + gx.ver).checked = true; $('gap').value = 'PNBRQK'[i / 12 | 0]; $('gdp').value = 'PNBRQK'[(i % 12) >> 1]; galPlay(); });
  $('snd').onclick = () => { g.sfx.start(); g.sfx.toggle(!g.sfx.on); $('snd').textContent = 'Sound ' + (g.sfx.on ? 'on' : 'off'); }; $('skip').onclick = () => { g.clock.fast = 9; g.sfx.quiet = true; };
  on('again', () => { $('over').close(); start(); }); on('look', () => $('over').close()); on('tomenu', () => { $('over').close(); title(); });
}
const ray = new T.Raycaster(), plane = new T.Plane(V(0, 1, 0), 0);
function pick(x, y) {
  ray.setFromCamera(new T.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), g.st.cam); const o = ray.ray.origin, d = ray.ray.direction; let best = 1e9, sq; const p = V();
  const ground = ray.ray.intersectPlane(plane, p) ? Math.floor(p.x + 4) + (7 - Math.floor(p.z + 4)) * 8 : -1, on = Math.abs(p.x) < 4 && Math.abs(p.z) < 4;
  if (on && g.sel !== undefined && g.legal.some(m => m.from === g.sel && m.to === ground)) return ground; // a marked square wins over a tall piece in front of it
  for (const [s, a] of g.actors) { const ox = o.x - a.pos.x, oz = o.z - a.pos.z, A = d.x * d.x + d.z * d.z, b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - .075, q = b * b - A * c; if (q < 0) continue; const t = (-b - Math.sqrt(q)) / A, h = o.y + d.y * t; if (h > 0 && h < a.height && t < best) { best = t; sq = s; } }
  return sq ?? (on ? ground : undefined);
}
async function click(sq) {
  if (g.mode !== 'play' || g.busy || g.over || sq === undefined || !human(g.chess.turn)) { if (sq === undefined) { g.sel = undefined; marks(); } return; }
  const ms = g.legal.filter(m => m.from === g.sel && m.to === sq);
  if (ms.length) { let m = ms[0]; if (m.promo) { const p = await promote(); if (!p) return; m = ms.find(x => x.promo === p); } return perform(m); }
  const own = g.chess.b[sq] * g.chess.turn > 0; g.sel = own && sq !== g.sel ? sq : undefined; if (own) g.sfx.tick(); marks();
}
function promote() { const f = fac(cfg.f[g.chess.turn > 0 ? 0 : 1]), D = $('promo'); return new Promise(ok => { D.querySelector('div').innerHTML = [5, 4, 3, 2].map(p => `<button value="${p}">${{ 5: 'Queen', 4: 'Rook', 3: 'Bishop', 2: 'Knight' }[p]}</button>`).join(''); let v; D.querySelectorAll('button').forEach(b => b.onclick = () => { v = +b.value; D.close(); }); D.onclose = () => ok(v); D.showModal(); void f; }); }
function input() {
  const c = $('view'), P = new Map(); let moved = 0, pinch = 0;
  c.onpointerdown = e => { g.sfx.c && g.sfx.start(); try { c.setPointerCapture(e.pointerId); } catch { } P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) moved = 0; else { moved = 99; pinch = 0; } };
  c.onpointermove = e => { const o = P.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; P.set(e.pointerId, [e.clientX, e.clientY]);
    if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) cam.zoom = clamp(cam.zoom * pinch / d, .42, 1.5); pinch = d; return; }
    moved += Math.abs(dx) + Math.abs(dy); if (moved > 9) { cam.tth -= dx * .0055; cam.tph = clamp(cam.tph + dy * .0045, .1, 1.5); } };
  c.onpointerup = c.onpointercancel = e => { if (P.delete(e.pointerId) && moved <= 9 && e.type === 'pointerup') { g.cur = undefined; click(pick(e.clientX, e.clientY)); } pinch = 0; };
  c.addEventListener('wheel', e => { e.preventDefault(); cam.zoom = clamp(cam.zoom * Math.exp(e.deltaY * .0009), .42, 1.5); }, { passive: false });
  addEventListener('keydown', e => { if (e.target.matches('input,select,dialog *') || g.mode !== 'play') return; const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 8, ArrowDown: -8 }[e.key]; if (k) { const f = g.me < 0 ? -1 : 1; let s = g.cur ?? (g.me > 0 ? 12 : 52); const n = s + k * f; if (n >= 0 && n < 64 && (Math.abs(k) === 8 || n >> 3 === s >> 3)) s = n; g.cur = s; marks(); e.preventDefault(); } else if (e.key === 'Enter' && g.cur !== undefined && !e.target.matches('button')) click(g.cur); else if (e.key === 'Escape') { if (g.fighting) $('skip').click(); else { g.sel = undefined; marks(); } } });
}

/* ---------- loop ---------- */
let last = 0, acc = 0, frames = 0; g.time = 0;
function step(rdt) { const dt = g.clock.tick(rdt); g.time += rdt; for (const a of g.extra) { const gl = a.u.uGlow.value, t = a.glow ? 1 : 0; gl.r += (t * 1.1 - gl.r) * .15; gl.g += (t * .7 - gl.g) * .15; gl.b += (t * .25 - gl.b) * .15; a.u.uPulse.value = .85 + .15 * Math.sin(g.time * 2.3 + a.home * 3); a.update(dt); } g.fx.update(dt); if (calm) g.st.trauma = 0; camUpdate(rdt); g.st.render(rdt); }
g.step = step;
function loop(t) { requestAnimationFrame(loop); if (g.manual) return; const raw = (t - last) / 1000; last = t; const rdt = clamp(raw, .001, .05); step(rdt);
  if (raw < .25) { acc += raw; if (++frames === 50) { const f = acc / 50; acc = frames = 0; if (f > .026 && g.st.scale > .5) { g.st.scale = Math.max(.5, g.st.scale * (f > .045 ? .72 : .86)); g.st.resize(); } } } }
async function boot() {
  const coarse = matchMedia('(pointer: coarse)').matches, tier = qs.get('q') || (coarse ? ((navigator.deviceMemory || 4) <= 4 || Math.min(screen.width, screen.height) < 500 ? 'low' : 'medium') : 'auto');
  const prog = (k, m) => { $('loadbar').style.width = k * 100 + '%'; if (m) $('loadmsg').textContent = m; };
  try { g.st = new Stage($('view'), tier); } catch { $('loadmsg').textContent = 'This game needs WebGL 2, which this browser has turned off or does not support.'; return; }
  $('view').addEventListener('webglcontextlost', e => { e.preventDefault(); $('load').classList.remove('off'); $('loadmsg').textContent = 'The graphics driver stopped. Reload the page to carry on; your game is saved.'; });
  await g.st.build(prog); setDetail({ high: .85, medium: .62, low: .45 }[g.st.tier]); g.engines = [{ id: 'builtin', name: 'Built-in', url: 'js/engine.js', module: true }]; try { const e = await (await fetch('engines.json')).json(); if (e.length) g.engines = e; } catch { }
  g.fx = new FX(g.st); g.dir = new Director(g); let i = 0; for (const id of cfg.f) for (const k of 'PNBRQK') { geo(fac(id), k, i < 6 ? 'light' : 'dark'); prog(.6 + ++i / 12 * .38, 'Waking the ' + (i <= 6 ? fac(cfg.f[0]) : fac(cfg.f[1])).name); await sleep(0); }
  ui(); input(); addEventListener('resize', () => { g.st.resize(); if (g.mode === 'play') view(); }); title(); cam.jump = 1; step(.016); prog(1); requestAnimationFrame(t => { last = t; loop(t); }); await sleep(120); $('load').classList.add('off'); g.booted = 1;
}
Object.assign(g, { cam, start, title, gallery, stageFight, perform, click, cfg, fac, setup, UciEngine, Chess, FACTIONS, spawn });
boot().catch(e => { console.error(e); $('loadmsg').textContent = 'Something went wrong while loading: ' + e.message; });

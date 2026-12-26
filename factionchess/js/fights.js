// Plays a fight written in the choreography notation:
//   slash>parry   the attacker acts, the defender reacts
//   thrust<duck   the defender strikes back, the attacker reacts
//   over!shatter  the killing blow and how the defender falls
// A trailing *1.3 speeds a beat up.
import * as T from 'three';
import { pose } from './rig.js';
import { ATTACKS, REACTS } from './moves.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), UP = V(0, 1, 0);
export const DEATHS = ['back', 'front', 'twirl', 'launch', 'shatter', 'behead', 'impale', 'crush', 'kneel', 'delay', 'sink', 'burst', 'blast'];
export function parse(str, extra = {}) {
  return str.trim().split(/\s+/).map(t => {
    const m = /^(\w+)([<>!])(\w+)(?:\*([\d.]+))?$/.exec(t); if (!m) throw new Error('bad beat: ' + t);
    const atk = extra[m[1]] || ATTACKS[m[1]]; if (!atk) throw new Error('unknown move: ' + t);
    if (m[2] === '!' ? !DEATHS.includes(m[3]) : !REACTS[m[3]]) throw new Error('unknown reaction: ' + t);
    return { move: m[1], atk, by: m[2] === '<' ? 1 : 0, kill: m[2] === '!', to: m[3], tempo: +m[4] || 1 };
  });
}
export class Director {
  constructor(game) { this.g = game; }
  wait(s) { return this.g.clock.wait(s); }
  face(a, b) { a.yawT = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z); }
  glide(a, to, d, ease = k => k * k * (3 - 2 * k)) { const f = a.pos.clone(), id = a.gl = (a.gl || 0) + 1; return this.g.clock.run(d, k => { if (a.gl !== id) return; const e = ease(k); a.pos.x = f.x + (to.x - f.x) * e; a.pos.z = f.z + (to.z - f.z) * e; }); }
  keysFor(actor, list) { return list.map(([d, o, e]) => [d, pose(o, actor.poseGuard), e]); }
  // Aim the strike at the target's chest and measure how far away the striker should stand.
  aim(a, b, atk) {
    const at = atk.at ?? (atk.multi ? 1 : 1), hand = atk.hand || 'R', k = atk.k ?? .9, contact = pose(atk.keys[at][1], a.poseGuard); contact[37] = 0;
    let r = a.reachOf(contact, hand, k); const want = b.height * (atk.aim ?? .62); let dy = 0;
    if (hand !== 'F' && hand !== 'H') { dy = Math.max(-.55, Math.min(.5, (want - r.y) / (a.b.arm * a.s))); const o = hand === 'L' ? 7 : 1; contact[o] += dy; if (dy < -.2) contact[21] += .25; r = a.reachOf(contact, hand, k); }
    return { dy, gap: Math.max(.42 * (a.s + b.s) * .5, atk.range || (r.z + .1 * b.s)) };
  }
  async beat(A, D, bt, tempo, ctx) {
    const g = this.g, atk = bt.atk, at = atk.at ?? 1, sp = tempo * bt.tempo, kill = bt.kill, rx = kill ? null : REACTS[bt.to], fxA = A.faction.fx, fxD = D.faction.fx, { dy, gap } = this.aim(A, D, atk);
    const hand = atk.hand || 'R', keys = atk.keys.map(([d, o, e], i) => { const p = pose(o, A.poseGuard); if (i >= at && i <= at + (atk.multi ? 5 : 0)) { p[hand === 'L' ? 7 : 1] += dy; if (dy < -.2) p[21] += .25; } return [d / sp, p, e]; });
    const tc = keys.slice(0, at + 1).reduce((s, k) => s + k[0], 0); let dir = V().subVectors(D.pos, A.pos).setY(0).normalize(), side = V().crossVectors(UP, dir);
    const puff = n => g.fx.smoke(A.chestPos().setY(.45), n, fxA.puff || '#5b5f70', .5, 1.2, .5);
    if (bt.kill && bt.to === 'impale') keys.length = at + 1; else keys.push([.3 / sp, A.poseGuard, 'io']);
    if (atk.vanish) { // gone, then back on the other side
      this.face(A, D); this.face(D, A); A.play([[.16 / sp, pose({ c: [.5, 0, 0], h: [0, -.16, 0] }, A.poseGuard), 'out']]); await this.wait(.14 / sp); puff(14); g.sfx[fxA.cast === 'holy' ? 'chime' : 'wind'](.9); g.fx.light(A.chestPos(), fxA.spark, 6); A.hidden = 1; if (A.trail) A.trail.on = 0;
      await this.wait(.3 / sp); A.gl = (A.gl || 0) + 1; A.pos.copy(D.pos).addScaledVector(dir, gap * 1.15); A.last.copy(A.pos); A.feet.forEach(f => { f.t = 1; f.p.x = NaN; }); A.cp = null; dir = dir.clone().negate(); side.negate(); A.yaw = A.yawT = Math.atan2(dir.x, dir.z); A.hidden = 0; puff(9);
    }
    A.play(keys); this.face(A, D); this.face(D, A);
    const goal = D.pos.clone().addScaledVector(dir, -gap); this.glide(A, goal, tc * .96, atk.run ? undefined : k => k * k * (3 - 2 * k));
    const tr = hand === 'L' ? null : A.trail; if (tr && atk.hit !== 'cast' && !atk.proj) this.wait(Math.max(tc - .16 / sp, 0)).then(() => { tr.on = 1; g.sfx.swish(1, atk.heavy); });
    const shot = (i = 0) => { const from = atk.gun ? A.point(hand, 1) : A.point(hand, .2), miss = rx && rx.fx === 'miss', to = D.chestPos(); if (miss) to.addScaledVector(dir, 1.6).setY(to.y + .15); to.y += (i % 3 - 1) * .07; if (atk.gun) { g.sfx.bang(atk.heavy ? 1.2 : .8); g.fx.light(from, '#ffc070', 26); g.fx.sparks(from, atk.heavy ? 40 : 18, '#ffb050', 1, dir); g.fx.smoke(from, atk.heavy ? 14 : 7, '#cfc8bc', .34, 1.3, .5); g.st.trauma = Math.min(1, g.st.trauma + (atk.heavy ? .6 : .3)); } else g.sfx.swish(.6); g.fx.shoot(atk.proj, from, to, miss ? .2 : .11, (d, f) => g.clock.run(d, f), fxA.spark); };
    if (atk.proj) this.wait(Math.max(tc - .11, 0)).then(() => shot());
    if (atk.hit === 'cast') { g.sfx[{ steam: 'steam', holy: 'holy', wind: 'wind', chime: 'chime' }[fxA.cast] || 'holy'](.8); g.fx.light(A.point('R', 1), fxA.spark, 9); }
    if (atk.steam) g.sfx.steam(.7);
    const pre = rx && !rx.after ? Math.min(rx.key[0], tc * .6) : 0;
    if (pre) {
      await this.wait(tc - pre); const o = { ...rx.key[1] };
      if (o.R && !D.spec.shield && bt.to === 'block' && D.spec.guardKind === 'dual') o.L = [-.3, .05, .7];
      D.play([[pre, pose(o, D.poseGuard), 'out'], [rx.hold ? .8 : .1, pose(o, D.poseGuard), 'lin'], [.28, D.poseGuard, 'io']]);
      if (rx.side) this.glide(D, D.pos.clone().addScaledVector(side, rx.side * (Math.random() < .5 ? -1 : 1) * D.s), pre * 1.5);
      if (rx.back && rx.fx === 'miss') this.glide(D, D.pos.clone().addScaledVector(dir, rx.back * D.s), pre * 1.4);
      await this.wait(pre);
    } else await this.wait(tc);
    /* contact */
    const cp = atk.hit === 'cast' || atk.hit === 'none' || atk.proj ? D.chestPos() : A.point(hand, atk.k ?? 1).lerp(D.chestPos(), rx && rx.fx !== 'hit' ? .15 : .5);
    if (atk.hit === 'cast') { const from = A.point('R', 1), to = D.chestPos(); for (let i = 0; i <= 16; i++) { const q = from.clone().lerp(to, i / 16); fxA.castPuff ? i % 2 && (g.fx.smoke(q, 2, fxA.castPuff, .3, 1, .42), g.fx.sparks(q, 1, fxA.spark, .25)) : g.fx.sparks(q, 5, fxA.spark, .28); } g.fx.light(to, fxA.spark, 24); }
    if (atk.steam) g.fx.smoke(A.chestPos(), 12, '#e8e0d4', .45, 1.6, .3);
    if (atk.shock && (!rx || rx.fx === 'miss')) { g.fx.ring(cp, fxA.spark, 1.5); g.st.trauma = Math.min(1, g.st.trauma + .5); g.sfx.thud(1.2); g.fx.smoke(V(cp.x, .05, cp.z), 6, '#b8a890', .35, 1.4, .22); }
    const fx = kill ? 'kill' : rx.fx;
    if (fx === 'clash' || fx === 'block') { g.fx.sparks(cp, atk.heavy ? 46 : 26, fxA.spark, 1, dir); g.fx.light(cp, '#ffd59a', atk.heavy ? 16 : 9); g.sfx.clash(atk.heavy ? 1.2 : .9, fx === 'block'); if (fx === 'block') g.sfx.thud(.5); g.st.trauma = Math.min(1, g.st.trauma + (atk.heavy ? .5 : .26)); this.glide(D, D.pos.clone().addScaledVector(dir, rx.back * D.s * (atk.heavy ? 2 : 1)), .16, k => 1 - (1 - k) ** 3); await g.clock.stop(.055); }
    if (fx === 'hit') { D.play([[rx.key[0], pose(rx.key[1], D.poseGuard), 'out'], [rx.late * .6, pose(rx.key[1], D.poseGuard), 'lin'], ...(rx.hold ? [[.5, pose(rx.key[1], D.poseGuard), 'lin']] : []), [.3, D.poseGuard, 'io']]); this.glide(D, D.pos.clone().addScaledVector(dir, rx.back * D.s * .8), .24, k => 1 - (1 - k) ** 3); g.fx.sparks(cp, 18, fxD.spark, .9, dir); g.fx.debris(cp, 3, fxD.debris, .8); if (fxD.puff) g.fx.smoke(cp, 3, fxD.puff, .25, 1, .3); g.sfx.hit(.8); g.st.trauma = Math.min(1, g.st.trauma + .38); await g.clock.stop(.07); }
    if (atk.multi) for (let i = 1; i < atk.multi; i++) { await this.wait(.17 / sp); if (atk.proj) { shot(i); await this.wait(.11); } const c = atk.proj ? D.chestPos() : A.point('R', .92); g.fx.sparks(c, 12, fxA.spark, .7, dir); fx === 'miss' ? g.sfx.swish(.6) : g.sfx.clash(.55); g.st.trauma += .1; if (kill && i < atk.multi - 1) g.fx.debris(c, 2, fxD.debris, .7); }
    if (atk.pull && !kill && fx !== 'miss') { g.sfx.clash(.5); this.glide(D, A.pos.clone().addScaledVector(dir, .85 * (A.s + D.s) * .5), .3); }
    if (fx === 'bind') {
      A.play([[.06, pose(REACTS.bind.key[1], A.poseGuard), 'out'], [.9, pose({ ...REACTS.bind.key[1], c: [.32, .15, 0], h: [0, -.12, .06] }, A.poseGuard), 'io'], [.2, A.poseGuard, 'io']]);
      const mid = A.pos.clone().lerp(D.pos, .5), need = (A.b.arm * A.s + D.b.arm * D.s) * .5 * .98 + .1; this.glide(A, mid.clone().addScaledVector(dir, -need), .1); this.glide(D, mid.clone().addScaledVector(dir, need), .1); g.sfx.clash(1, 1); if (tr) tr.on = 0;
      await this.wait(.1); A.shake = D.shake = .35; for (let i = 0; i < 7; i++) { const c = A.point('R', .4).lerp(D.point('R', .4), .5); g.fx.sparks(c, 6, fxA.spark, .5); g.fx.light(c, '#ffd59a', 5); g.sfx.noise(.07, 4200, 6, .05); await this.wait(.09); } A.shake = D.shake = 0; g.sfx.clash(.8); this.glide(A, A.pos.clone().addScaledVector(dir, -.16), .15); this.glide(D, D.pos.clone().addScaledVector(dir, .16), .15);
    }
    if (tr) this.wait(.13).then(() => { tr.on = 0; });
    if (kill) return this.death(A, D, bt.to, cp, dir, atk, ctx);
    await this.wait((rx.after ? rx.late * .75 : fx === 'miss' ? .2 : .15) / sp);
  }
  async death(A, D, kind, cp, dir, atk, ctx) {
    const g = this.g, fxD = D.faction.fx, P = o => pose(o, D.poseGuard), hv = atk.heavy ? 1.35 : 1; D.life = 0; D.dead = 1;
    g.fx.sparks(cp, 60, A.faction.fx.spark, 1.35, dir); g.fx.sparks(cp, 24, fxD.spark, 1.2, dir); g.fx.debris(cp, 9, fxD.debris, 1.1); if (fxD.puff) g.fx.smoke(cp, 7, fxD.puff, .35, 1.4, .35); g.fx.light(cp, '#ffcf90', 30); g.sfx.hit(1.25); g.st.trauma = Math.min(1, .55 * hv + .15); g.st.flash = .3;
    ctx.kill = 1; await g.clock.stop(.1); const slow = g.clock.slowmo(.28, .55);
    const thump = async t => { await this.wait(t); g.sfx.thud(1.1); g.sfx.clash(.5, 1); g.st.trauma += .3; g.fx.smoke(V(D.pos.x, .06, D.pos.z), 9, '#b9aa94', .4, 1.4, .22); };
    const limp = { R: [.9, -.1, .1], rd: [.9, .2, .1], g2: 0, L: [-.9, -.1, 0], ld: [-.9, .2, .1], sn: [-.6, .3, .6] }, back = d => this.glide(D, D.pos.clone().addScaledVector(dir, d), .5, k => 1 - (1 - k) ** 2);
    const burst = (pw = 1, up = 1.8) => { D.shatter(dir, pw, up); g.sfx.crumble(1.2); g.fx.debris(D.chestPos(), 16, fxD.debris, 1.3); g.fx.ring(D.pos, fxD.spark, 1.2); g.fx.smoke(D.chestPos(), 8, fxD.puff || '#a9b4c6', .45, 1.5, .25); };
    if (kind === 'back') { back(.35); D.play([[.16, P({ ...limp, c: [-.45, .1, .1], hd: [-.4, 0, 0], h: [0, -.04, -.08] }), 'out'], [.42, P({ ...limp, c: [-.1, .1, 0], hr: [-1.5, .1, 0], h: [0, -.4, -.35], air: 1, fR: [.16, .02, .1], fL: [-.16, .12, .15] }), 'in'], [9, P({ ...limp, c: [-.05, .1, 0], hr: [-1.5, .1, 0], h: [0, -.41, -.35], air: 1, fR: [.16, .02, .05], fL: [-.16, .06, .1] }), 'out']]); await thump(.56); await this.wait(.4); }
    else if (kind === 'front') { D.play([[.3, P({ c: [.3, 0, 0], h: [0, -.23, 0], fR: [.16, 0, -.5], fL: [-.14, 0, -.42], R: [.4, -.9, .1], rd: [.3, -.5, .8], g2: 0, L: [-.1, -.5, .5], hd: [.4, 0, 0] }), 'in'], [.45, P({ c: [.4, 0, .05], h: [0, -.24, 0], fR: [.16, 0, -.5], fL: [-.14, 0, -.42], R: [.5, -.95, .1], rd: [.4, -.4, .8], g2: 0, L: [-.3, -.9, .3], hd: [.6, 0, 0] }), 'io'], [.34, P({ ...limp, hr: [1.5, 0, .1], h: [0, -.41, .3], c: [.05, 0, 0], air: 1, fR: [.16, .04, -.1], fL: [-.16, .04, -.05] }), 'in'], [9, P({ ...limp, hr: [1.5, 0, .1], h: [0, -.41, .3], air: 1 }), 'lin']]); await this.wait(.3); g.sfx.thud(.5); await thump(.78); await this.wait(.35); }
    else if (kind === 'twirl') { back(.4); D.play([[.55, P({ ...limp, ry: 7.5, c: [-.2, 0, .3], h: [0, -.08, 0], hd: [-.2, .4, 0] }), 'out'], [.32, P({ ...limp, ry: 8.2, hr: [-.2, 0, 1.45], h: [.2, -.4, 0], air: 1 }), 'in'], [9, P({ ...limp, ry: 8.2, hr: [-.2, 0, 1.5], h: [.2, -.41, 0], air: 1 }), 'lin']]); D.loosen(['wR'], dir, 1.1, 2.6); await thump(.86); await this.wait(.35); }
    else if (kind === 'launch') { const p0 = D.pos.clone(), far = 1.25 * hv; D.play([[.5, P({ ...limp, hr: [-1.3, .3, 0], c: [-.35, 0, 0], air: 1, fR: [.2, .2, .4], fL: [-.2, .1, .3] }), 'out'], [.6, P({ ...limp, hr: [-3.4, .5, 0], air: 1, fR: [.2, .2, .4], fL: [-.2, .1, .3] }), 'lin']]); await g.clock.run(.62, k => { D.pos.x = p0.x + dir.x * far * k; D.pos.z = p0.z + dir.z * far * k; D.pos.y = Math.sin(Math.PI * k * .93) * .85; }); burst(.7, 1.1); await thump(0); await this.wait(.6); }
    else if (kind === 'delay') { // the cut that takes a moment to be noticed
      g.st.flash = .12; this.glide(A, D.pos.clone().addScaledVector(dir, .95 * A.s), .13, k => k); A.play([[.13, pose({ R: [.8, -.1, .2], rd: [.9, .1, .4], g2: 0, c: [.35, -.6, 0], h: [0, -.14, .04] }, A.poseGuard), 'out'], [.8, pose({ R: [.6, -.55, .2], rd: [.5, -.6, .5], g2: 0, c: [.1, -.35, 0], h: [0, -.05, 0] }, A.poseGuard), 'io']]);
      D.play([[.12, P({ c: [.12, .1, 0], hd: [.1, 0, 0], h: [0, -.03, 0] }), 'out'], [9, P({ c: [.2, .12, 0], hd: [.25, 0, 0], h: [0, -.05, 0] }), 'lin']]); await this.wait(.95); g.sfx.clash(.6); const c = D.chestPos(); g.fx.sparks(c, 40, A.faction.fx.trail, .9); g.fx.debris(c, 10, fxD.debris, .8); D.loosen(['head', 'chest', 'armR', 'wR', 'armL', 'wL'], V().crossVectors(UP, dir), .45, .5); await this.wait(.3); D.play([[.4, P({ h: [0, -.24, 0], fR: [.16, 0, -.5], fL: [-.14, 0, -.42] }), 'in']]); await thump(.25); await this.wait(.45);
    } else if (kind === 'sink') { // swallowed by the board
      g.fx.ring(D.pos, A.faction.fx.spark, 1.3); g.sfx.wind(1); D.play([[.3, P({ R: [.7, .7, .2], rd: [.3, 1, 0], g2: 0, L: [-.7, .8, .2], ld: [-.3, 1, 0], c: [-.3, .2, .1], hd: [-.4, 0, 0] }), 'out'], [.4, P({ R: [.5, .95, .1], rd: [0, 1, .2], g2: 0, L: [-.8, .6, .3], c: [-.2, -.3, -.1], hd: [-.5, 0, 0] }), 'io'], [.5, P({ R: [.7, .8, .2], rd: [.4, 1, 0], g2: 0, L: [-.4, .95, .1], c: [-.3, .3, .1], hd: [-.5, 0, 0] }), 'io']]);
      D.shake = .25; let n = 0; await g.clock.run(1.15, k => { D.pos.y = -(k * k) * 1.75 * D.s; if (k * 14 > n) { n++; g.fx.smoke(V(D.pos.x, .06, D.pos.z), 3, A.faction.fx.puff || fxD.puff || '#6a6a78', .42, 1.1, .45); g.fx.sparks(V(D.pos.x, .05, D.pos.z), 3, A.faction.fx.spark, .6); } }); D.shake = 0; D.u.uDis.value = 1; g.sfx.thud(1); g.fx.ring(D.pos, A.faction.fx.spark, 1); await this.wait(.35);
    } else if (kind === 'burst') { // gone in one breath
      D.play([[.16, P({ ...limp, c: [-.5, 0, 0], h: [0, .02, -.04], hd: [-.5, 0, 0] }), 'out']]); await this.wait(.14); g.sfx.thud(1.2); g.sfx.crumble(1); g.fx.debris(D.chestPos(), 34, fxD.debris, 1.4); g.fx.smoke(D.chestPos(), 18, fxD.puff || '#9aa0b0', .6, 1.8, .5); g.fx.ring(D.pos, fxD.spark, 1.7); g.st.trauma = 1; await g.clock.run(.22, k => { D.u.uDis.value = k; }); D.u.uDis.value = 1; await this.wait(.75);
    } else if (kind === 'blast') { // clean off the board
      const p0 = D.pos.clone(); g.st.trauma = 1; g.sfx.thud(1.4); D.play([[.4, P({ ...limp, hr: [-1.6, .4, 0], c: [-.4, 0, 0], air: 1, fR: [.3, .3, .5], fL: [-.3, .1, .3] }), 'out'], [1, P({ ...limp, hr: [-7, 1.2, .5], air: 1, fR: [.3, .2, .2], fL: [-.3, .2, .4] }), 'lin']]);
      await g.clock.run(1.05, k => { D.pos.x = p0.x + dir.x * 5.5 * k; D.pos.z = p0.z + dir.z * 5.5 * k; D.pos.y = Math.sin(Math.PI * k * .8) * 2.1; if (Math.random() < .5) g.fx.smoke(D.chestPos(), 1, fxD.puff || '#a9a49a', .25, .4, .35); }); burst(1, 1); await this.wait(.4);
    } else if (kind === 'shatter') { D.play([[.1, P({ ...limp, c: [-.4, 0, 0], h: [0, 0, -.06] }), 'out']]); await this.wait(.07); burst(1.25, 2.4); await this.wait(1); }
    else if (kind === 'behead') { D.loosen(['head'], dir, .7, 3.4); D.play([[.5, P({ ...limp, R: [.5, -.8, .3], L: [-.5, -.8, .3], c: [-.12, 0, .06] }), 'out'], [.35, P({ c: [.2, 0, 0], h: [0, -.23, 0], fR: [.16, 0, -.5], fL: [-.14, 0, -.42], R: [.5, -.9, .2], g2: 0, L: [-.5, -.9, .2] }), 'in'], [.4, P({ ...limp, hr: [.9, 0, 1], h: [.1, -.4, .2], air: 1 }), 'in'], [9, P({ ...limp, hr: [.9, 0, 1], h: [.1, -.41, .2], air: 1 }), 'lin']]); await this.wait(.8); g.sfx.thud(.5); await thump(.42); await this.wait(.3); }
    else if (kind === 'impale') {
      D.play([[.14, P({ ...limp, c: [.6, 0, 0], hd: [.5, 0, 0], h: [0, -.02, -.08], R: [.4, -.6, .5], L: [-.3, -.4, .7] }), 'out'], [.5, P({ ...limp, c: [.7, 0, 0], hd: [.7, 0, 0], R: [.4, -.95, .2], L: [-.4, -.95, .2], air: .9, fR: [.12, .04, -.1], fL: [-.12, .02, -.05] }), 'io']]); await this.wait(.5);
      A.play([[.45, pose({ R: [.1, .3, .8], rd: [0, .45, .9], c: [-.15, .2, 0], h: [0, -.03, 0] }, A.poseGuard), 'io'], [.22, pose({ R: [-.6, .1, .5], rd: [-.95, .1, .3], c: [.1, .9, 0] }, A.poseGuard), 'in'], [.4, A.poseGuard, 'io']]); await g.clock.run(.45, k => { D.pos.y = k * k * (3 - 2 * k) * .42; }); D.shake = .2; await this.wait(.12); g.sfx.swish(1, 1); D.shake = 0; const sd = V().crossVectors(UP, dir); dir.lerp(sd, .75).normalize(); await this.wait(.08); burst(1.2, 1.2); await this.wait(.9);
    } else if (kind === 'crush') { g.fx.ring(D.pos, A.faction.fx.spark, 1.8); D.play([[.09, P({ h: [0, -.34, 0], c: [.9, 0, 0], fR: [.4, 0, -.2], fL: [-.4, 0, .1], R: [.8, -.6, .3], L: [-.8, -.6, .3], g2: 0 }), 'out']]); await g.clock.run(.09, k => { D.squash = 1 - .45 * k; }); g.st.trauma = 1; g.sfx.thud(1.5); burst(1.5, 1.3); await this.wait(1.05); }
    else if (kind === 'kneel') { D.play([[.35, P({ h: [0, -.24, -.02], fR: [.16, 0, -.5], fL: [-.14, 0, -.42], c: [.25, 0, 0], hd: [.5, 0, 0], R: [.5, -.9, .3], rd: [.4, -.3, .9], g2: 0, L: [-.5, -.8, .3] }), 'in'], [5, P({ h: [0, -.24, -.02], fR: [.16, 0, -.5], fL: [-.14, 0, -.42], c: [.35, 0, 0], hd: [.7, 0, 0], R: [.5, -.95, .3], rd: [.4, -.3, .9], g2: 0, L: [-.5, -.9, .3] }), 'out']]); await this.wait(.35); g.sfx.thud(.6); await this.wait(.4); A.play(this.keysFor(A, ATTACKS.over.keys).concat([[.4, A.poseGuard, 'io']])); if (A.trail) A.trail.on = 1; await this.wait(.34); g.sfx.swish(1, 1); await this.wait(.14); g.sfx.hit(1.2); g.st.trauma = .7; g.fx.sparks(D.chestPos(), 50, A.faction.fx.spark, 1.3); await g.clock.stop(.09); if (A.trail) A.trail.on = 0; burst(1.1, 1.8); await this.wait(.95); }
    await slow;
    if (kind === 'sink' || kind === 'burst') return; // already gone
    g.clock.run(.75, k => { D.u.uDis.value = k; }); g.sfx.noise(.6, 2600, .6, .06, 'highpass'); await this.wait(.4);
  }
  async fight(A, D, beats, tempo = 1) {
    const ctx = {}; this.ctx = ctx; A.trail = this.g.fx.trail(A, A.faction.fx.trail); D.trail = this.g.fx.trail(D, D.faction.fx.trail);
    A.hidden = D.hidden = 0; for (const b of beats) await (b.by ? this.beat(D, A, b, tempo, ctx) : this.beat(A, D, b, tempo, ctx));
    this.g.fx.dropTrail(A.trail); this.g.fx.dropTrail(D.trail); A.trail = D.trail = null; A.toGuard(.3);
  }
}

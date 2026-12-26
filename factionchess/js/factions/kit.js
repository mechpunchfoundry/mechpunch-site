// Shared parts for building factions: palettes, bodies, plinths, weapons and the fight table.
import * as T from 'three';
import { Builder, lathe, turned, cyl, ball, dome, ring, limb, slab, box } from '../rig.js';
import { GUARDS } from '../moves.js';
export const PI = Math.PI, H = PI / 2;
export const cone = (r, h, n = 12) => new T.ConeGeometry(r, h, n);
export const rock = r => new T.DodecahedronGeometry(r, 0);
export const crystal = (r, h) => { const g = new T.OctahedronGeometry(r); g.scale(1, h / r / 2, 1); return g; };
// tube through points
export const tube = (pts, r, n = 20, s = 7) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), n, r, s);

// Each palette is nine colours in a fixed order; tweak() overrides metalness (m), roughness (r) or glow (e).
const SLOTS = [['main', 0, .7], ['alt', 0, .75], ['trim', 1, .27], ['skin', 0, .6], ['dark', 0, .6], ['blade', .85, .28, .1], ['glow', 0, .3, 5], ['base', 0, .4], ['wood', 0, .6]];
export const palette = (colours, tweak = {}) => Object.fromEntries(colours.split(' ').map((c, i) => { const [n, m, r, e] = SLOTS[i]; return [n, { c, m, r, e, ...tweak[n] }]; }));

const SIZE = { P: [1.02, 1.14], N: [1.15, 1.26], B: [1.17, 1.33], R: [1.24, 1.14], Q: [1.27, 1.27], K: [1.34, 1.34] };
const IDLE = {
  one: { R: [.45, -.58, .32], rd: [.08, 1, .12], L: [-.42, -.72, .25], sn: [-.12, .03, 1], fR: [.16, 0, -.08], fL: [-.15, 0, .12] },
  dual: { R: [.62, -.74, .28], rd: [.36, -.9, .22], L: [-.62, -.74, .28], ld: [-.36, -.9, .22], fR: [.13, 0, -.05], fL: [-.13, 0, .09] },
  two: { R: [.03, -.52, .59], rd: [0, -1, .05], g2: 1, fR: [.19, 0, -.04], fL: [-.19, 0, .07] },
  pole: { R: [.6, -.53, .3], rd: [.02, 1, .02], L: [-.36, -.6, .32], g2: 0, fR: [.15, 0, -.06], fL: [-.14, 0, .09] },
};
export const BIG = { shW: .2, arm: .42, leg: .42, hipW: .1, torso: .28, neck: .01 };
// One chess piece. cls: one | dual | two | pole.
export function piece(key, name, cls, extra, build) {
  const [size, tall] = SIZE[key], sh = extra.shield;
  return { name, size, tall, idle: { ...IDLE[cls], ...(sh ? { L: [-.3, -.5, .55] } : {}), ...extra.pose }, guard: { ...GUARDS[cls], ...extra.gpose }, guardKind: cls, two: cls === 'pole' ? .28 : cls === 'two' ? -.13 : undefined, len: .5, off: .44, ...(key === 'R' ? { body: BIG } : {}), ...extra, build };
}
export const make = pals => pal => new Builder(pals[pal]);

/* ---------- bases ---------- */
export function plinth(b, style = 'disc') {
  if (style === 'step') { b.add('base', box(.7, .045, .7, .008), 'base', [0, .0225, 0]); b.add('base', box(.6, .042, .6, .006), 'base', [0, .064, 0]); for (const s of [-1, 1]) for (const r of [0, H]) b.add('base', box(.61, .01, .01, .002), 'trim', r ? [s * .303, .05, 0] : [0, .05, s * .303], [0, r, 0]); return; }
  if (style === 'rock') { b.add('base', turned([[0, 0], [.37, 0], [.385, .03], [.355, .07], [.33, .085], [0, .085]], 11), 'base'); for (let i = 0; i < 9; i++) { const a = i * .7 + .2; b.add('base', rock(.05 + (i % 3) * .014), i % 4 ? 'base' : 'trim', [Math.sin(a) * .34, .026, Math.cos(a) * .34], [a, a * 2, 0]); } return; }
  if (style === 'drum') { b.add('base', turned([[0, 0], [.38, 0], [.36, .075], [.35, .085], [0, .085]], 40), 'main'); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; b.add('base', slab([[-.045, 0], [.045, 0], [0, .07]], .006, .002), i % 2 ? 'alt' : 'trim', [Math.sin(a) * .374, .006, Math.cos(a) * .374], [-.25, a, 0, 'YXZ']); } b.add('base', ring(.36, .012, 40), 'trim', [0, .078, 0], [H, 0, 0]); return; }
  if (style === 'halo') { b.add('base', turned([[0, 0], [.33, 0], [.36, .04], [.33, .085], [0, .085]], 44), 'base'); b.add('base', ring(.375, .012, 48), 'trim', [0, .045, 0], [H, 0, 0]); b.add('base', ring(.3, .006, 44), 'glow', [0, .086, 0], [H, 0, 0]); return; }
  if (style === 'deck') { b.add('base', turned([[0, 0], [.38, 0], [.38, .06], [.365, .078], [0, .078]], 32), 'wood'); for (let i = -3; i <= 3; i++) b.add('base', box(.092, .012, 2 * Math.sqrt(.36 ** 2 - (Math.abs(i) * .1 + .04) ** 2) || .1, .003), 'wood', [i * .1, .08, 0]); b.add('base', ring(.382, .012, 40), 'trim', [0, .035, 0], [H, 0, 0]); return; }
  b.add('base', turned([[0, 0], [.4, 0], [.4, .02], [.37, .034], [.37, .062], [.355, .085], [0, .085]], 44), 'base'); b.add('base', ring(.374, .009, 44), 'trim', [0, .048, 0], [H, 0, 0]);
}

/* ---------- bodies ---------- */
// A clothed, muscled or armoured figure. Every field names a material.
export function body(b, o = {}) {
  const k = o.k || 1, a = (o.arm || .37) / 2, l = (o.leg || .48) / 2, torso = o.torso || 'main', sl = o.sleeve || torso, fore = o.fore || sl, th = o.thigh || 'dark', sh = o.shin || th, hand = o.hand || 'skin', boot = o.boot || 'dark', w = o.waist || .088;
  b.add('hips', lathe([[.06 * k, .07], [w * 1.1 * k, .04], [.108 * k, -.02], [.075 * k, -.07]], 24), o.hips || torso, [0, 0, 0], [0, 0, 0], [1.06, 1, .84]);
  b.add('chest', lathe([[.05 * k, -.04], [w * k, 0], [.108 * k, .07], [(o.bust || .136) * k, .165], [.124 * k, .228], [.07 * k, .272], [.04 * k, .284]], 28), torso, [0, 0, 0], [0, 0, 0], [1.08, 1, .8]);
  b.add('chest', cyl(.032 * k, .04 * k, .08), o.neckMat || hand, [0, .3, 0]);
  if (o.belt) { b.add('hips', ring(.103 * k, .016, 28), o.belt, [0, .04, 0], [H, 0, 0], [1.06, .84, 1.5]); if (o.buckle) b.add('hips', box(.045, .04, .02), o.buckle, [0, .04, .095 * k]); }
  b.both('ua', ball(.05 * k, 16, 12), o.shoulder || sl, [0, 0, 0]); b.both('ua', limb(.046 * k, .036 * k, a), sl); b.both('fa', ball(.037 * k, 12, 9), fore); b.both('fa', limb(.038 * k, .028 * k, a), fore); b.both('h', box(.05 * k, .056 * k, .058 * k, .013), hand);
  b.both('th', limb(.064 * k, .046 * k, l), th); b.both('sh', ball(.046 * k, 14, 10), sh); b.both('sh', lathe([[.036 * k, 0], [.05 * k, -l * .3], [.036 * k, -l * .75], [.034 * k, -l]], 16), sh);
  b.both('ft', slab([[-.034 * k, -.05], [.034 * k, -.05], [.042 * k, .05], [0, .115, .03 * k, .105], [-.042 * k, .05, -.03 * k, .105]], .034, .01), boot, [0, -.022, 0], [H, 0, 0]); b.both('ft', ball(.038 * k, 12, 9), boot, [0, .004, 0]);
  if (o.wrap) for (const [p, n, r, len] of [['fa', 4, .038, a], ['sh', 5, .047, l]]) for (let i = 0; i < n; i++) b.both(p, ring(r * k * (1 - i * .03), .006, 14), o.wrap, [0, -len * (.25 + i * .15), 0], [H + (i % 2 ? .22 : -.22), 0, 0]);
  if (o.guards) { b.both('fa', lathe([[.036 * k, -a * .22], [.047 * k, -a * .4], [.042 * k, -a * .86], [.047 * k, -a * .92]], 16), o.guards); b.both('sh', lathe([[.045 * k, -.02], [.06 * k, -l * .32], [.043 * k, -l * .82], [.049 * k, -l * .9]], 16), o.guards); }
}
// Bare bones.
export function skeleton(b, o = {}) {
  const k = o.k || 1, a = (o.arm || .37) / 2, l = (o.leg || .48) / 2, m = o.mat || 'skin';
  const bone = (n, len, r) => { b.both(n, lathe([[0, .016], [r * 1.9, .004], [r * 1.5, -.02], [r, -len * .25], [r * .85, -len * .5], [r, -len * .78], [r * 1.7, -len + .012], [0, -len - .008]], 12), m); };
  b.add('hips', lathe([[.04, .05], [.1, .03], [.085, -.01], [.045, -.05], [.03, -.04], [.055, 0], [.03, .04]], 18), m, [0, 0, 0], [0, 0, 0], [k, 1, k * .7]);
  for (let i = 0; i < 6; i++) b.add('chest', ball(.022, 10, 7), m, [0, -.045 + i * .055, -.02], [0, 0, 0], [1.1, .8, 1]);
  if (!o.noRibs) { for (let i = 0; i < 5; i++) { const r = [.082, .1, .11, .106, .088][i] * k; b.add('chest', new T.TorusGeometry(r, .0095, 6, 22, PI * 1.72), m, [0, .062 + i * .041, 0], [H + .16, 0, -PI * .36 + PI / 2 - PI * .5 + .02], [1.05, .78, 1]); } b.add('chest', box(.022, .16, .014, .004), m, [0, .15, .075 * k]); }
  b.add('chest', tube([[-.15 * k, .245, 0], [-.07, .262, .045], [0, .25, .055], [.07, .262, .045], [.15 * k, .245, 0]], .011), m); b.both('ua', ball(.032 * k, 12, 9), m);
  bone('ua', a, .0125 * k); bone('fa', a, .011 * k); b.both('fa', cyl(.007, .007, a * .8, 8), m, [.014, -a * .5, 0]); b.both('h', box(.044, .05, .05, .01), m); bone('th', l, .015 * k); b.both('sh', ball(.026 * k, 10, 8), m, [0, 0, .01]); bone('sh', l, .013 * k); b.both('sh', cyl(.007, .007, l * .8, 8), m, [.017, -l * .5, 0]); b.both('ft', slab([[-.02, -.045], [.02, -.045], [.034, .1], [-.034, .1]], .018, .007), o.boot || m, [0, -.028, 0], [H, 0, 0]);
}
export function skull(b, m = 'skin', eye = 'glow', y = .07, s = 1) {
  b.add('head', ball(.068 * s, 22, 16), m, [0, y + .012, -.006], [0, 0, 0], [.92, 1, 1.05]); b.add('head', box(.07 * s, .045 * s, .06 * s, .014), m, [0, y - .045 * s, .026 * s]); b.add('head', box(.06 * s, .022 * s, .05 * s, .01), m, [0, y - .08 * s, .024 * s]); b.add('head', cone(.009, .022, 4), 'dark', [0, y - .012 * s, .064 * s]);
  for (const e of [-1, 1]) { b.add('head', ball(.021 * s, 12, 9), 'dark', [e * .027 * s, y + .01, .05 * s]); b.add('head', ball(.009 * s, 8, 6), eye, [e * .027 * s, y + .01, .067 * s]); } for (let i = 0; i < 5; i++) b.add('head', box(.003, .018, .006, .001), 'dark', [(i - 2) * .011 * s, y - .06 * s, .056 * s]);
}
// A head seen in profile, points as [forward, up]. Used for the animal-headed knights.
export const beast = (b, pts, thick, m) => b.add('head', slab(pts, thick, .02), m, [0, 0, 0], [0, -H, 0]);
export const eyes = (b, x, y, z, m = 'glow', r = .012, flat = .6) => { for (const s of [-1, 1]) b.add('head', ball(r, 10, 8), m, [s * x, y, z], [0, 0, 0], [1.2, flat, 1]); };
// Feathers fanned in an arc. at: centre, r: root radius, from/to: angles from straight up.
export function fan(b, bone, mats, n, at, r, len, w, from, to, tilt = 0) { for (let i = 0; i < n; i++) { const a = from + (to - from) * (n > 1 ? i / (n - 1) : .5), L = len * (1 - .22 * Math.abs(i / (n - 1 || 1) - .5) * 2); b.add(bone, slab([[-w * .4, 0], [w * .4, 0], [w, L * .7, w * .95, L * .35], [0, L, w * .8, L * .95], [-w, L * .7, -w * .8, L * .95], [-w * .4, 0, -w * .95, L * .35]], .006, .003), mats[i % mats.length], [at[0] - Math.sin(a) * r, at[1] + Math.cos(a) * r, at[2] - (i % 2) * .008], [tilt, 0, a]); } }
export function wings(b, mats, { n = 7, len = .4, y = .2, spread = 1.5, lift = .5, w = .034 } = {}) { for (const s of [-1, 1]) { b.add('chest', tube([[s * .03, y, -.1], [s * .12, y + .1 * lift + .04, -.14], [s * .22, y + .14 * lift, -.15]], .014), mats[0]); for (let i = 0; i < n; i++) { const t = i / (n - 1), a = -s * (lift * -.9 + .75 + t * spread), L = len * (1 - t * .38); b.add('chest', slab([[-w * .5, 0], [w * .5, 0], [w, L * .65], [0, L, w * .8, L * .96], [-w * .8, L * .6]], .006, .003), mats[i % mats.length], [s * (.21 - t * .15), y + .1 * lift * (1 - t) + .02, -.145 - i * .006], [-.12, s * .25, a]); } } }

/* ---------- weapons: grip at the origin, pointing up ---------- */
export function blade(b, h, len, { w = .024, curve = 0, m = 'blade', grip = 'dark', guard = 'trim', gw = .05, round, wide = 0, flat } = {}) {
  const n = 8, L = [], R = []; for (let i = 0; i <= n; i++) { const t = i / n, x = curve * t * t, ww = w * (1 + wide * Math.sin(PI * t * .85)) * (i === n ? .1 : t > .8 ? 1 - (t - .8) * 2.6 : 1); L.push([x - ww, len * t]); R.unshift([x + ww, len * t]); }
  b.add(h, slab([...L, ...R], .006, .004), m, [0, .05, 0], [0, flat ? 0 : H, 0]); b.add(h, cyl(.013, .014, .13, 12), grip, [0, -.015, 0]); if (guard) b.add(h, round ? turned([[0, -.006], [gw, -.004], [gw, .004], [0, .006]], 20) : box(.018, .016, gw * 2, .004), guard, [0, .047, 0]); b.add(h, ball(.017, 10, 8), guard || grip, [0, -.085, 0]);
}
export const haft = (b, h, lo, hi, m = 'wood', r = .0135) => b.add(h, cyl(r, r, hi - lo, 12), m, [0, (hi + lo) / 2, 0]);
export function axe(b, h, y, s, m = 'blade', two) { const p = [[.0, -.035], [.05, -.045], [.115, -.12, .08, -.08], [.115, .12, .165, 0], [.05, .045, .08, .08], [0, .035]].map(p => p.map(v => v * s)); b.add(h, slab(p, .016, .006), m, [0, y, 0], [0, -H, 0]); if (two) b.add(h, slab(p, .016, .006), m, [0, y, 0], [0, H, 0]); b.add(h, box(.034, .08 * s, .034, .006), 'trim', [0, y, 0]); }
export function spear(b, h, lo, hi, { m = 'blade', L = .2, w = .034, wood = 'wood' } = {}) { haft(b, h, lo, hi, wood); b.add(h, slab([[-.012, 0], [.012, 0], [w, L * .35, w * .8, L * .15], [0, L], [-w, L * .35, -w * .3, L * .8], [-.012, 0, -w * .8, L * .15]], .009, .005), m, [0, hi - .01, 0]); b.add(h, lathe([[.014, -.03], [.024, 0], [.013, .03]], 12), 'trim', [0, hi - .01, 0]); b.add(h, ball(.017, 10, 8), 'trim', [0, lo, 0]); }
export function shield(b, r, face, rim, boss = 'trim') { b.add('hL', turned([[0, .025], [r * .6, .02], [r, 0], [r, -.012], [0, -.012]], 32), face, [0, 0, .045], [H, 0, 0]); b.add('hL', ring(r, .011, 34), rim, [0, 0, .045]); b.add('hL', dome(r * .26), boss, [0, 0, .062], [H, 0, 0]); }

/* ---------- fights ---------- */
// Six rows, one per attacker P N B R Q K. Each row lists the six defenders in the same order,
// separated by ";", as "swift / duel".
export const fights = rows => Object.fromEntries('PNBRQK'.split('').map((a, i) => { const c = rows[i].split(';'); if (c.length !== 6) throw new Error('row ' + a + ' has ' + c.length + ' defenders'); return [a, Object.fromEntries('PNBRQK'.split('').map((d, j) => [d, c[j].split('/').map(s => s.trim())]))]; }));
export const LUN = { fR: [.2, 0, -.42], fL: [-.12, 0, .42], h: [0, -.08, .05] };
// Building blocks for faction moves.
export const M = {
  // vanish, then reappear behind the enemy already striking
  vanish: () => ({ hit: 'cut', k: .8, vanish: 1, keys: [[.1, { R: [.5, .5, .1], rd: [.4, .8, -.4], c: [0, -.6, 0] }, 'out'], [.12, { ...LUN, R: [.12, -.1, .9], rd: [0, .1, 1], c: [.2, .25, 0] }, 'in'], [.18, { R: [-.5, -.35, .5], rd: [-.9, -.2, .3], c: [.2, .8, 0] }, 'out']] }),
  // throw with the off hand
  toss: (proj, multi) => ({ hit: 'thrust', proj, multi, hand: 'L', range: 1.5, keys: [[.24, { L: [-.55, .45, -.1], g2: 0, c: [-.15, .7, 0], h: [0, -.05, -.03] }, 'out'], [.1, { ...LUN, L: [-.1, .1, .95], ld: [0, .1, 1], g2: 0, c: [.2, -.4, 0] }, 'in'], ...(multi > 1 ? [[.1, { L: [-.45, .25, .2], g2: 0, c: [0, .3, 0] }, 'out'], [.07, { L: [-.05, .05, .95], ld: [0, .1, 1], g2: 0, c: [.2, -.4, 0] }, 'in'], [.1, { L: [-.45, .25, .2], g2: 0, c: [0, .3, 0] }, 'out'], [.07, { L: [-.15, .1, .95], ld: [0, .1, 1], g2: 0, c: [.2, -.4, 0] }, 'in']] : []), [.14, { L: [-.2, -.2, .8], g2: 0 }, 'out']] }),
  // fire a gun held in either hand
  gun: (hand, heavy) => { const X = hand === 'L' ? { L: [-.12, .02, .95], ld: [0, .03, 1] } : { R: [.12, .02, .92], rd: [0, .03, 1] }, up = hand === 'L' ? { L: [-.2, .4, .75], ld: [0, .7, .7] } : { R: [.2, .3, .7], rd: [0, .5, .85] }; return { hit: 'thrust', proj: heavy ? 'shell' : 'ball', gun: 1, heavy, hand, range: heavy ? 1.75 : 1.55, keys: [[heavy ? .42 : .26, { ...X, g2: 0, c: [.02, hand === 'L' ? -.4 : .35, 0], h: [0, -.06, 0] }, 'io'], [.16, { ...X, g2: 0, c: [.02, hand === 'L' ? -.4 : .35, 0], h: [0, -.06, 0] }, 'lin'], [.09, { ...up, g2: 0, c: [-.25, hand === 'L' ? -.3 : .25, 0], h: [0, -.05, -.06] }, 'out'], [.2, { ...up, g2: 0, c: [-.12, 0, 0] }, 'io']] }; },
  // breathe, spit or gesture power at the enemy
  breath: (range = 1.2) => ({ hit: 'cast', range, keys: [[.4, { c: [-.4, 0, 0], hd: [-.35, 0, 0], R: [.65, -.5, 0], g2: 0, L: [-.65, -.4, 0], h: [0, -.03, -.05] }, 'out'], [.13, { ...LUN, c: [.45, 0, 0], hd: [.15, 0, 0], R: [.75, -.4, -.1], rd: [.6, .5, -.3], g2: 0, L: [-.5, -.05, .7] }, 'in'], [.26, { c: [.4, 0, 0], g2: 0, R: [.75, -.4, -.1], L: [-.5, -.05, .7] }, 'lin']] }),
  // rise off the board and come down on them
  dive: () => ({ hit: 'cut', k: .85, heavy: 1, at: 2, shock: 1, keys: [[.2, { h: [0, -.16, 0], c: [.3, 0, 0] }, 'out'], [.42, { y: .75, air: 1, R: [.2, .85, 0], rd: [0, .5, -.8], c: [-.3, 0, 0], fR: [.12, .05, -.3], fL: [-.14, .22, .15] }, 'out'], [.14, { ...LUN, R: [.05, -.12, .9], rd: [0, 0, 1], c: [.5, 0, 0], h: [0, -.16, .05] }, 'in'], [.2, { R: [0, -.6, .7], rd: [0, -.55, .85], c: [.55, 0, 0], h: [0, -.18, .05] }, 'out']] }),
  // two raking blows, right then left
  rake: () => ({ hit: 'cut', k: .7, multi: 2, keys: [[.22, { R: [.85, .4, 0], rd: [.6, .7, 0], L: [-.4, -.3, .5], c: [0, -.6, 0] }, 'out'], [.1, { ...LUN, R: [.05, -.1, .88], rd: [-.3, .1, 1], c: [.25, .4, 0] }, 'in'], [.08, { R: [-.4, -.4, .6], rd: [-.8, -.2, .5], L: [-.85, .4, .1], ld: [-.6, .7, 0], c: [.15, .6, 0] }, 'out'], [.1, { ...LUN, R: [.3, -.4, .5], L: [-.05, -.1, .9], ld: [.3, .1, 1], c: [.3, -.4, 0] }, 'in'], [.14, { L: [.4, -.4, .6], c: [.25, -.6, 0] }, 'out']] }),
  // hook them and haul them in
  pull: () => ({ hit: 'blunt', hand: 'L', pull: 1, keys: [[.24, { L: [-.8, .25, .1], ld: [-.6, .7, .2], g2: 0, c: [0, .7, 0] }, 'out'], [.11, { ...LUN, L: [0, .05, .96], ld: [.4, .5, .7], g2: 0, c: [.25, -.4, 0] }, 'in'], [.24, { L: [-.45, -.35, .3], ld: [.3, .6, .6], g2: 0, c: [-.2, .5, 0], h: [0, -.08, -.08] }, 'out']] }),
  // a full tumbling turn into a cut
  wheel: () => ({ hit: 'cut', k: .8, at: 2, keys: [[.16, { c: [.4, 0, 0], h: [0, -.16, 0] }, 'out'], [.2, { hr: [3.14, 0, 0], y: .42, air: 1, c: [.3, 0, 0], fR: [.12, .3, .3], fL: [-.12, .3, .3], R: [.5, .3, .3] }, 'lin'], [.2, { ...LUN, hr: [6.283, 0, 0], R: [.1, 0, .9], rd: [0, .1, 1], c: [.25, .1, 0] }, 'lin'], [.16, { hr: [6.283, 0, 0], R: [0, -.6, .7], rd: [0, -.5, .9], c: [.4, 0, 0] }, 'out'], [.001, { R: [0, -.6, .7], rd: [0, -.5, .9], c: [.4, 0, 0] }, 'lin']] }),
};

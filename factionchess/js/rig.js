// The skeleton every faction shares. A figure is one skinned mesh whose bones are
// solved each frame from a "pose": hand targets, weapon directions, hip and chest turns.
// Any faction built on this rig can therefore fight any other.
import * as T from 'three';
export const BONES = ['hips', 'chest', 'head', 'uaR', 'faR', 'hR', 'uaL', 'faL', 'hL', 'thR', 'shR', 'ftR', 'thL', 'shL', 'ftL', 'c0', 'c1', 'c2', 'skF', 'skB', 'base', 'gear'];
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

/* ---------- poses ---------- */
// Hands: arm lengths from the centre of the shoulders, [right, up, forward]. Directions the same way.
const LAY = { R: [0, 3], rd: [3, 3], L: [6, 3], ld: [9, 3], sn: [12, 3], h: [15, 3], hr: [18, 3], c: [21, 3], hd: [24, 3], fR: [27, 3], fL: [30, 3], air: [33, 1], kR: [34, 1], ry: [35, 1], g2: [36, 1], y: [37, 1] };
export const POSE_N = 38;
const DEF = { R: [.4, -.45, .5], rd: [-.1, .8, .6], L: [-.4, -.45, .5], ld: [.1, .8, .6], sn: [-.25, .05, 1], fR: [.17, 0, -.2], fL: [-.15, 0, .2], g2: 1 };
export function pose(over = {}, base) {
  const p = base ? Float32Array.from(base) : new Float32Array(POSE_N);
  for (const src of base ? [over] : [DEF, over]) for (const k in src) {
    const l = LAY[k]; if (!l) throw new Error('pose field ' + k);
    if (l[1] === 1) p[l[0]] = src[k]; else p.set(src[k], l[0]);
  }
  return p;
}
const EASE = { in: t => t * t * t, out: t => 1 - (1 - t) ** 3, io: t => t * t * (3 - 2 * t), lin: t => t, back: t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2 };

/* ---------- geometry builder ---------- */
export class Builder {
  constructor(mats) { this.mats = mats; this.pos = []; this.nor = []; this.col = []; this.pbr = []; this.si = []; this.sw = []; this.idx = []; this.n = 0; }
  // weight: optional (x,y,z) => [[bone,w],...] for cloth
  add(bone, geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = 1, weight) {
    const m = new T.Matrix4().compose(V(...p), new T.Quaternion().setFromEuler(new T.Euler(r[0], r[1], r[2], r[3] || 'XYZ')), Array.isArray(s) ? V(...s) : V(s, s, s));
    const g = geo.clone().applyMatrix4(m), P = g.attributes.position, N = g.attributes.normal, M = this.mats[mat], c = new T.Color(M.c), flip = m.determinant() < 0;
    if (!M) throw new Error('material ' + mat);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      this.pos.push(x, y, z); this.nor.push(N.getX(i), N.getY(i), N.getZ(i)); this.col.push(c.r, c.g, c.b); this.pbr.push(M.m ?? 0, M.r ?? .6, M.e ?? 0);
      const w = weight ? weight(x, y, z) : [[bone, 1]];
      for (let k = 0; k < 4; k++) { this.si.push(w[k] ? B[w[k][0]] : 0); this.sw.push(w[k] ? w[k][1] : 0); }
    }
    const I = g.index ? g.index.array : null, cnt = I ? I.length : P.count;
    for (let i = 0; i < cnt; i += 3) { const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, d = I ? I[i + 2] : i + 2; this.idx.push(this.n + a, this.n + (flip ? d : b), this.n + (flip ? b : d)); }
    this.n += P.count; g.dispose(); return this;
  }
  both(name, geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = 1) { // mirrored pair; authored for the right side (-x)
    this.add(name + 'R', geo, mat, p, r, s);
    const S = Array.isArray(s) ? s : [s, s, s];
    return this.add(name + 'L', geo, mat, [-p[0], p[1], p[2]], [r[0], -r[1], -r[2]], [-S[0], S[1], S[2]]);
  }
  build() {
    const g = new T.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new T.Float32BufferAttribute(a, k));
    f('position', this.pos, 3); f('normal', this.nor, 3); f('color', this.col, 3); f('aPbr', this.pbr, 3); f('skinWeight', this.sw, 4);
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.si, 4)); g.setIndex(this.idx); return g;
  }
}
/* shape helpers. DETAIL scales every curve's segment count, so phones get lighter figures. */
let DETAIL = 1; export const setDetail = v => { DETAIL = v; };
const sg = (n, min = 6) => Math.max(min, Math.round(n * DETAIL));
// Lathes must run bottom to top for their normals to face out; this puts any profile the right way round.
const upright = p => { let v = 0; for (let i = 1; i < p.length; i++) v += (p[i][0] + p[i - 1][0]) ** 2 * (p[i][1] - p[i - 1][1]); return v < 0 ? [...p].reverse() : p; };
export const lathe = (pts, seg = 28) => {
  const c = new T.SplineCurve(upright(pts).map(p => new T.Vector2(Math.max(p[0], .0001), p[1])));
  return new T.LatheGeometry(c.getPoints(sg(pts.length * 3, pts.length + 1)), sg(seg));
};
export const turned = (pts, seg = 28) => new T.LatheGeometry(upright(pts).map(p => new T.Vector2(Math.max(p[0], .0001), p[1])), sg(seg)); // hard profile
export const cyl = (a, b, h, seg = 18) => new T.CylinderGeometry(a, b, h, sg(seg));
export const ball = (r, a = 20, b = 14) => new T.SphereGeometry(r, sg(a), sg(b, 5));
export const dome = (r, th = Math.PI / 2, seg = 22) => new T.SphereGeometry(r, sg(seg), sg(8, 4), 0, Math.PI * 2, 0, th);
export const ring = (r, t, seg = 32) => new T.TorusGeometry(r, t, sg(7, 4), sg(seg, 8));
export const limb = (r1, r2, l) => lathe([[0, .012], [r1 * .8, 0], [r1, -l * .16], [r1 * .95, -l * .45], [r2 * .95, -l * .82], [r2, -l * .96], [0, -l]], 16);
export const slab = (pts, d, bevel = .008, curve) => {
  const s = new T.Shape(); pts.forEach((p, i) => i ? (p.length > 2 ? s.quadraticCurveTo(p[2], p[3], p[0], p[1]) : s.lineTo(p[0], p[1])) : s.moveTo(p[0], p[1]));
  const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: DETAIL < .7 ? 1 : 2, curveSegments: curve || sg(7, 3) }); g.translate(0, 0, -d / 2); return g;
};
export const box = (x, y, z, b = .006) => slab([[-x / 2 + b, -y / 2 + b], [x / 2 - b, -y / 2 + b], [x / 2 - b, y / 2 - b], [-x / 2 + b, y / 2 - b]], z - 2 * b, b);
export const cog = (r, teeth, d, hole = .35) => {
  const s = new T.Shape(), n = teeth * 4;
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, q = (i % 4 < 2) ? r : r * .8; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  if (hole) { const h = new T.Path(); h.absarc(0, 0, r * hole, 0, Math.PI * 2, true); s.holes.push(h); }
  const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: r * .03, bevelThickness: r * .03, bevelSegments: 1, curveSegments: 10 }); g.translate(0, 0, -d / 2); return g;
};
export const CAPE = 3; // cape segments
export function cape(b, mat, trim, len, w0, w1, lining) {
  const seg = len / CAPE, weight = (x, y) => { const t = Math.min(Math.max(-y / seg, 0), 2.999), i = Math.min(Math.floor(t), 2), f = t - i; const k = f > .5 && i < 2 ? (f - .5) : f < .5 && i > 0 ? (.5 - f) : 0; return k ? [['c' + i, 1 - k], ['c' + (f > .5 ? i + 1 : i - 1), k]] : [['c' + i, 1]]; };
  const sheet = (off, lo, hi, ww = 1) => {
    const g = new T.PlaneGeometry(1, 1, 22, 18), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2 * ww, v = lo + (.5 - p.getY(i)) * (hi - lo), w = w0 + (w1 - w0) * v;
      p.setXYZ(i, u * w, -v * len, -.035 * (1 - u * u) * 1.6 + .03 - Math.cos(u * 11) * .013 * v + off);
    }
    g.computeVertexNormals(); return g;
  };
  const rev = g => { const i = g.index.array; for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; g.computeVertexNormals(); return g; };
  b.add('c0', sheet(0, 0, 1), lining || mat, undefined, undefined, 1, weight); b.add('c0', rev(sheet(-.008, 0, 1)), mat, undefined, undefined, 1, weight);
  if (trim) b.add('c0', rev(sheet(-.014, .93, 1.0)), trim, undefined, undefined, 1, weight);
}
export function skirt(b, mat, pts, folds = 0, seg = 48) {
  seg = sg(seg, 28); const D = DETAIL; DETAIL = 1;
  const g = lathe(pts, seg); DETAIL = D; const p = g.attributes.position, y0 = pts[0][1], y1 = pts[pts.length - 1][1];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), t = (p.getY(i) - y0) / (y1 - y0), k = 1 + folds * t * Math.cos(Math.atan2(z, x) * 14); p.setX(i, x * k); p.setZ(i, z * k); }
  g.computeVertexNormals();
  // stitch the seam normals
  const N = g.attributes.normal, rows = p.count / (seg + 1); for (let j = 0; j < rows; j++) { const a = j, z = seg * rows + j, n = V(N.getX(a) + N.getX(z), N.getY(a) + N.getY(z), N.getZ(a) + N.getZ(z)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(z, n.x, n.y, n.z); }
  b.add('hips', g, mat, undefined, undefined, 1, (x, y, z) => { const t = Math.min(Math.max((y - y0) / (y1 - y0), 0) * 1.4, 1), f = .5 + .5 * z / (Math.hypot(x, z) + 1e-4); return [['hips', 1 - t], ['skF', t * f], ['skB', t * (1 - f)]]; });
}

/* ---------- material ---------- */
export function pieceMaterial() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.FrontSide, envMapIntensity: 1 });
  m.userData.u = { uDis: { value: 0 }, uFade: { value: 0 }, uGlow: { value: new T.Color(0, 0, 0) }, uEmber: { value: new T.Color(4, 1.4, .3) }, uPulse: { value: 1 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aPbr; varying vec3 vPbr; varying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPbr=aPbr; vObj=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPbr; varying vec3 vObj; uniform float uDis,uFade,uPulse; uniform vec3 uGlow,uEmber; float gWear;
      float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float edge=0.;
        if(uFade>0.){ float d=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); if(d<uFade) discard; }
        if(uDis>0.){ float d=n3(vObj*26.)*.65+n3(vObj*70.)*.35; float k=uDis*1.25-.12; if(d<k) discard; edge=smoothstep(k+.1,k,d); }
        gWear=n3(vObj*34.)*.6+n3(vObj*110.)*.4;
        diffuseColor.rgb*=.8+.36*gWear;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vPbr.y+(gWear-.5)*.22,.08,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vPbr.x;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=vColor*vPbr.z*uPulse+uEmber*edge;
        float fr=pow(1.-saturate(dot(normalize(vNormal),normalize(vViewPosition))),3.); totalEmissiveRadiance+=uGlow*(fr*1.6+.1);`);
  };
  m.customProgramCacheKey = () => 'piece';
  return m;
}

/* ---------- actor ---------- */
const q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), e1 = new T.Euler(0, 0, 0, 'YXZ'), UP = V(0, 1, 0);
const ax = V(), ay = V(), az = V();
function basis(m, p, y, zref) {
  ay.copy(y).normalize(); az.copy(zref).addScaledVector(ay, -ay.dot(zref));
  if (az.lengthSq() < 1e-5) az.set(0, .01, 1).addScaledVector(ay, -ay.z);
  az.normalize(); ax.crossVectors(ay, az); m.makeBasis(ax, ay, az).setPosition(p);
}
const d0 = V(), pl = V();
function ik(a, t, l1, l2, pole, joint) { // moves t inside reach, writes the joint
  d0.subVectors(t, a); let d = d0.length(); const mx = (l1 + l2) * .998, mn = Math.abs(l1 - l2) + .02;
  if (d < 1e-4) { d0.set(0, -1, 0); d = 1; }
  d0.divideScalar(d); d = Math.min(Math.max(d, mn), mx); t.copy(a).addScaledVector(d0, d);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
  pl.copy(pole).addScaledVector(d0, -d0.dot(pole)); if (pl.lengthSq() < 1e-6) pl.set(1, 0, 0); pl.normalize();
  joint.copy(a).addScaledVector(d0, x).addScaledVector(pl, h);
}
const GROUPS = { head: ['head'], chest: ['chest', 'c0', 'c1', 'c2', 'gear'], hips: ['hips', 'skF', 'skB'], armR: ['uaR', 'faR'], wR: ['hR'], armL: ['uaL', 'faL'], wL: ['hL'], legR: ['thR', 'shR', 'ftR'], legL: ['thL', 'shL', 'ftL'] };
let seed = 1;
export const BASE_H = .085;

export class Actor {
  constructor(spec, geo, scene) {
    this.spec = spec; this.scene = scene;
    this.b = { leg: .48, hipW: .085, torso: .27, shW: .155, arm: .37, neck: .05, ...spec.body };
    this.s = spec.size; this.height = spec.size * (spec.tall || 1.15);
    this.bones = BONES.map(() => new T.Bone());
    const seg = (spec.cape || .5) / CAPE, inv = BONES.map(n => n === 'c1' ? new T.Matrix4().makeTranslation(0, seg, 0) : n === 'c2' ? new T.Matrix4().makeTranslation(0, 2 * seg, 0) : new T.Matrix4());
    this.capeSeg = seg;
    this.mat = pieceMaterial(); this.u = this.mat.userData.u;
    this.mesh = new T.SkinnedMesh(geo, this.mat); this.mesh.bindMode = T.DetachedBindMode; this.mesh.bind(new T.Skeleton(this.bones, inv), new T.Matrix4());
    this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false;
    scene.add(this.mesh);
    this.pos = V(); this.yaw = 0; this.yawT = 0; this.vel = V(); this.last = V(); this.t = seed++ * 7.3; this.push = V(); this.pushT = V(); this.baseK = 1; this.baseT = 1; this.basePos = V();
    this.poseIdle = pose(spec.idle || {}); this.poseGuard = pose(spec.guard || {});
    this.p = Float32Array.from(this.poseIdle); this.from = Float32Array.from(this.p); this.keys = []; this.kt = 0; this.life = 1; this.look = 0;
    this.feet = [{ p: V(), a: V(), b: V(), t: 1, d: .2 }, { p: V(), a: V(), b: V(), t: 1, d: .2 }];
    this.cp = null; this.loose = []; this.M = BONES.map(() => new T.Matrix4()); this.root = new T.Matrix4(); this.shake = 0; this.stepCb = null; this.squash = 1; this.spin = 1;
  }
  place(x, z, yaw) { this.pos.set(x, 0, z); this.last.copy(this.pos); this.basePos.copy(this.pos); this.yaw = this.yawT = yaw; this.feet.forEach(f => { f.t = 1; f.p.set(NaN, 0, 0); }); this.cp = null; }
  play(keys) { this.from.set(this.p); this.from[35] %= Math.PI * 2; this.from[22] %= Math.PI * 2; this.keys = keys; this.kt = 0; }
  toIdle(d = .5) { this.play([[d, this.poseIdle, 'io']]); }
  toGuard(d = .3) { this.play([[d, this.poseGuard, 'io']]); }
  dispose() { this.scene.remove(this.mesh); this.mat.dispose(); this.mesh.skeleton.dispose(); this.gone = true; }
  sample(dt) {
    if (!this.keys.length) return;
    this.kt += dt;
    while (this.keys.length && this.kt >= this.keys[0][0]) { this.kt -= this.keys[0][0]; this.from.set(this.keys[0][1]); this.keys.shift(); if (!this.keys.length) { this.p.set(this.from); this.from[35] %= Math.PI * 2; this.from[22] %= Math.PI * 2; return; } }
    const [d, to, e] = this.keys[0], k = EASE[e || 'io'](this.kt / d), a = this.from, p = this.p;
    for (let i = 0; i < POSE_N; i++) p[i] = a[i] + (to[i] - a[i]) * k;
  }
  update(dt) {
    this.t += dt; this.sample(dt);
    const e = 1 - Math.exp(-dt * 11); let dy = this.yawT - this.yaw; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI; this.yaw += dy * e;
    this.push.lerp(this.pushT, 1 - Math.exp(-dt * 6)); this.baseK += (this.baseT - this.baseK) * (1 - Math.exp(-dt * 9));
    if (dt > 0) { this.vel.subVectors(this.pos, this.last).divideScalar(dt); this.vel.y = 0; if (this.vel.length() > 12) this.vel.setLength(12); this.last.copy(this.pos); }
    this.solve(this.p, dt);
    if (this.loose.length) this.updateLoose(dt);
    this.mesh.visible = this.u.uFade.value < .98 && this.u.uDis.value < 1 && !this.hidden; this.mesh.castShadow = this.u.uDis.value < .45 && this.u.uFade.value < .6;
  }
  // Forward distance and height of the striking point for a pose, in world units.
  reachOf(ps, hand, k) {
    const sv = [this.pos.clone(), this.yaw, this.feet, this.cp, this.push.clone()];
    this.pos.set(0, 0, 0); this.yaw = 0; this.push.set(0, 0, 0); this.cp = null; this.feet = [0, 1].map(() => ({ p: V(NaN), a: V(), b: V(), t: 1, d: .2 }));
    const q = Float32Array.from(ps); q[35] = 0; this.solve(q, 0); const o = this.point(hand, k);
    [this.pos, this.yaw, this.feet, this.cp, this.push] = [this.pos.copy(sv[0]), sv[1], sv[2], sv[3], this.push.copy(sv[4])]; return o;
  }
  point(hand = 'R', k = 1, out = V()) {
    if (hand === 'F') return out.set(0, 0, .06).applyMatrix4(this.bones[B.ftR].matrixWorld);
    if (hand === 'H') return out.set(0, .1, .12).applyMatrix4(this.bones[B.head].matrixWorld);
    const L = hand === 'L', shield = L && this.spec.shield;
    return out.set(0, shield ? 0 : (L ? this.spec.off ?? .06 : this.spec.len) * k, shield ? .06 : 0).applyMatrix4(this.bones[L ? B.hL : B.hR].matrixWorld);
  }
  chestPos(out = V()) { return out.set(0, this.b.torso * .6, 0).applyMatrix4(this.bones[B.chest].matrixWorld); }
  solve(p, dt) {
    const b = this.b, s = this.s, M = this.M, set = (n, m) => M[B[n]].copy(m), m = tm, br = Math.sin(this.t * 1.7) * this.life;
    const v = (i, o) => o.set(-p[i], p[i + 1], p[i + 2]);
    q1.setFromAxisAngle(UP, this.yaw + p[35]);
    this.root.compose(w0.set(this.pos.x + this.push.x, this.pos.y + p[37] * s + BASE_H * this.baseK, this.pos.z + this.push.z), q1, w1.set(s, s * this.squash, s));
    rinv.copy(this.root).invert();
    /* hips */
    const L = b.leg, stand = L * .975 + .035; hp.set(-p[15], stand + p[16] - .004 + br * .003, p[17]);
    hq.setFromEuler(e1.set(p[18], p[19], p[20]));
    const planted = 1 - p[33];
    /* feet */
    const ft = [F0, F1];
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], o = 27 + i * 3, wx = -p[o] * L * 2, wz = p[o + 2] * L * 2;
      const des = w0.set(wx, 0, wz).applyMatrix4(this.root); des.y = 0;
      if (Number.isNaN(f.p.x) || p[33] > .5) { f.p.copy(des); f.t = 1; }
      const sp = this.vel.length(), oth = this.feet[1 - i], ds = f.p.distanceTo(des);
      if (f.t >= 1 && dt > 0) {
        if ((ds > (.09 + sp * .035) * s && oth.t >= .85) || ds > .62 * s) { f.a.copy(f.p); f.t = 0; f.d = sp > 1.2 ? Math.max(.13, .34 * s / (sp + .6)) : .19; }
      }
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt / f.d); f.b.copy(des).addScaledVector(this.vel, Math.min(f.d * .75, .16)); const k = f.t * f.t * (3 - 2 * f.t);
        f.p.lerpVectors(f.a, f.b, k); f.p.y = Math.sin(Math.PI * f.t) * (.05 + Math.min(sp * .035, .1)) * s;
        if (f.t >= 1) { f.p.y = 0; if (this.stepCb) this.stepCb(this, f.p); }
      }
      const a = ft[i].copy(f.p).applyMatrix4(rinv); a.y += .045 + BASE_H * this.baseK / s;
      if (p[33] > 0) { w1.set(-p[o] * L * 1.2, -L * .96 + p[o + 1], p[o + 2] * L * 1.4).applyQuaternion(hq).add(hp); a.lerp(w1, p[33]); }
      if (i === 0 && p[34] > 0) { w1.set(-p[27] * L, .045 + p[28], p[29] * L * 2); a.lerp(w1, p[34]); }
    }
    for (let i = 0; i < 2; i++) { // let the hips drop so both planted feet can reach
      const kr = i ? 0 : p[34]; if (planted < .5 || kr > .5) continue;
      const jx = hp.x + (i ? 1 : -1) * b.hipW, dx = ft[i].x - jx, dz = ft[i].z - hp.z, mx = Math.sqrt(Math.max((L * .99) ** 2 - dx * dx - dz * dz, .02)) + ft[i].y; if (hp.y > mx) hp.y = mx;
    }
    m.makeRotationFromQuaternion(hq).setPosition(hp); set('hips', m); set('skF', m); set('skB', m);
    let fw = 0, bw = 0;
    for (let i = 0; i < 2; i++) {
      const nm = i ? 'L' : 'R'; w0.set((i ? 1 : -1) * b.hipW, -.01, 0).applyQuaternion(hq).add(hp);
      w1.set((i ? .25 : -.25), .1, 1).applyQuaternion(hq); ik(w0, ft[i], L * .5, L * .5, w1, jt);
      basis(m, w0, w2.subVectors(w0, jt), w1); set('th' + nm, m); basis(m, jt, w2.subVectors(jt, ft[i]), w1); set('sh' + nm, m);
      const kt = i ? 0 : p[34];
      q2.setFromAxisAngle(UP, i ? .2 : -.32); q3.copy(hq); q2.slerp(q3, Math.max(p[33], kt)); if (kt) q2.multiply(q3.setFromAxisAngle(w2.set(1, 0, 0), -.9 * kt));
      m.makeRotationFromQuaternion(q2).setPosition(ft[i]); set('ft' + nm, m);
      w2.subVectors(jt, w0).applyQuaternion(q3.copy(hq).invert()); const an = Math.atan2(w2.z, -w2.y); fw = Math.max(fw, an); bw = Math.min(bw, an);
      w2.subVectors(ft[i], w0).applyQuaternion(q3); const an2 = Math.atan2(w2.z, -w2.y); fw = Math.max(fw, an2); bw = Math.min(bw, an2);
    }
    q2.copy(hq).multiply(q3.setFromEuler(e1.set(-Math.max(fw - .12, 0) * .85, 0, 0))); m.makeRotationFromQuaternion(q2).setPosition(hp); set('skF', m);
    q2.copy(hq).multiply(q3.setFromEuler(e1.set(-Math.min(bw + .12, 0) * .85, 0, 0))); m.makeRotationFromQuaternion(q2).setPosition(hp); set('skB', m);
    /* chest, head */
    cq.setFromEuler(e1.set(p[21] + br * .012, p[22], p[23])); cq.premultiply(hq); cpv.set(0, .05, 0).applyQuaternion(hq).add(hp);
    m.makeRotationFromQuaternion(cq).setPosition(cpv); set('chest', m);
    q2.setFromEuler(e1.set(p[24] - p[21] * .6 - p[18] * .5 * planted, p[25] - (p[22] % 6.2832) * .55 + this.look, p[26])); q2.premultiply(cq);
    w0.set(0, b.torso + b.neck, .008).applyQuaternion(cq).add(cpv); m.makeRotationFromQuaternion(q2).setPosition(w0); set('head', m);
    if (this.spec.gear) { w0.set(...this.spec.gear).applyQuaternion(cq).add(cpv); q2.copy(cq).multiply(q3.setFromAxisAngle(w1.set(0, 0, 1), this.t * this.spin)); m.makeRotationFromQuaternion(q2).setPosition(w0); set('gear', m); }
    /* arms */
    const A = b.arm;
    for (let i = 0; i < 2; i++) {
      const nm = i ? 'L' : 'R', o = i ? 6 : 0, two = i && this.spec.two && p[36] > 0;
      sh.set((i ? 1 : -1) * b.shW, b.torso - .02, 0).applyQuaternion(cq).add(cpv);
      v(o, hd).multiplyScalar(A); hd.y += b.torso; hd.applyQuaternion(cq).add(cpv);
      if (two) { w0.copy(hR).addScaledVector(dR, this.spec.two); hd.lerp(w0, p[36]); }
      w1.set((i ? 1 : -1) * .75, -.8, -.45).applyQuaternion(cq); ik(sh, hd, A * .5, A * .5, w1, jt); w1.negate();
      basis(m, sh, w2.subVectors(sh, jt), w1); set('ua' + nm, m); basis(m, jt, w2.subVectors(jt, hd), w1); set('fa' + nm, m);
      if (i && this.spec.shield) { v(12, w0).applyQuaternion(cq); w2.set(0, 1, 0); w2.addScaledVector(w0.normalize(), -w0.y); if (w2.lengthSq() < .01) w2.set(0, .2, -1); basis(m, hd, w2, w0); }
      else {
        if (two) w0.copy(dR); else { v(i ? 9 : 3, w0).applyQuaternion(cq); if (w0.lengthSq() < 1e-4) w0.set(0, 1, 0); w0.normalize(); }
        w2.subVectors(hd, jt).normalize(); w1.set(0, .35, 0).applyQuaternion(cq); w2.add(w1); basis(m, hd, w0, w2);
      }
      set('h' + nm, m); if (!i) { hR.copy(hd); dR.copy(w0).normalize(); }
    }
    for (let i = 0; i < BONES.length; i++) this.bones[i].matrixWorld.multiplyMatrices(this.root, M[i]);
    if (this.shake > 0) { const k = this.shake * .02; for (const c of this.bones) { c.matrixWorld.elements[12] += (Math.random() - .5) * k; c.matrixWorld.elements[14] += (Math.random() - .5) * k; } }
    this.solveCape(dt, s);
    const bm = this.bones[B.base].matrixWorld; bm.makeScale(s0(this), Math.max(this.baseK, .001), s0(this)).setPosition(this.basePos.x + this.push.x, this.pos.y * (this.trayed ? 1 : 0) - .1 * (1 - this.baseK), this.basePos.z + this.push.z);
  }
  solveCape(dt, s) {
    if (!this.spec.cape) return;
    const C = this.bones[B.chest].matrixWorld, z = this.spec.capeZ || -.1, top = w0.set(0, this.b.torso - .005, z).applyMatrix4(C), len = this.capeSeg * s;
    const back = w1.set(0, 0, -1).transformDirection(C).clone();
    if (!this.cp) { this.cp = [1, 2, 3].map(i => { const q = V(top.x, top.y - len * i, top.z).addScaledVector(back, .03 * i); return { p: q, o: q.clone() }; }); }
    const steps = dt > 0 ? 1 : 0, h = Math.min(dt, .033);
    if (steps) for (const c of this.cp) { const vx = (c.p.x - c.o.x) * .9, vy = (c.p.y - c.o.y) * .9, vz = (c.p.z - c.o.z) * .9; c.o.copy(c.p); c.p.x += vx + back.x * h * h * 3; c.p.y += vy - 24 * h * h; c.p.z += vz + back.z * h * h * 3 + Math.sin(this.t * 1.3 + c.p.x) * .00006; }
    const H = this.bones[B.hips].matrixWorld;
    for (let it = 0; it < 3; it++) { let prev = top; for (const c of this.cp) {
      w2.copy(c.p).applyMatrix4(rinv2.copy(it % 2 ? H : C).invert()); const lim = z - (this.spec.capeOut || .02) * (it % 2 ? 1.6 : 1); if (w2.z > lim && c.p.y > .1) { w2.z = lim; c.p.copy(w2.applyMatrix4(it % 2 ? H : C)); }
      w2.subVectors(c.p, prev); c.p.copy(prev).addScaledVector(w2, len / (w2.length() || 1)); if (c.p.y < .03) c.p.y = .03; prev = c.p; } }
    let prev = top; const fwd = w1.set(0, 0, 1).transformDirection(C);
    this.cp.forEach((c, i) => { basis(tm, prev, w2.subVectors(prev, c.p), fwd); this.bones[B['c' + i]].matrixWorld.copy(tm).scale(w2.set(s, s, s)); prev = c.p; });
  }
  /* breaking apart */
  loosen(names, dir, power = 1, up = 1.6) {
    for (const n of names) {
      if (this.loose.some(l => l.n === n)) continue;
      const ids = GROUPS[n].map(k => B[k]), c = V().setFromMatrixPosition(this.bones[ids[0]].matrixWorld);
      if (n === 'chest') c.copy(this.chestPos());
      if (n.startsWith('w') && !(n === 'wL' && !this.spec.shield)) c.copy(this.point(n[1], .4));
      this.loose.push({ n, ids, c0: c.clone(), c, m: ids.map(i => this.bones[i].matrixWorld.clone()), q: new T.Quaternion(), v: V((Math.random() - .5) * 2.4 * power, (Math.random() * .8 + .5) * up, (Math.random() - .5) * 2.4 * power).addScaledVector(dir, 1.5 * power * (.5 + Math.random())), w: V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(18 * power), r: (n === 'chest' || n === 'hips' ? .11 : .06) * this.s });
    }
  }
  shatter(dir, power = 1, up = 1.8) { this.loosen(Object.keys(GROUPS), dir, power, up); }
  updateLoose(dt) {
    for (const l of this.loose) {
      l.v.y -= 9.5 * dt; l.c.addScaledVector(l.v, dt); const w = l.w.length();
      if (w > .01) l.q.premultiply(q1.setFromAxisAngle(w0.copy(l.w).divideScalar(w), w * dt));
      const fl = Math.abs(l.c.x) < 4.7 && Math.abs(l.c.z) < 4.7 ? 0 : -.55;
      if (l.c.y < fl + l.r) { l.c.y = fl + l.r; if (l.v.y < -1 && this.landCb) this.landCb(l.c, -l.v.y); l.v.y *= -.32; l.v.x *= .6; l.v.z *= .6; l.w.multiplyScalar(.5); }
      m1.makeTranslation(-l.c0.x, -l.c0.y, -l.c0.z); m2.makeRotationFromQuaternion(l.q).setPosition(l.c).multiply(m1);
      l.ids.forEach((id, i) => this.bones[id].matrixWorld.multiplyMatrices(m2, l.m[i]));
    }
  }
}
const s0 = a => a.trayed ? .62 : 1;
const tm = new T.Matrix4(), rinv = new T.Matrix4(), rinv2 = new T.Matrix4(), m1 = new T.Matrix4(), m2 = new T.Matrix4();
const w0 = V(), w1 = V(), w2 = V(), hp = V(), hd = V(), sh = V(), jt = V(), cpv = V(), F0 = V(), F1 = V(), hR = V(), dR = V(), hq = new T.Quaternion(), cq = new T.Quaternion();

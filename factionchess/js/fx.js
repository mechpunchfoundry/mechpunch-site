// Sparks, debris, smoke, weapon trails and shock rings, all pooled.
import * as T from 'three';
import { cog, box } from './rig.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), R = () => Math.random() - .5;
// Kinds of wreckage a faction can leave, built the first time each is needed.
const DEBRIS = {
  ice: [() => new T.OctahedronGeometry(.045), '#a8dcf5', .1, .08, .15], sand: [() => new T.TetrahedronGeometry(.022), '#d9b36a', 0, .9], bone: [() => new T.CapsuleGeometry(.012, .06, 3, 6), '#e6dcc4', 0, .6],
  spore: [() => new T.SphereGeometry(.022, 7, 5), '#d8c25a', 0, .7, .3], wood: [() => new T.BoxGeometry(.022, .09, .014), '#6b4527', 0, .8], glass: [() => new T.TetrahedronGeometry(.042), '#15161c', .3, .06],
  light: [() => new T.OctahedronGeometry(.03), '#ffe9b0', 0, .3, 5], cloth: [() => new T.BoxGeometry(.05, .004, .035), '#2a2c44', 0, .9], confetti: [() => new T.BoxGeometry(.03, .003, .03), '#e8b73a', 0, .7, .2],
};
const SHOTS = {
  star: [() => cog(.055, 4, .008, .25), '#dfe6ee', .9, 0], ball: [() => new T.SphereGeometry(.03, 10, 8), '#2a2a2e', .6, 0], shell: [() => new T.SphereGeometry(.07, 12, 9), '#1c1c20', .6, 0], knife: [() => new T.ConeGeometry(.016, .15, 4), '#eef2f6', .9, 0],
  scarab: [() => new T.SphereGeometry(.035, 8, 6), '#2fb7a6', .7, .6], bolt: [() => new T.OctahedronGeometry(.05), '#ffe6a0', 0, 7], ice: [() => new T.ConeGeometry(.022, .16, 5), '#b8e6ff', .1, .8], spore: [() => new T.SphereGeometry(.045, 8, 6), '#e0d060', 0, .8], fang: [() => new T.ConeGeometry(.025, .12, 4), '#101014', .3, 0],
};
export class FX {
  constructor(stage) {
    this.st = stage; const s = stage.scene, N = this.N = stage.tier === 'low' ? 160 : 420;
    this.sp = Array.from({ length: N }, () => ({ l: 0, p: V(), v: V(), c: new T.Color() })); this.si = 0;
    const g = this.sg = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 12), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(N * 12), 3));
    const ix = []; for (let i = 0; i < N; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); g.setIndex(ix);
    this.sm = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, blending: T.AdditiveBlending, depthWrite: false, transparent: true, side: T.DoubleSide })); this.sm.frustumCulled = false; s.add(this.sm);
    const D = stage.tier === 'low' ? 50 : 90; this.db = {}; const mk = (n, geo, mat) => { const m = new T.InstancedMesh(geo, mat, D); m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); const z = new T.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < D; i++) m.setMatrixAt(i, z); s.add(m); this.db[n] = { m, i: 0, a: Array.from({ length: D }, () => ({ l: 0, p: V(), v: V(), q: new T.Quaternion(), ax: V(1), w: 0, s: 1 })) }; };
    this.mk = mk; mk('gear', cog(.05, 9, .014), new T.MeshStandardMaterial({ color: '#c98f45', metalness: 1, roughness: .3 })); mk('shard', new T.TetrahedronGeometry(.04), new T.MeshStandardMaterial({ color: '#c4ccd6', metalness: 1, roughness: .3 }));
    const K = this.K = stage.tier === 'low' ? 40 : 90; this.sk = Array.from({ length: K }, () => ({ l: 0, L: 1, p: V(0, -9), v: V(), s: 1 })); this.ki = 0;
    const kg = this.kg = new T.BufferGeometry(); kg.setAttribute('position', new T.BufferAttribute(new Float32Array(K * 3), 3)); kg.setAttribute('a', new T.BufferAttribute(new Float32Array(K * 3), 3)); kg.setAttribute('c', new T.BufferAttribute(new Float32Array(K * 3), 3));
    this.km = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 900 } }, vertexShader: 'attribute vec3 a;attribute vec3 c;uniform float h;varying vec3 vA;varying vec3 vC;void main(){vA=a;vC=c;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(a.y*h*1.5/-v.z,420.);}', fragmentShader: 'varying vec3 vA;varying vec3 vC;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}void main(){vec2 p=gl_PointCoord-.5;float r=length(p)*2.;float k=n(p*5.+vA.z*9.)*.6+n(p*11.+vA.z*3.)*.4;float a=smoothstep(1.,.1,r+(k-.5)*.9)*vA.x;if(a<.004)discard;gl_FragColor=vec4(vC*(.6+.7*k),a);}' });
    const k = new T.Points(kg, this.km); k.frustumCulled = false; k.renderOrder = 5; s.add(k);
    this.rg = Array.from({ length: 4 }, () => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { k: { value: 1 }, c: { value: new T.Color() } }, vertexShader: 'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 p;uniform float k;uniform vec3 c;void main(){float r=length(p),e=1.-pow(1.-k,3.);float a=smoothstep(.16*(1.-k)+.01,0.,abs(r-e*.92))*(1.-k);gl_FragColor=vec4(c*a*2.4,1.);}' })); m.rotation.x = -Math.PI / 2; m.position.y = .02; m.visible = false; s.add(m); return { m, t: 1 }; }); this.ri = 0;
    this.trails = [];
  }
  sparks(p, n, col, pow = 1, dir) { for (let i = 0; i < n; i++) { const q = this.sp[this.si = (this.si + 1) % this.N]; q.l = q.L = .25 + Math.random() * .5; q.p.copy(p); q.v.set(R(), R() + .35, R()).normalize().multiplyScalar((1 + Math.random() * 4.5) * pow); if (dir) q.v.addScaledVector(dir, 1.6 * pow); q.c.set(col).multiplyScalar(3 + Math.random() * 6); } }
  debris(p, n, kind = 'shard', pow = 1) { if (!this.db[kind]) { const [geo, color, metalness, roughness, glow] = DEBRIS[kind]; this.mk(kind, geo(), new T.MeshStandardMaterial({ color, metalness, roughness, emissive: color, emissiveIntensity: glow || 0 })); } const d = this.db[kind]; for (let i = 0; i < n; i++) { const q = d.a[d.i = (d.i + 1) % d.a.length]; q.l = 1.6 + Math.random(); q.p.copy(p).add(V(R() * .2, R() * .2, R() * .2)); q.v.set(R() * 3.4, 1 + Math.random() * 2.6, R() * 3.4).multiplyScalar(pow); q.ax.set(R(), R(), R()).normalize(); q.w = 8 + Math.random() * 18; q.s = .5 + Math.random() * 1.1; } }
  smoke(p, n, col = '#cfc4b4', size = .4, pow = 1, a = .32) { for (let i = 0; i < n; i++) { const q = this.sk[this.ki = (this.ki + 1) % this.K]; q.l = q.L = .8 + Math.random() * 1; q.p.copy(p).add(V(R() * .15, R() * .1, R() * .15)); q.v.set(R() * 1.6, .3 + Math.random() * .8, R() * 1.6).multiplyScalar(pow); q.s = size * (.6 + Math.random() * .8); q.c = new T.Color(col); q.a = a; q.z = Math.random(); } }
  // Sends one thrown or fired object along a line; run is the game clock, so slow motion applies.
  shoot(kind, from, to, d, run, col) {
    const [geo, color, metalness, glow] = SHOTS[kind]; this.sg_ ||= {}; const c = this.sg_[kind] ||= [geo(), new T.MeshStandardMaterial({ color, metalness, roughness: .3, emissive: color, emissiveIntensity: glow })];
    const m = new T.Mesh(c[0], c[1]), dir = to.clone().sub(from).normalize(); m.castShadow = true; this.st.scene.add(m); m.quaternion.setFromUnitVectors(V(0, 1, 0), dir); (this.live ||= new Set()).add(m);
    run(d, k => { m.position.lerpVectors(from, to, k); if (kind === 'star') { m.rotation.set(Math.PI / 2, 0, k * 14); } this.sparks(m.position, 1, col, .12); if (k >= 1) this.unshoot(m); });
  }
  unshoot(m) { this.st.scene.remove(m); this.live.delete(m); }
  ring(p, col, size = 2) { const r = this.rg[this.ri = (this.ri + 1) % 4]; r.t = 0; r.m.position.set(p.x, .02, p.z); r.m.scale.set(size * 2, size * 2, 1); r.m.material.uniforms.c.value.set(col); r.m.visible = true; }
  light(p, col, i) { const l = this.st.fxLight; l.position.copy(p); l.color.set(col); l.intensity = i * .4; }
  trail(actor, col) {
    const n = 18, g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 6), 3)); const a = new Float32Array(n * 2), ix = []; for (let i = 0; i < n; i++) { a[i * 2] = 1 - i / (n - 1); a[i * 2 + 1] = -(1 - i / (n - 1)); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); } g.setAttribute('a', new T.BufferAttribute(a, 1)); g.setIndex(ix);
    const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color(col) }, k: { value: 0 } }, vertexShader: 'attribute float a;varying float v;varying float e;void main(){v=abs(a);e=a>0.?1.:0.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v;varying float e;uniform float k;uniform vec3 c;void main(){gl_FragColor=vec4(c*v*v*e*e*k,1.);}' })); m.frustumCulled = false; this.st.scene.add(m);
    const t = { actor, m, n, h: [], on: 0, hand: 'R' }; this.trails.push(t); return t;
  }
  dropTrail(t) { for (const m of [...this.live || []]) this.unshoot(m); this.st.scene.remove(t.m); t.m.geometry.dispose(); t.m.material.dispose(); this.trails = this.trails.filter(x => x !== t); }
  update(dt) {
    if (dt <= 0) return; const cam = this.st.cam.position, P = this.sg.attributes.position.array, C = this.sg.attributes.color.array, w = V(), d = V();
    this.sp.forEach((q, i) => { const o = i * 12; if (q.l <= 0) { if (P[o + 1] !== -50) for (let k = 0; k < 4; k++) P.set([0, -50, 0], o + k * 3); return; } q.l -= dt; q.v.y -= 7 * dt; q.v.multiplyScalar(1 - 1.4 * dt); q.p.addScaledVector(q.v, dt); if (q.p.y < .01 && q.v.y < 0) { q.p.y = .01; q.v.y *= -.45; }
      d.copy(q.v).multiplyScalar(.032); w.subVectors(cam, q.p).cross(q.v).normalize().multiplyScalar(.0065); const k = Math.max(q.l / q.L, 0);
      for (let e = 0; e < 4; e++) { const s = e & 1 ? 1 : -1, b = e < 2 ? 0 : 1; P[o + e * 3] = q.p.x + w.x * s - d.x * b; P[o + e * 3 + 1] = q.p.y + w.y * s - d.y * b; P[o + e * 3 + 2] = q.p.z + w.z * s - d.z * b; const f = k * (b ? .15 : 1); C[o + e * 3] = q.c.r * f; C[o + e * 3 + 1] = q.c.g * f * (.4 + .6 * k); C[o + e * 3 + 2] = q.c.b * f * k; } });
    this.sg.attributes.position.needsUpdate = this.sg.attributes.color.needsUpdate = true;
    const m = new T.Matrix4(), r = new T.Quaternion(), s = V();
    for (const n in this.db) { const b = this.db[n]; let dirty = false; b.a.forEach((q, i) => { if (q.l <= 0) return; dirty = true; q.l -= dt; q.v.y -= 9 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < .02) { q.p.y = .02; q.v.y *= -.38; q.v.x *= .7; q.v.z *= .7; q.w *= .6; } q.q.premultiply(r.setFromAxisAngle(q.ax, q.w * dt)); s.setScalar(q.l <= 0 ? 0 : q.s * Math.min(1, q.l * 2.5)); b.m.setMatrixAt(i, m.compose(q.p, q.q, s)); }); if (dirty) b.m.instanceMatrix.needsUpdate = true; }
    const kp = this.kg.attributes.position.array, ka = this.kg.attributes.a.array, kc = this.kg.attributes.c.array; this.km.uniforms.h.value = this.st.H;
    this.sk.forEach((q, i) => { if (q.l > 0) { q.l -= dt; q.v.multiplyScalar(1 - 1.8 * dt); q.v.y += .25 * dt; q.p.addScaledVector(q.v, dt); } const k = Math.max(q.l / q.L, 0); kp.set([q.p.x, q.p.y, q.p.z], i * 3); ka.set([k * Math.min(1, (1 - k) * 8) * (q.a || 0), q.s * (1.5 - k * .9), q.z || 0], i * 3); if (q.c) kc.set([q.c.r, q.c.g, q.c.b], i * 3); }); for (const a of ['position', 'a', 'c']) this.kg.attributes[a].needsUpdate = true;
    for (const q of this.rg) if (q.t < 1) { q.t += dt * 1.9; q.m.material.uniforms.k.value = Math.min(q.t, 1); if (q.t >= 1) q.m.visible = false; }
    for (const t of this.trails) { const k = t.m.material.uniforms.k; k.value += ((t.on ? 1.1 : 0) - k.value) * Math.min(1, dt * (t.on ? 30 : 9)); const L = t.hand === 'L', a = t.actor.point(t.hand, 1), b = t.actor.point(t.hand, L && t.actor.spec.shield ? .5 : .35); t.h.unshift([a, b]); if (t.h.length > t.n) t.h.pop(); const p = t.m.geometry.attributes.position; for (let i = 0; i < t.n; i++) { const h = t.h[Math.min(i, t.h.length - 1)]; p.setXYZ(i * 2, h[0].x, h[0].y, h[0].z); p.setXYZ(i * 2 + 1, h[1].x, h[1].y, h[1].z); } p.needsUpdate = true; }
  }
}

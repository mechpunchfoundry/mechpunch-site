// Renderer, room, board, lights and the post chain.
import * as T from 'three';
import { cyl, ball, turned, lathe, box, ring } from './rig.js';
const V = (x, y, z) => new T.Vector3(x, y, z);
const NOISE = `
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`;
const FSV = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const TIERS = { // render scale cap, dof taps, msaa, shadow map, reflection size, room cube
  high: { dpr: 1.5, taps: 44, msaa: 4, shadow: 2048, refl: .6, cube: 512 },
  medium: { dpr: 1.1, taps: 22, msaa: 2, shadow: 1536, refl: .4, cube: 384 },
  low: { dpr: 1, taps: 20, msaa: 2, shadow: 1024, refl: 0, cube: 256 },
};

export class Stage {
  constructor(canvas, tier) {
        const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    if (!TIERS[tier]) { // unknown: discrete GPUs get everything, integrated ones the middle tier
      const x = r.getContext(), e = x.getExtension('WEBGL_debug_renderer_info'), n = e ? x.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; tier = /nvidia|geforce|rtx|radeon rx|apple m\d|arc/i.test(n) ? 'high' : 'medium'; }
    this.tier = tier; this.cfg = TIERS[tier]; this.frame = 0;
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.NoToneMapping; r.outputColorSpace = T.LinearSRGBColorSpace;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(36, 1, .1, 300); this.scale = 1; this.time = 0;
    this.fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fsMesh = new T.Mesh(new T.PlaneGeometry(2, 2)); this.fsMesh.frustumCulled = false; this.fsScene = new T.Scene(); this.fsScene.add(this.fsMesh);
    this.focus = { dist: 10, aperture: .3 }; this.flash = 0; this.fade = 0; this.trauma = 0;
  }
  pass(mat, target) { this.fsMesh.material = mat; this.r.setRenderTarget(target); this.r.render(this.fsScene, this.fsCam); }
  bake(w, h, body) {
    const t = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, wrapS: T.MirroredRepeatWrapping, wrapT: T.MirroredRepeatWrapping, depthBuffer: false });
    const m = new T.ShaderMaterial({ vertexShader: FSV, fragmentShader: `varying vec2 vUv;${NOISE}\nvoid main(){${body}}` });
    this.pass(m, t); this.r.setRenderTarget(null); t.texture.anisotropy = this.tier === 'low' ? 4 : 8; m.dispose(); return t.texture;
  }
  async build(progress) {
    this.wood = this.bake(1024, 1024, `vec2 p=vUv*vec2(3.,18.);float w=fbm(vec2(p.x*.7,p.y*.5)+3.);float g=fbm(vec2(p.x*1.5+w*2.,p.y*6.));float rr=.5+.5*sin((p.y+w*7.)*3.);
      vec3 c=mix(vec3(.075,.028,.013),vec3(.3,.125,.052),g*.75+rr*.3);c*=.75+.5*n2(vec2(vUv.x*30.,vUv.y*900.));gl_FragColor=vec4(c,.32+.25*g);`);
    this.marble = this.bake(this.tier === 'low' ? 1024 : 2048, this.tier === 'low' ? 1024 : 2048, `vec2 b=vUv*8.;vec2 id=floor(b),f=fract(b);float dark=mod(id.x+id.y,2.)<.5?1.:0.;
      float sd=h2(id+7.)*40.;float an=h2(id)*6.28;vec2 p=mat2(cos(an),sin(an),-sin(an),cos(an))*(f-.5)*2.+sd;
      vec2 q=vec2(fbm(p*1.3),fbm(p*1.3+5.2));float n=fbm(p*1.6+q*2.6);
      float v=pow(1.-abs(2.*fbm(p*1.1+q*1.7+9.)-1.),14.);float v2=pow(1.-abs(2.*fbm(p*2.7+q*2.+2.)-1.),18.);
      vec3 li=mix(vec3(.62,.53,.41),vec3(.86,.79,.67),smoothstep(.2,.75,n));li=mix(li,vec3(.36,.25,.17),v*.55+v2*.22);
      vec3 dk=mix(vec3(.008,.026,.022),vec3(.03,.085,.066),smoothstep(.25,.8,n));dk=mix(dk,vec3(.36,.44,.36),v*.42+v2*.16);
      vec3 c=mix(li,dk,dark);float ro=.17+.12*n;
      vec2 e=min(f,1.-f);float ed=min(e.x,e.y);float inlay=1.-smoothstep(.012,.017,ed);float groove=smoothstep(.017,.034,ed);c*=mix(.45,1.,groove);
      c=mix(c,vec3(.78,.5,.2)*(.75+.4*n2(vUv*900.)),inlay);gl_FragColor=vec4(c,mix(ro,.9,inlay));`);
    progress(.15); await tick();
    this.room(); progress(.45); await tick();
    this.board(); this.lights(); this.props(); this.dust(); this.post(); progress(.6); await tick(); this.resize();
  }
  /* The room is modelled in full, rendered once to an HDR cube, then blurred through a disc
     aperture. The result lights the pieces and is projected back on the walls behind them. */
  room() {
    const s = new T.Scene(), W = 44, H = 36, F = -14, S = (c, r = .8, m = 0, e) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...(e ? { emissive: e[0], emissiveIntensity: e[1] } : {}) });
    const add = (g, m, x, y, z, ry = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; s.add(o); return o; };
    const bx = (x, y, z) => new T.BoxGeometry(x, y, z), glow = (c, i) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i) });
    const panel = S('#3a1d12', .55), panel2 = S('#4d2817', .5), plaster = S('#25382f', .95), gold = S('#c08a3a', .35, .8);
    const fl = S('#ffffff', .35); fl.map = this.wood; const fg = new T.PlaneGeometry(2 * W, 2 * W); fg.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 6; }); add(fg, fl, 0, F, 0).rotation.x = -Math.PI / 2;
    add(new T.PlaneGeometry(2 * W, 2 * W), S('#2a1a12', .9), 0, F + H + 14, 0).rotation.x = Math.PI / 2;
    const rug = add(new T.CircleGeometry(27, 48), S('#4c1220', .95), 0, F + .1, 0); rug.rotation.x = -Math.PI / 2; const rg2 = add(new T.RingGeometry(22, 24, 48), S('#b58342', .95), 0, F + .15, 0); rg2.rotation.x = -Math.PI / 2;
    const rnd = (() => { let a = 11; return () => (a = a * 16807 % 2147483647) / 2147483647; })();
    const books = ['#7a2a1e', '#23483e', '#b58a4a', '#2d3560', '#5b1a2c', '#8a5a2c', '#d2b98a', '#39543a', '#73321a'].map(c => S(c, .7));
    const wall = side => { // builds one wall in its own frame: x across, z = 0 at the plaster, +z into the room
      const g = new T.Group(), a = (ge, m, x, y, z) => { const o = new T.Mesh(ge, m); o.position.set(x, y, z); g.add(o); return o; };
      a(bx(2 * W, H + 14, 1), plaster, 0, F + H / 2 + 7, -.5); a(bx(2 * W, 9, .6), panel, 0, F + 4.5, .2); a(bx(2 * W, .7, 1.1), panel2, 0, F + 9.2, .3);
      for (let i = -9; i <= 9; i++) a(bx(3.4, 6, .3), panel2, i * 4.6, F + 4.7, .6);
      const shelf = (x, w, h) => {
        a(bx(w, h, 3), panel, x, F + h / 2, 1.4); const n = Math.floor(h / 4.4);
        for (let r = 0; r < n; r++) { const y = F + 1 + r * 4.3; a(bx(w - 1, 3.7, .4), S('#120905'), x, y + 1.9, 2.95); let u = x - w / 2 + .8; while (u < x + w / 2 - 1.1) { const t = .35 + rnd() * .5, hh = 2.3 + rnd() * 1.2; if (rnd() > .07) a(bx(t, hh, 1), books[rnd() * books.length | 0], u + t / 2, y + hh / 2, 3.1); u += t + .04; } a(bx(w, .35, 1.6), panel2, x, y - .15, 3); }
        a(bx(w + 1, 1, 4), panel2, x, F + h, 1.4);
      };
      const sconce = (x, y) => { a(ball(.75), glow('#ffb765', 26), x, y, 2.2); a(cyl(.2, .5, 1.6), gold, x, y - 1.4, 2); const l = new T.PointLight('#ff9a4a', 420, 40); l.position.set(x, y, 4); g.add(l); };
      const lamp = x => { a(cyl(.25, .25, 9), gold, x, F + 9, 7); a(cyl(2.6, 2.6, .6), panel2, x, F + 5, 7); a(cyl(.3, .3, 5), panel2, x, F + 2.5, 7); a(cyl(1.3, 2.4, 2.8), glow('#ff9d4d', 5), x, F + 13.5, 7); const l = new T.PointLight('#ffa050', 700, 50); l.position.set(x, F + 13, 9); g.add(l); };
      const chair = (x, ry) => { const c = new T.Group(), m = S('#6b1b22', .45), p = (ge, xx, yy, zz) => { const o = new T.Mesh(ge, m); o.position.set(xx, yy, zz); c.add(o); }; p(bx(7, 3, 6), 0, 3, 0); p(bx(7, 8.5, 1.8), 0, 7, -2.8); p(bx(1.6, 5, 6), -3.6, 4, 0); p(bx(1.6, 5, 6), 3.6, 4, 0); p(cyl(.9, .9, 6), -3.6, 6.6, 0); c.position.set(x, F, 14); c.rotation.y = ry; g.add(c); };
      const win = x => { const pane = glow('#4a78c8', 1.5); a(bx(8.6, 24, .5), pane, x, F + 15, .3); for (let i = 0; i < 9; i++) a(ball(.32, 8, 6), glow(i % 3 ? '#ffd79a' : '#ff9a5a', 16), x - 3.7 + rnd() * 7.4, F + 4 + rnd() * 9, .8); for (const k of [-4.4, 0, 4.4]) a(bx(.5, 24, 1), panel, x + k, F + 15, .8); for (let k = 0; k < 6; k++) a(bx(9, .4, 1), panel, x, F + 3 + k * 4.8, .8); a(bx(11, 1.4, 2), panel2, x, F + 27.6, 1); for (const k of [-1, 1]) a(lathe([[1.3, 0], [1.5, 6], [1, 13], [1.6, 25]], 12), S('#7a1f27', .85), x + k * 6, F + 1.5, 1.8); const l = new T.PointLight('#5f8fe8', 1000, 60); l.position.set(x, F + 15, 6); g.add(l); };
      const art = (x, y, w, h, c) => { a(bx(w + 1.2, h + 1.2, .6), gold, x, y, .4); a(bx(w, h, .3), S(c, .6), x, y, .7); a(ball(w * .22), S('#c99b6d', .7), x, y + h * .12, .4); a(cyl(w * .1, w * .36, h * .45), S('#2a1512', .7), x, y - h * .22, .4); };
      if (side === 'fire') {
        a(bx(17, 14, 4), S('#8d8174', .7), 0, F + 7, 1.6); a(bx(10.5, 9.5, 4.2), S('#0a0504', 1), 0, F + 4.9, 1.7); a(bx(20, 1.3, 6), S('#a3968a', .5), 0, F + 14.4, 2);
        for (let i = 0; i < 26; i++) { const h = 1.2 + rnd() * 4 * (1 - Math.abs(i - 13) / 15); a(new T.ConeGeometry(.75, h, 8), glow(i % 3 ? '#ff6a16' : '#ffb040', 13), (i - 13) * .33, F + 1.4 + h / 2, 3.9 + rnd() * .3); }
        a(bx(9, .9, 1), S('#1a0b06', 1), 0, F + 1, 4); const l = new T.PointLight('#ff6a1e', 2600, 60); l.position.set(0, F + 4, 9); g.add(l);
        for (const x of [-8, -6.4, 6.2, 8]) { a(cyl(.28, .28, 2.4), S('#e8dcc0'), x, F + 16.2, 2.6); a(ball(.4), glow('#ffcf8a', 34), x, F + 18, 2.6); }
        art(0, F + 24, 9, 12, '#3b2a22'); shelf(-20, 15, 26); shelf(20, 15, 26); shelf(-36, 14, 26); shelf(36, 14, 26); sconce(-11, F + 20); sconce(11, F + 20); chair(-15, .7); chair(15, -.7); lamp(-25); lamp(26);
      } else if (side === 'windows') { win(-26); win(-9); win(9); win(26); lamp(-17.5); lamp(17.5); chair(0, Math.PI); sconce(-36, F + 18); sconce(36, F + 18); }
      else if (side === 'books') { for (const x of [-34, -17, 17, 34]) shelf(x, 15, 27); art(0, F + 18, 10, 13, '#243040'); sconce(-7.8, F + 19); sconce(7.8, F + 19); lamp(-9); lamp(25); chair(9, -.4); a(ball(3.4), S('#3d6a72', .4), 0, F + 7, 8); a(ring(3.9, .25), gold, 0, F + 7, 8); a(cyl(.5, 2.2, 4), panel2, 0, F + 2, 8); }
      else { win(-14); win(14); art(0, F + 19, 9, 12, '#402a1d'); shelf(-32, 15, 26); shelf(32, 15, 26); sconce(-7, F + 18); sconce(7, F + 18); lamp(-23); lamp(23); a(bx(12, 6, 5), panel2, 0, F + 3, 3); a(ball(.8), glow('#ffc070', 22), 3, F + 8.4, 4); a(ball(.8), glow('#ffc070', 22), -3, F + 8.4, 4); }
      return g;
    };
    const w = [['fire', 0, 0, -W, 0], ['windows', W, 0, 0, -Math.PI / 2], ['books', -W, 0, 0, Math.PI / 2], ['door', 0, 0, W, Math.PI]];
    for (const [n, x, y, z, ry] of w) { const g = wall(n); g.position.set(x, y, z); g.rotation.y = ry; s.add(g); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; add(ball(.7), glow('#ffc887', 30), Math.cos(a) * 9, F + 33, Math.sin(a) * 9); } s.add(new T.HemisphereLight('#6a5a4c', '#2a1408', 1.1));
    const N = this.cfg.cube * 2, opt = { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter };
    const rt = new T.WebGLCubeRenderTarget(N, opt), cc = new T.CubeCamera(.5, 200, rt); cc.position.set(0, 3, 0); cc.update(this.r, s);
    const out = new T.WebGLCubeRenderTarget(this.cfg.cube, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    const bs = new T.Scene(), bm = new T.ShaderMaterial({ side: T.BackSide, uniforms: { t: { value: rt.texture }, sat: { value: .55 } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform samplerCube t;uniform float sat;void main(){vec3 n=normalize(d),u=normalize(abs(n.y)<.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))),v=cross(n,u);vec3 c=vec3(0.);float w=0.;
        for(int i=0;i<180;i++){float f=float(i),r=sqrt((f+.5)/180.),a=f*2.399963;vec3 s=min(textureLod(t,n+(u*cos(a)+v*sin(a))*r*.036,1.).rgb,vec3(60.));float k=.8+.45*smoothstep(.72,1.,r);c+=s*k;w+=k;}c/=w;c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,sat);gl_FragColor=vec4(c,1.);}` });
    bs.add(new T.Mesh(ball(10, 48, 32), bm)); const c2 = new T.CubeCamera(.5, 50, out); c2.update(this.r, bs);
    const pm = new T.PMREMGenerator(this.r); this.env = pm.fromCubemap(out.texture).texture; pm.dispose(); bm.uniforms.sat.value = .74; c2.update(this.r, bs); // paler light on the pieces, full colour on the walls
    this.scene.environment = this.env; this.scene.environmentIntensity = .85;
    this.roomBox = new T.Mesh(new T.BoxGeometry(2 * W, H + 14, 2 * W), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { t: { value: out.texture }, k: { value: .62 } }, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: 'varying vec3 w;uniform samplerCube t;uniform float k;void main(){gl_FragColor=vec4(textureCube(t,w-vec3(0,3,0)).rgb*k,1.);}' }));
    this.roomBox.position.y = F + (H + 14) / 2; this.roomBox.renderOrder = -10; this.scene.add(this.roomBox);
    s.traverse(o => { o.geometry?.dispose(); }); rt.dispose();
  }
  std(o) { return new T.MeshStandardMaterial(o); }
  woodMat(tint = '#ffffff') {
    const m = this.std({ map: this.wood, color: tint, roughness: .34 }); return m; // baked textures cannot be cloned, so tiling is done in the uvs
  }
  board() {
    const g = this.below = new T.Group(); this.scene.add(g);
    this.reflRT = this.cfg.refl ? new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, generateMipmaps: false }) : null;
    this.mirror = new T.PerspectiveCamera();
    const u = this.boardU = { tRef: { value: this.reflRT?.texture || null }, uRes: { value: new T.Vector2(1, 1) } };
    const m = this.std({ map: this.marble, roughness: 1 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tRef;uniform vec2 uRes;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sampledDiffuseColor.a; float brass=smoothstep(.6,.8,roughnessFactor); roughnessFactor=mix(roughnessFactor,.28,brass);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=brass;')
        .replace('#include <map_fragment>', 'vec4 sampledDiffuseColor=texture2D(map,vMapUv); diffuseColor.rgb*=sampledDiffuseColor.rgb;')
        .replace('#include <opaque_fragment>', this.reflRT ? `vec2 ru=gl_FragCoord.xy/uRes; ru.x=1.-ru.x; vec4 rc=vec4(0.); for(int i=0;i<8;i++){float a=float(i)*2.4,r=.0009+.0028*sqrt(float(i)/8.);rc+=texture2D(tRef,ru+vec2(cos(a),sin(a))*r*vec2(1.,1.5));} rc/=8.;
          float fz=.16+.6*pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.5); outgoingLight=mix(outgoingLight,outgoingLight*.72+rc.rgb*fz,rc.a);\n#include <opaque_fragment>` : '#include <opaque_fragment>');
    };
    const top = new T.Mesh(new T.PlaneGeometry(8, 8), m); top.rotation.x = -Math.PI / 2; top.receiveShadow = true; this.scene.add(top); this.top = top;
    /* moulded frame, mitred at the corners */
    const prof = [[4, .0], [4.0, .035], [4.03, .05], [4.12, .05], [4.15, .03], [4.18, .03], [4.62, .03], [4.66, .045], [4.72, .05], [4.78, .02], [4.8, -.03], [4.78, -.08], [4.86, -.12], [4.96, -.2], [4.99, -.28], [4.95, -.34], [5.05, -.38], [5.12, -.44], [5.12, -.56]];
    const sm = new T.SplineCurve(prof.map(p => new T.Vector2(...p))).getPoints(90), P = [], N = [], U = [], I = []; let n = 0;
    for (let k = 0; k < 4; k++) {
      const c = Math.cos(k * Math.PI / 2), s = Math.sin(k * Math.PI / 2);
      sm.forEach((p, i) => { const a = sm[Math.max(i - 1, 0)], b = sm[Math.min(i + 1, sm.length - 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy); for (const e of [-1, 1]) { const x = p.x * e, z = p.x; P.push(x * c + z * s, p.y, -x * s + z * c); const nz = -dy / l, ny = dx / l; N.push(nz * s, ny, nz * c); U.push(x * .11 + k * .3, i / 90 * .22 + k * .27); } if (i) { const q = n + i * 2; I.push(q - 2, q, q - 1, q - 1, q, q + 1); } }); n += sm.length * 2;
    }
    const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.Float32BufferAttribute(P, 3)); fg.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); fg.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); fg.setIndex(I);
    const fm = this.woodMat('#f0cfb8'); fm.side = T.DoubleSide; const frame = new T.Mesh(fg, fm); frame.castShadow = frame.receiveShadow = true; g.add(frame);
    const brass = this.std({ color: '#c8913f', metalness: 1, roughness: .27 }); this.brass = brass;
    const put = (geo, mat, x, y, z, ry = 0) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    for (const e of [1, -1]) for (const h of [0, 1]) { const o = put(new T.BoxGeometry(8.36, .012, .018), brass, h ? e * 4.17 : 0, .035, h ? 0 : e * 4.17, h ? Math.PI / 2 : 0); const o2 = put(new T.BoxGeometry(9.3, .012, .018), brass, h ? e * 4.63 : 0, .035, h ? 0 : e * 4.63, h ? Math.PI / 2 : 0); o.castShadow = o2.castShadow = false; }
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      put(turned([[.24, .02], [.24, .05], [.2, .075], [.17, .075], [.15, .06], [.11, .06], [.09, .1], [.04, .125], [0, .13]], 28), brass, x * 4.4, .02, z * 4.4);
      for (let i = 0; i < 8; i++) put(ball(.02, 8, 6), brass, x * 4.4 + Math.cos(i * .785) * .185, .1, z * 4.4 + Math.sin(i * .785) * .185);
      put(lathe([[.3, 0], [.34, -.05], [.22, -.12], [.3, -.2], [.2, -.24]], 24), brass, x * 4.9, -.36, z * 4.9);
    }
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.font = '600 76px Georgia,serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; [...'abcdefgh12345678'].forEach((c, i) => x.fillText(c, 32 + i * 64, 68));
    const ct = new T.CanvasTexture(cv); ct.anisotropy = 8; const lm = this.std({ color: '#f0c885', metalness: .35, roughness: .4, alphaMap: ct, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    for (let i = 0; i < 16; i++) for (const e of [1, -1]) { const p = new T.PlaneGeometry(.2, .4), uv = p.attributes.uv; for (let k = 0; k < 4; k++) uv.setX(k, (i + uv.getX(k)) / 16); const o = new T.Mesh(p, lm); o.rotation.set(-Math.PI / 2, 0, e > 0 ? 0 : Math.PI); i < 8 ? o.position.set(i - 3.5, .036, e * 4.4) : o.position.set(-e * 4.4, .036, 3.5 - (i - 8)); g.add(o); }
    /* table */
    const tm = this.woodMat('#b8917a'); tm.roughness = .28; const tt = put(turned([[0, 0], [9.2, 0], [9.45, -.03], [9.55, -.12], [9.5, -.24], [9.3, -.32], [9.4, -.42], [9.2, -.6], [8.6, -.7], [0, -.7]], 96), tm, 0, -.56, 0);
    const uv = tt.geometry.attributes.uv, tp = tt.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, tp.getX(i) * .1, tp.getZ(i) * .1 + tp.getY(i) * .2);
    put(new T.TorusGeometry(8.85, .02, 6, 128), brass, 0, -.56, 0).rotation.x = Math.PI / 2;
    /* square markers */
    const mk = (body) => new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new T.Color() }, k: { value: 1 }, time: { value: 0 } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 vUv;uniform vec3 c;uniform float k,time;void main(){vec2 p=vUv;float r=length(p),b=max(abs(p.x),abs(p.y)),a=0.;${body} gl_FragColor=vec4(c*k,clamp(a,0.,1.));}` });
    this.mk = { dot: mk('a=1.-smoothstep(.2,.27,r);a=max(a*.95,(1.-smoothstep(.93,.98,b))*(.4+.5*smoothstep(.78,.93,b)));'), take: mk('a=(1.-smoothstep(.04,.08,abs(r-.86)))*.95+(1.-smoothstep(.9,1.,b))*.22;'), sel: mk('a=(1.-smoothstep(.93,.98,b))*(smoothstep(.7,.95,b)*.75+.3);'), last: mk('a=(1.-smoothstep(.95,.98,b))*(smoothstep(.75,1.,b)*.35+.22);') };
    this.markers = []; this.mg = new T.PlaneGeometry(1, 1);
  }
  mark(list) { // [{sq:[x,z], kind, color}]
    this.markers.forEach(m => { this.scene.remove(m); m.material.dispose(); });
    this.markers = list.map(({ x, z, kind, color }) => { const mt = this.mk[kind].clone(); mt.uniforms.c.value.set(color).multiplyScalar(kind === 'last' ? .8 : 1.35); const m = new T.Mesh(this.mg, mt); m.rotation.x = -Math.PI / 2; m.position.set(x, .012, z); this.scene.add(m); return m; });
  }
  lights() {
    const k = this.key = new T.SpotLight('#ffe9cf', 1500, 40, .56, .55, 2); k.position.set(-8, 14.5, 5.5); k.target.position.set(.3, 0, 0); k.castShadow = true; k.shadow.mapSize.setScalar(this.cfg.shadow); k.shadow.camera.near = 7; k.shadow.camera.far = 28; k.shadow.bias = -.0004; k.shadow.normalBias = .02; k.shadow.radius = 4; this.scene.add(k, k.target);
    const rim = this.rim = new T.DirectionalLight('#7fa8ff', 1.5); rim.position.set(9, 6, -3); this.scene.add(rim);
    const fill = this.fill = new T.DirectionalLight('#fff0e0', .9); this.scene.add(fill); // travels with the camera
    const fire = this.fire = new T.DirectionalLight('#ff7a30', 1.1); fire.position.set(-2, 2.6, -10); this.scene.add(fire);
    this.fxLight = new T.PointLight('#ffb060', 0, 7, 1.6); this.scene.add(this.fxLight);
  }
  props() {
    const g = this.below, brass = this.brass, put = (geo, mat, x, y, z, ry = 0, rx = 0) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const wax = this.std({ color: '#f0e2c4', roughness: .5, emissive: '#ff9040', emissiveIntensity: .12 }), Y = -.56; this.flames = [];
    const flameM = this.flameM = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: `varying vec2 vUv;varying float s;void main(){vUv=uv;s=modelMatrix[3].x*3.+modelMatrix[3].z;vec4 c=modelViewMatrix*vec4(0,0,0,1);c.xy+=position.xy*vec2(.34,.56);gl_Position=projectionMatrix*c;}`,
      fragmentShader: `varying vec2 vUv;varying float s;uniform float t;void main(){vec2 p=vUv*2.-1.;p.x+=sin(t*7.+s+p.y*2.)*.09*(p.y+1.);float w=.27*sqrt(max(0.,(p.y+.62)))*(1.-smoothstep(-.3,.75,p.y));w=max(w,.0001);float f=(1.-smoothstep(w*.35,w,abs(p.x)))*step(-.62,p.y)*step(p.y,.72);float h=exp(-3.8*dot(p*vec2(1.,.75),p*vec2(1.,.75)))*.16;vec3 c=mix(vec3(9.,3.2,.7),vec3(12.,8.,3.4),f)*f+vec3(1.,.42,.12)*h*smoothstep(1.,.6,length(p));gl_FragColor=vec4(c*(.9+.1*sin(t*11.+s)),1.);}` });
    const candle = (x, y, z, h) => { put(cyl(.11, .12, h, 20), wax, x, y + h / 2, z); const f = new T.Mesh(new T.PlaneGeometry(1, 1), flameM); f.position.set(x, y + h + .2, z); f.frustumCulled = false; this.scene.add(f); };
    const cand = (x, z, ry) => {
      put(turned([[0, 0], [.52, 0], [.54, .05], [.44, .1], [.3, .13], [.14, .22], [.09, .34], [.17, .42], [.09, .5], [.07, 1], [.15, 1.08], [.07, 1.16], [.07, 1.5], [.14, 1.58], [0, 1.6]], 32), brass, x, Y, z);
      for (const e of [-1, 0, 1]) { const cx = x + Math.cos(ry) * e * .62, cz = z - Math.sin(ry) * e * .62, h = e ? 1.62 : 1.86; put(turned([[0, 0], [.08, 0], [.2, .06], [.21, .09], [.13, .08], [.13, .16], [0, .16]], 24), brass, cx, Y + h - .1, cz); candle(cx, Y + h, cz, e ? .62 : .8); }
      const c = new T.CatmullRomCurve3([V(-.62, 1.55, 0), V(-.5, 1.22, 0), V(-.2, 1.2, 0), V(0, 1.45, 0), V(.2, 1.2, 0), V(.5, 1.22, 0), V(.62, 1.55, 0)]); put(new T.TubeGeometry(c, 40, .035, 8), brass, x, Y, z, ry);
      const l = new T.PointLight('#ff9b45', 7, 9, 1.8); l.position.set(x, Y + 2.9, z); this.scene.add(l); this.flames.push(l);
    };
    cand(-6.6, -4.6, .6); cand(6.7, -4.4, -.6); if (this.tier !== 'low') cand(-6.9, 4.5, -.7);
    const leather = ['#5a1720', '#1d3b34', '#28305a'].map(c => this.std({ color: c, roughness: .5 })), page = this.std({ color: '#d8c8a2', roughness: .9 }); let y = Y;
    leather.forEach((m, i) => { const w = 2.1 - i * .2, d = 1.5 - i * .1, ry = .5 + i * .22, h = .34 - i * .04; put(box(w, .035, d, .01), m, 6.7, y + .02, 3.9, ry); put(box(w - .12, h, d - .1, .01), page, 6.7, y + h / 2 + .02, 3.9, ry); put(box(w, .035, d, .01), m, 6.7, y + h + .03, 3.9, ry); const sp = put(box(.05, h + .05, d, .015), m, 6.7 - Math.cos(ry) * w / 2, y + h / 2 + .02, 3.9 + Math.sin(ry) * w / 2, ry); sp.castShadow = false; y += h + .06; });
    put(turned([[0, 0], [.34, 0], [.35, .04], [.12, .1], [.07, .3], [.12, .42], [.07, .5], [.3, .66], [.38, .9], [.4, 1.25], [.375, 1.25], [.35, .92], [.2, .72], [0, .7]], 36), this.std({ color: '#cfd3d8', metalness: 1, roughness: .2 }), 5.6, Y, 6.3);
  }
  dust() {
    const n = this.tier === 'low' ? 90 : 220, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * 18; p[i * 3 + 1] = Math.random() * 7; p[i * 3 + 2] = (Math.random() - .5) * 18; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3));
    this.dustM = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, h: { value: 900 } }, vertexShader: 'uniform float t,h;varying float a;void main(){vec3 p=position;p.x+=sin(t*.13+position.z*3.)*.8;p.y=mod(p.y+t*.05+sin(t*.2+p.x)*.2,7.);p.z+=cos(t*.1+position.x*2.)*.8;vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(h*.022/-v.z,1.,9.);a=.5+.5*sin(t*.6+position.x*9.);}', fragmentShader: 'varying float a;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.72,.42)*smoothstep(.5,.1,r)*.34*a,1.);}' });
    const o = new T.Points(g, this.dustM); o.frustumCulled = false; this.scene.add(o);
  }
  post() {
    const f = (frag, u) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: FSV, fragmentShader: 'varying vec2 vUv;' + frag }), t = () => ({ value: null });
    this.dof = f(`uniform sampler2D tC,tD;uniform vec2 px;uniform float near,far,focus,ap,mx;
      float dep(vec2 u){float z=texture2D(tD,u).x*2.-1.;return 2.*near*far/(far+near-z*(far-near));}
      float coc(float d){return clamp(abs(d-focus)/d*ap,0.,1.)*mx;}
      void main(){float cd=dep(vUv),cs=coc(cd),rot=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 c=min(texture2D(tC,vUv).rgb,vec3(30.));float tot=1.;
        for(int i=1;i<=TAPS;i++){float f=float(i),r=sqrt(f/float(TAPS))*mx,a=f*2.399963+rot;vec2 u=vUv+vec2(cos(a),sin(a))*px*r;float sd=dep(u),ss=coc(sd);if(sd>cd)ss=min(ss,cs*2.);float m=smoothstep(r-1.2,r+1.2,ss);c+=mix(c/tot,min(texture2D(tC,u).rgb,vec3(9.)),m);tot+=1.;}
        gl_FragColor=vec4(c/tot,1.);}`, { tC: t(), tD: t(), px: { value: new T.Vector2() }, near: { value: .1 }, far: { value: 300 }, focus: { value: 10 }, ap: { value: .3 }, mx: { value: 10 } });
    this.dof.defines = { TAPS: this.cfg.taps };
    this.down = f('uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=min(texture2D(t,vUv+vec2(x,y)*px).rgb,vec3(20.))*(x==0?2.:1.)*(y==0?2.:1.);c/=16.;float l=max(c.r,max(c.g,c.b));c*=th>0.?smoothstep(th,th*2.6,l):1.;gl_FragColor=vec4(c,1.);}', { t: t(), px: { value: new T.Vector2() }, th: { value: 0 } });
    this.up = f('uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture2D(t,vUv+vec2(x,y)*px).rgb*(x==0?2.:1.)*(y==0?2.:1.);gl_FragColor=vec4(c/16.*.9,1.);}', { t: t(), px: { value: new T.Vector2() } }); this.up.blending = T.AdditiveBlending; this.up.transparent = true;
    this.fin = f(`uniform sampler2D tC,tB;uniform float t,asp,fl,fade;${NOISE}
      vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
      void main(){vec2 p=vUv-.5;vec3 c=texture2D(tC,vUv).rgb;c+=texture2D(tB,vUv).rgb*.085;c*=1.12+fl;
        float v=dot(p*vec2(min(asp,1.6)*.75,1.),p*vec2(min(asp,1.6)*.75,1.));c*=mix(1.,.28,smoothstep(.12,.62,v));
        c=aces(c*1.25);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.1);c+=vec3(-.004,.002,.008)*(1.-l);c=pow(max(c,0.),vec3(1./2.2));c+=(h2(gl_FragCoord.xy+fract(t)*61.)-.5)*.022;gl_FragColor=vec4(c*(1.-fade),1.);}`, { tC: t(), tB: t(), t: { value: 0 }, asp: { value: 1 }, fl: { value: 0 }, fade: { value: 0 } });
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.w = w; this.h = h; this.r.setSize(w, h, false);
    const d = Math.min(devicePixelRatio || 1, this.cfg.dpr) * this.scale; this.r.setPixelRatio(d); const W = Math.max(2, Math.floor(w * d)), H = Math.max(2, Math.floor(h * d));
    this.rt?.dispose(); this.rt?.depthTexture?.dispose(); this.rtD?.dispose(); this.mips?.forEach(m => m.dispose());
    const hf = { type: T.HalfFloatType, depthBuffer: false };
    this.rt = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, samples: this.cfg.msaa }); this.rt.depthTexture = new T.DepthTexture(W, H, T.UnsignedIntType); this.rtD = new T.WebGLRenderTarget(W, H, hf);
    this.mips = []; for (let i = 1; i < 7; i++) this.mips.push(new T.WebGLRenderTarget(Math.max(2, W >> i), Math.max(2, H >> i), hf));
    this.reflRT?.setSize(Math.floor(W * this.cfg.refl), Math.floor(H * this.cfg.refl)); this.boardU.uRes.value.set(W, H); this.cam.aspect = w / h; this.W = W; this.H = H; this.dustM.uniforms.h.value = H;
  }
  render(dt) {
    const r = this.r, c = this.cam; this.time += dt; const t = this.time;
    this.flameM.uniforms.t.value = this.dustM.uniforms.t.value = t; this.flames.forEach((l, i) => l.intensity = 7 + Math.sin(t * 9 + i * 2) * .6 + Math.sin(t * 23 + i) * .5); this.fire.intensity = 1.1 + Math.sin(t * 7.3) * .12 + Math.sin(t * 17) * .08;
    this.flash *= Math.exp(-dt * 9); this.trauma = Math.max(0, this.trauma - dt * 1.9); this.fxLight.intensity *= Math.exp(-dt * 11); this.markers.forEach(m => m.material.uniforms.k.value = .85 + .15 * Math.sin(t * 3.5));
    const s = this.trauma ** 2; if (s > 0) { c.position.x += Math.sin(t * 71) * .09 * s; c.position.y += Math.sin(t * 83 + 1) * .09 * s; c.rotateZ(Math.sin(t * 57) * .025 * s); }
    this.fill.intensity = .9 * (1 - Math.min(1, Math.max(0, c.position.y / c.position.length())) ** 2); this.fill.position.copy(c.position).setY(c.position.y + 3); c.updateProjectionMatrix(); c.updateMatrixWorld();
    r.shadowMap.autoUpdate = this.tier === 'high' || this.frame++ % 2 === 0;
    if (this.reflRT) {
      const m = this.mirror, f = c.getWorldDirection(V(0, 0, 0)), up = V(0, 1, 0).applyQuaternion(c.quaternion); m.position.copy(c.position); m.position.y *= -1; f.y *= -1; up.y *= -1; m.up.copy(up); m.lookAt(f.add(m.position)); m.updateMatrixWorld(); m.projectionMatrix.copy(c.projectionMatrix); m.projectionMatrixInverse.copy(c.projectionMatrixInverse);
      this.top.visible = this.below.visible = this.roomBox.visible = false; this.markers.forEach(x => x.visible = false); r.setClearColor(0, 0); r.setRenderTarget(this.reflRT); r.clear(); r.render(this.scene, m); this.top.visible = this.below.visible = this.roomBox.visible = true; this.markers.forEach(x => x.visible = true); r.shadowMap.autoUpdate = false;
    }
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, c); r.shadowMap.autoUpdate = true;
    const d = this.dof.uniforms; d.tC.value = this.rt.texture; d.tD.value = this.rt.depthTexture; d.px.value.set(1 / this.W, 1 / this.H); d.near.value = c.near; d.far.value = c.far; d.focus.value = this.focus.dist; d.ap.value = this.focus.aperture * 2.2; d.mx.value = Math.max(3, this.H * .0125); this.pass(this.dof, this.rtD);
    let src = this.rtD; this.mips.forEach((m, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.th.value = i ? 0 : .95; this.pass(this.down, m); src = m; });
    r.autoClear = false; for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; this.up.uniforms.t.value = m.texture; this.up.uniforms.px.value.set(1 / m.width, 1 / m.height); this.pass(this.up, this.mips[i - 1]); } r.autoClear = true;
    const u = this.fin.uniforms; u.tC.value = this.rtD.texture; u.tB.value = this.mips[0].texture; u.t.value = t; u.asp.value = c.aspect; u.fl.value = this.flash; u.fade.value = this.fade; this.pass(this.fin, null);
  }
}
const tick = () => new Promise(r => setTimeout(r));

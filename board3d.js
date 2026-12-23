// Dựng bàn cờ và quân cờ 3D. Vân gỗ được vẽ một lần ra ảnh nên chạy nhẹ trên điện thoại.
import * as THREE from './three.module.min.js';

export const NAMES = ['Tướng', 'Sĩ', 'Tượng', 'Mã', 'Xe', 'Pháo', 'Tốt'];
const HAN = ['帥仕相傌俥炮兵', '將士象馬車砲卒'];
const BW = 9.36, BH = 10.36, PR = .455, PH = .25;

const WOOD = `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return n3(p)*.5+n3(p*2.03)*.25+n3(p*4.1)*.125+n3(p*8.2)*.0625;}
vec3 wood(vec2 q,float seed,vec3 dark,vec3 light,float ring){ // thớ gỗ chạy dọc trục y
  vec3 p=vec3(q.x,q.y*.22,seed);float w=fb(p*vec3(1.1,1.,1.))*1.3;float r=(q.x+w)*ring;
  float g=fract(r+fb(p*3.)*.5);g=smoothstep(0.,.7,g)*(1.-smoothstep(.8,1.,g));
  float f=n3(vec3(q.x*70.,q.y*3.,seed))*.6+n3(vec3(q.x*160.,q.y*6.,seed))*.4;
  return mix(dark,light,clamp(g*.55+f*.42+.08,0.,1.))*(.86+.3*fb(p*2.+7.));}`;

export class Board3D {
  constructor(canvas) {
    const R = this.R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
    this.S = new THREE.Scene(); this.S.background = new THREE.Color(0x1a0c06);
    this.cam = new THREE.PerspectiveCamera(22, 1, 1, 160);
    this.tilt = 1; this.tiltNow = 1; this.flip = 0; this.letters = 'han'; this.tweens = []; this.pieces = new Map(); this.dirty = true; this.calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    this.still(); this.lights(); this.table();
  }
  still() { // khung vẽ ra ảnh
    this.q = { s: new THREE.Scene(), c: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), m: new THREE.Mesh(new THREE.PlaneGeometry(2, 2)) }; this.q.s.add(this.q.m);
  }
  bake(w, h, main, uniforms = {}, old, wrap = THREE.ClampToEdgeWrapping) {
    const t = old || new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, anisotropy: 8, wrapS: wrap, wrapT: wrap });
    const m = new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 u;${Object.entries(uniforms).map(([k, v]) => `uniform ${v.value.isTexture ? 'sampler2D' : 'vec3'} ${k};`).join('')}${WOOD}\nvoid main(){${main}}`, toneMapped: false, depthTest: false });
    this.q.m.material = m; const tm = this.R.toneMapping; this.R.toneMapping = THREE.NoToneMapping; this.R.setRenderTarget(t); this.R.render(this.q.s, this.q.c); this.R.setRenderTarget(null); this.R.toneMapping = tm; m.dispose(); return t;
  }
  lights() {
    const e = new THREE.Scene(), box = (w, h, d, x, y, z, c, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); e.add(m); };
    e.add(new THREE.Mesh(new THREE.BoxGeometry(30, 16, 30), new THREE.MeshBasicMaterial({ color: 0x3a2417, side: THREE.BackSide })));
    box(8, .2, 5, -5, 7.4, -6, 0xffd9a8, 8); box(.2, 6, 9, -14, 2, 0, 0xffb877, 4); box(8, 5, .2, 4, 3, -14, 0xffe2c0, 4); box(.2, 5, 8, 14, 3, 2, 0xffd0a8, 2);
    const g = new THREE.PMREMGenerator(this.R); this.S.environment = g.fromScene(e, .04).texture; this.S.environmentIntensity = .75; g.dispose();
    const k = this.key = new THREE.DirectionalLight(0xffe0b8, 2.7); this.aim(); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); Object.assign(k.shadow.camera, { left: -8.5, right: 8.5, top: 8.5, bottom: -8.5, near: 2, far: 30 }); k.shadow.bias = -.0006; k.shadow.normalBias = .02; k.shadow.radius = 4; this.S.add(k);
  }
  aim() { const f = this.flip ? -1 : 1; if (!this.key) return; this.key.position.set(-6 * f, 13, -5 * f); this.S.environmentRotation.y = this.flip ? Math.PI : 0; this.poke(); } // đèn luôn ở phía trước mặt người chơi
  table() {
    const col = h => ({ value: new THREE.Color(h) }), std = (map, rough) => new THREE.MeshStandardMaterial({ map, roughness: rough });
    const t = this.bake(1024, 1024, 'vec2 p=vec2(u.y,u.x)*vec2(5.5,5.5);float pl=floor(p.x*1.1);vec3 c=wood(p+vec2(0.,pl*13.),pl*3.+1.,A,B,3.2);float e=abs(fract(p.x*1.1)-.5);c*=mix(1.,.35,smoothstep(.485,.497,e));gl_FragColor=vec4(c,1.);', { A: col(0x2a1209), B: col(0x6b351a) }, null, THREE.MirroredRepeatWrapping);
    t.texture.repeat.set(5, 5);
    const tb = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), std(t.texture, .5)); tb.rotation.x = -Math.PI / 2; tb.position.y = -.5; tb.receiveShadow = true; this.S.add(tb);
    const side = this.bake(512, 64, 'gl_FragColor=vec4(wood(vec2(u.y*1.2,u.x*9.),4.,A,B,4.),1.);', { A: col(0x5a2a12), B: col(0x9a5a2a) }, null, THREE.RepeatWrapping);
    const fr = new THREE.Mesh(this.slab(BW, BH, .44, .09), std(side.texture, .42)); fr.position.y = -.5; fr.castShadow = fr.receiveShadow = true; this.S.add(fr);
    this.top = new THREE.Mesh(new THREE.PlaneGeometry(BW - .14, BH - .14), std(null, .46)); this.top.rotation.x = -Math.PI / 2; this.top.position.y = .001; this.top.receiveShadow = true; this.S.add(this.top);
  }
  slab(w, d, h, b) { // khối gỗ bo cạnh
    const r = .14, s = new THREE.Shape(), x = w / 2 - b, y = d / 2 - b; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: b, bevelThickness: .03, bevelSegments: 4, curveSegments: 6 }); g.rotateX(-Math.PI / 2); g.translate(0, .03, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .1, uv.getY(i) * .1); return g;
  }
  static canvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; }
  // Khắc nét: mặt khuất tối, mặt hứng sáng sáng lên
  static CARVE = 'float m=texture2D(M,u).r,q=texture2D(M,u+O.xy).r;c=mix(c,ink,m*.95);c*=1.-.55*clamp(m-q,0.,1.);c+=K*clamp(q-m,0.,1.);';
  drawBoard() {
    const W = 1440, H = Math.round(W * (BH - .14) / (BW - .14)), k = W / (BW - .14), X = i => W / 2 + (i - 4) * k, Y = j => H / 2 + (j - 4.5) * k;
    const M = Board3D.canvas(W, H, g => {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round';
      const L = (a, b, c, d) => { g.lineWidth = .036 * k; g.beginPath(); g.moveTo(X(a), Y(b)); g.lineTo(X(c), Y(d)); g.stroke(); };
      for (let j = 0; j < 10; j++) L(0, j, 8, j); for (let i = 0; i < 9; i++) if (i % 8) { L(i, 0, i, 4); L(i, 5, i, 9); } else L(i, 0, i, 9);
      L(3, 0, 5, 2); L(5, 0, 3, 2); L(3, 9, 5, 7); L(5, 9, 3, 7); g.lineWidth = .07 * k; g.strokeRect(X(0) - .12 * k, Y(0) - .12 * k, 8.24 * k, 9.24 * k);
      const mk = (i, j) => { for (const a of [-1, 1]) for (const b of [-1, 1]) { if ((i === 0 && a < 0) || (i === 8 && a > 0)) continue; g.lineWidth = .028 * k; g.beginPath(); g.moveTo(X(i + a * .09), Y(j + b * .27)); g.lineTo(X(i + a * .09), Y(j + b * .09)); g.lineTo(X(i + a * .27), Y(j + b * .09)); g.stroke(); } };
      for (const j of [2, 7]) { mk(1, j); mk(7, j); } for (const j of [3, 6]) for (let i = 0; i < 9; i += 2) mk(i, j);
      g.font = `700 ${.7 * k}px QuanCo,"Songti SC",serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const f = this.flip;
      [['楚', 1.4], ['河', 2.6], ['漢', 5.4], ['界', 6.6]].forEach(([t, x]) => { g.save(); g.translate(X(f ? 8 - x : x), Y(4.5)); if (f) g.rotate(Math.PI); g.fillText(t, 0, .02 * k); g.restore(); });
    });
    const col = h => ({ value: new THREE.Color(h) });
    this.aim(); this.tBoard = this.bake(W, H, `vec3 c=wood(u*vec2(9.2,10.2),2.6,A,B,1.5);vec3 ink=vec3(.07,.022,.01);vec3 K=vec3(.12,.08,.04);${Board3D.CARVE}gl_FragColor=vec4(c,1.);`, { A: col(0xa8692f), B: col(0xdca463), M: { value: M }, O: { value: new THREE.Vector3(-.0013, .0013, 0) } }, this.tBoard);
    this.top.material.map = this.tBoard.texture; this.top.material.needsUpdate = true; M.dispose(); this.dirty = true;
  }
  drawPieces() { // một ảnh chung 4x4: 14 mặt chữ + 2 ô gỗ cho thành quân
    const C = 360, W = C * 4, M = Board3D.canvas(W, W, g => {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, W); g.fillStyle = g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i < 14; i++) { const x = (i % 4 + .5) * C, y = ((i >> 2) + .5) * C; const han = this.letters === 'han'; g.lineWidth = C * (han ? .02 : .014); g.beginPath(); g.arc(x, y, C * (han ? .405 : .42), 0, 7); g.stroke();
        if (this.letters === 'han') { g.font = `700 ${C * .6}px QuanCo,"Songti SC",serif`; g.fillText(HAN[i / 7 | 0][i % 7], x, y + C * .015); }
        else { const t = NAMES[i % 7]; let s = C * .34; const F = z => `800 ${z}px "Be Vietnam Pro",system-ui,sans-serif`; g.font = F(s); s = Math.min(s, s * C * .775 / g.measureText(t).width); g.font = F(s); g.fillText(t, x, y + C * .02); } }
    });
    const col = h => ({ value: new THREE.Color(h) });
    this.tPiece = this.bake(W, W, `vec2 g=vec2(u.x,1.-u.y)*4.;vec2 ce=floor(g);float id=ce.y*4.+ce.x;vec2 p=fract(g)*2.-1.;bool dk=id>6.5&&id<13.5||id>14.5;
      vec3 c=wood(p*vec2(.62,1.1)+id*3.7,id*5.3,dk?C1:A,dk?C2:B,4.5);vec3 ink=dk?vec3(.95,.72,.36):vec3(.24,.004,.003);vec3 K=dk?vec3(.05,.035,.02):vec3(.16,.12,.07);${Board3D.CARVE}gl_FragColor=vec4(c,1.);`,
      { A: col(0xd39a58), B: col(0xf0c88c), C1: col(0x2a1308), C2: col(0x5e3217), M: { value: M }, O: { value: new THREE.Vector3(-.0016, .0016, 0) } }, this.tPiece);
    M.dispose(); if (!this.mat) this.mat = new THREE.MeshStandardMaterial({ map: this.tPiece.texture, roughness: .52 }); this.dirty = true;
  }
  geo(i) { // quân tròn hông phình, mặt trên mang chữ
    this.g = this.g || []; if (this.g[i]) return this.g[i];
    const prof = [[0, 0], [.385, 0], [.415, .012], [.436, .045], [PR - .004, .095], [PR, .13], [PR - .006, .17], [.434, .212], [.418, .236], [.398, PH], [0, PH]].map(a => new THREE.Vector2(...a));
    const g = new THREE.LatheGeometry(prof, 56), p = g.attributes.position, uv = g.attributes.uv, cell = (n, x, y) => [(n % 4 + x) / 4, 1 - ((n >> 2) + 1 - y) / 4], s = i < 7 ? 14 : 15;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), ring = k % prof.length; if (ring >= 9) uv.setXY(k, ...cell(i, .5 + x * 1.08, .5 - z * 1.08)); else { const a = (k / prof.length | 0) / 56; uv.setXY(k, ...cell(s, .08 + .84 * Math.abs(a * 2 - 1), .1 + y * 2.4)); } }
    return this.g[i] = g;
  }
  pos(x, y) { return new THREE.Vector3(x - 4, 0, y - 4.5); }
  async ready() { try { await Promise.all([document.fonts.load('700 100px QuanCo', '帥將楚'), document.fonts.load('800 40px "Be Vietnam Pro"', 'Tướng')]); } catch { } this.drawBoard(); this.drawPieces(); this.marks(); }
  marks() {
    const mk = (g, c, o) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, toneMapped: false, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; this.S.add(m); return m; };
    const dot = new THREE.CircleGeometry(.15, 28), ring = new THREE.RingGeometry(.47, .55, 48);
    this.dots = Array.from({ length: 20 }, () => mk(dot, 0x8c2413, .88)); this.rings = Array.from({ length: 12 }, () => mk(ring, 0xe0301a, .95));
    this.last = [mk(new THREE.RingGeometry(.3, .36, 40), 0x6b3410, .75), mk(new THREE.RingGeometry(.465, .51, 48), 0x7a2a12, .9)]; this.tip = [mk(ring, 0x0f8a6a, 1), mk(new THREE.RingGeometry(.2, .55, 48), 0x0f8a6a, .8)]; this.alarm = mk(new THREE.RingGeometry(.47, .62, 48), 0xff2a10, .95);
  }
  at(m, x, y, h = .012) { m.position.copy(this.pos(x, y)); m.position.y = h; m.visible = true; }
  show(list, caps) { // chấm nước đi được, vòng đỏ ở quân ăn được
    this.dots.forEach(d => d.visible = false); this.rings.forEach(d => d.visible = false); list.forEach(([x, y], i) => this.at(this.dots[i], x, y)); caps.forEach(([x, y], i) => this.at(this.rings[i], x, y, .02)); this.dirty = true;
  }
  mark(name, pts) { const a = name === 'alarm' ? [this.alarm] : this[name]; a.forEach((m, i) => pts && pts[i] ? this.at(m, ...pts[i], .008) : m.visible = false); this.dirty = true; }
  // Bày lại toàn bộ theo thế cờ
  sync(b, caps) { if (this.tiltNow !== this.tilt) { this.tiltNow = this.tilt; this.fit(); }
    for (const p of this.pieces.values()) this.S.remove(p); this.pieces.clear(); (this.out || []).forEach(p => this.S.remove(p)); this.out = []; this.tweens = [];
    for (let y = 0; y < 10; y++) for (let x = 0; x < 9; x++) { const v = b[(y + 3) * 16 + x + 3]; if (v) { const m = this.make(v); m.position.copy(this.pos(x, y)); this.pieces.set(y * 9 + x, m); } }
    this.nCap = [0, 0]; caps.forEach(v => { const m = this.make(v), t = this.capPos(v); m.position.copy(t); m.scale.setScalar(this.capS); this.out.push(m); }); this.poke();
  }
  make(v) { const m = new THREE.Mesh(this.geo(v < 16 ? v - 8 : v - 9), this.mat); m.castShadow = m.receiveShadow = true; m.rotation.y = this.flip ? Math.PI : 0; m.userData.v = v; this.S.add(m); return m; }
  capPos(v) { // quân bị ăn xếp trên bàn gỗ, cạnh bên vừa ăn
    const s = v < 16 ? 1 : 0, i = this.nCap[s]++, near = s === this.flip ? 1 : -1, f = this.flip ? -1 : 1; this.capS = this.wide ? .8 : .64; const w = this.wide;
    const p = w ? new THREE.Vector3(5.45 + (i / 5 | 0) * .85, -.5, near * (4.7 - (i % 5) * .85)) : new THREE.Vector3(-4.34 + (i % 15) * .62, -.5, near * 5.75);
    return new THREE.Vector3(p.x * f, p.y, p.z * f);
  }
  tween(ms, f, done) { if (this.calm) ms = 1; this.tweens.push({ t: performance.now(), ms, f, done }); this.poke(); }
  poke() { this.dirty = true; this.R.shadowMap.needsUpdate = true; }
  lift(x, y, up) { const m = this.pieces.get(y * 9 + x); if (!m) return; const a = m.position.y, b = up ? .34 : 0; this.tween(130, k => m.position.y = a + (b - a) * k); }
  move(x0, y0, x1, y1, done) {
    const m = this.pieces.get(y0 * 9 + x0), v = this.pieces.get(y1 * 9 + x1), a = m.position.clone(), b = this.pos(x1, y1), d = Math.hypot(x1 - x0, y1 - y0); this.pieces.delete(y0 * 9 + x0); this.pieces.set(y1 * 9 + x1, m);
    const hop = v ? .95 : .42; this.tween(230 + d * 32, k => { const e = k * k * (3 - 2 * k); m.position.lerpVectors(a, b, e); m.position.y = a.y * (1 - e) + Math.sin(Math.PI * k) * hop; }, () => {
      m.position.copy(b); if (v) { const s = v.position.clone(), t = this.capPos(v.userData.v), z = this.capS; this.out.push(v); this.tween(420, k => { const e = 1 - (1 - k) ** 3; v.position.lerpVectors(s, t, e); v.position.y += Math.sin(Math.PI * k) * 1.5; v.scale.setScalar(1 + (z - 1) * e); }); } done && done(); });
  }
  setTilt(v) { this.tilt = v; const a = this.tiltNow; this.tween(420, k => { const e = k * k * (3 - 2 * k); this.tiltNow = a + (v - a) * e; this.fit(); }); }
  // Vừa khít bàn cờ vào khoảng trống giữa thanh trên và thanh dưới
  fit(area) {
    if (area) this.area = area; const { W, H, l, t, r, b } = this.area, c = this.cam, f = this.flip ? -1 : 1, th = (this.wide ? .62 : .5) * this.tiltNow + .001; c.aspect = W / H; c.clearViewOffset();
    const side = this.wide ? 1.9 : .03, cz = this.wide ? .12 : 1.02, pts = []; for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [-.5, .25]) pts.push(new THREE.Vector3(x * (BW / 2 + (this.wide && x * f > 0 ? side : .03)), y, z * (BH / 2 + cz)));
    const dir = new THREE.Vector3(0, Math.cos(th), Math.sin(th) * f), up = new THREE.Vector3(0, 0, -f), box = D => { c.position.copy(dir).multiplyScalar(D); c.up.copy(up); c.lookAt(0, 0, 0); c.updateProjectionMatrix(); c.updateMatrixWorld(); let a = [1e9, 1e9, -1e9, -1e9]; for (const p of pts) { const q = p.clone().project(c), x = (q.x + 1) / 2 * W, y = (1 - q.y) / 2 * H; a = [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)]; } return a; };
    let lo = 12, hi = 150; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2, a = box(m); (a[2] - a[0] > r - l || a[3] - a[1] > b - t) ? lo = m : hi = m; }
    const a = box(hi); c.setViewOffset(W, H, (a[0] + a[2]) / 2 - (l + r) / 2, (a[1] + a[3]) / 2 - (t + b) / 2, W, H); c.updateProjectionMatrix(); this.dirty = true;
  }
  resize(area) { this.wide = area.r - area.l > (area.b - area.t) * 1.02; this.R.setPixelRatio(Math.min(devicePixelRatio || 1, area.W > 900 ? 2 : 2.5)); this.R.setSize(area.W, area.H, false); this.fit(area); }
  hit(px, py) { // điểm chạm -> giao điểm gần nhất
    const { W, H } = this.area, n = new THREE.Vector2(px / W * 2 - 1, 1 - py / H * 2), r = new THREE.Raycaster(); r.setFromCamera(n, this.cam); const o = new THREE.Vector3(); let best = null;
    for (const h of [.2, 0]) { if (!r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), o)) continue; const x = Math.round(o.x + 4), y = Math.round(o.z + 4.5); if (x < 0 || x > 8 || y < 0 || y > 9 || Math.hypot(o.x + 4 - x, o.z + 4.5 - y) > .56) continue; if (h && !this.pieces.has(y * 9 + x)) continue; best = [x, y]; break; }
    return best;
  }
  frame() {
    const now = performance.now(), L = this.tweens; if (L.length) { this.tweens = []; for (const w of L) { const k = Math.min(1, (now - w.t) / w.ms); w.f(k); if (k < 1) this.tweens.push(w); else w.done && w.done(); } this.poke(); }
    if (this.dirty) { this.dirty = false; this.R.render(this.S, this.cam); }
  }
}

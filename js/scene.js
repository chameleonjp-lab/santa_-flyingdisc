// 見た目の部品。家・サンタ・木などは写実的に計算して書き出した画像で、視点を動かさず
// 「切り取る範囲」だけを変えて使う。円盤・ガラス・雪けむりは、その場で立体として描く。
{
const T = window.THREE, S = {}; window.Scenery = S;
const EYE = S.EYE = [0, 2.75, 5.6], FULL = S.FULL = [-.76, .76, -.60, .52];
// 画像には、明るさを対数で縮めて入れてある
const DEC = 'vec3 dec(vec3 c){return (exp2(c*8.32643)-1.)/40.;}';
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const tex = {}; S.tex = tex;
S.load = async function (names, onStep) {
  let n = 0, i = 0; const q = names.filter(k => !tex[k]);
  const one = async () => { while (i < q.length) { const k = q[i++], im = new Image(); im.src = 'assets/images/' + k + '.webp'; try { await im.decode(); } catch { await new Promise((ok, ng) => { const j = new Image(); j.onload = ok; j.onerror = () => ng(new Error(k)); j.src = im.src + '?2'; im.src = j.src; }); } const t = new T.Texture(im); t.colorSpace = T.NoColorSpace; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.needsUpdate = true; tex[k] = t; onStep?.(++n / q.length); } };
  await Promise.all([one(), one(), one(), one()]);
};
S.drop = ks => ks.forEach(k => { tex[k]?.dispose(); delete tex[k]; });
// 傾きの範囲 r を、奥行き z の平面に置く
const plane = (r, z) => { const d = EYE[2] - z, g = new T.PlaneGeometry((r[1] - r[0]) * d, (r[3] - r[2]) * d); g.translate((r[0] + r[1]) / 2 * d, EYE[1] + (r[2] + r[3]) / 2 * d, z); return g; };
const raw = o => new T.ShaderMaterial(Object.assign({ vertexShader: VS, depthWrite: false, toneMapped: false }, o));
const over = { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation };

S.env = function (gl) {
  const im = tex.env.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const p = g.getImageData(0, 0, c.width, c.height).data, f = new Float32Array(c.width * c.height * 4);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const a = (y * c.width + x) * 4, b = ((c.height - 1 - y) * c.width + x) * 4; for (let k = 0; k < 3; k++) f[b + k] = (2 ** (p[a + k] / 255 * 8.32643) - 1) / 40; f[b + 3] = 1; }
  const t = new T.DataTexture(f, c.width, c.height, T.RGBAFormat, T.FloatType); t.mapping = T.EquirectangularReflectionMapping; t.needsUpdate = true; const pm = new T.PMREMGenerator(gl), r = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose(); return r;
};

// --- 家（背景ぜんぶ） ---
// 絵から測った、家の正面の輪郭（雪の積もった屋根とえんとつまで）。当たり判定と、家の後ろに隠すことの両方に使う
const OUT = [[[4, 2.7], [4.65, 2.65], [4.9, 2.95], [4.85, 3.1], [4.6, 3.57], [4, 3.93], [3, 4.5], [2.4, 4.87], [2, 5.1], [1.5, 5.38], [1, 5.66], [.4, 6], [0, 6.1]], [[4, 5.1], [4.65, 5.35], [4.88, 5.55], [4.85, 5.75], [4.6, 6.28], [4, 6.7], [3, 7.3], [2.4, 7.78], [2, 8.1], [1.6, 8.32], [1, 8.65], [.4, 9.08], [0, 9.2]]]
  .map((a, i) => { const top = i ? 8.37 : 5.76, x0 = i ? 1.6 : 1.5, r = []; for (const p of a) { if (p[0] > x0 && p[0] < 2.4) continue; r.push(p); if (p[0] === 2.4) r.push([2.4, top], [x0, top]); } return [[4, 0], ...r, ...a.slice(0, -1).reverse().map(p => [-p[0], p[1]]), [-4, 0]]; });
S.house = function (key, wins) {
  const g = new T.Group(), A = window.ART['win' + key], D = A.D, two = key !== 'A', H = two ? 5.7 : 3.1, R = two ? 2.7 : 2.3, sil = OUT[two ? 1 : 0]; g.userData = { H, D, sil, snow: two ? 1.5 : 1.25, under: x => two ? H + 2.25 - .69 * Math.abs(x) : H + 1.85 - .54 * Math.abs(x), wins: [], smoke: { x: 2.16, y: H + R * .75 + 1.4, z: -2.6 } };
  const bg = new T.Mesh(plane(FULL, -90), raw({ depthTest: false, uniforms: { m: { value: tex['plate' + key] } }, fragmentShader: `uniform sampler2D m;varying vec2 u;${DEC}void main(){gl_FragColor=vec4(dec(texture2D(m,u).rgb),1.);}` })); bg.renderOrder = -20; bg.frustumCulled = false; g.add(bg);
  const FE = 'float fe(vec2 u){vec2 e=smoothstep(vec2(0.),vec2(.1),u)*smoothstep(vec2(0.),vec2(.1),1.-u);return e.x*e.y;}';
  // 見えない壁：部屋の中の物は、窓の穴からだけ見える
  const sh = new T.Shape(); [[-4, -.5], [4, -.5], ...sil].forEach((p, i) => i ? sh.lineTo(...p) : sh.moveTo(...p));
  wins.forEach((c, i) => {
    const r = A.rects[i].rect, gr = A.rects[i].glow, t = tex, near = new T.Mesh(plane(r, -80), raw({ depthTest: false, ...over, transparent: false, uniforms: { m: { value: t['win' + key + i] } }, fragmentShader: `uniform sampler2D m;varying vec2 u;${DEC}${FE}void main(){float a=fe(u);gl_FragColor=vec4(dec(texture2D(m,u).rgb)*a,a);}` })); near.renderOrder = -19; near.frustumCulled = false; g.add(near);
    const lit = { value: c.lit ? 1 : 0 }, sx = (gr[1] - gr[0]) / (r[1] - r[0]), sy = (gr[3] - gr[2]) / (r[3] - r[2]);
    const glow = new T.Mesh(plane(gr, -70), raw({ depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { a: { value: t['glow' + key + i] }, b: { value: t['lit' + key + i] }, k: lit, o: { value: new T.Vector4((gr[0] - r[0]) / (r[1] - r[0]), (gr[2] - r[2]) / (r[3] - r[2]), sx, sy) } }, fragmentShader: `uniform sampler2D a,b;uniform float k;uniform vec4 o;varying vec2 u;${DEC}${FE}void main(){vec2 v=o.xy+u*o.zw;float w=(v.x>0.&&v.y>0.&&v.x<1.&&v.y<1.)?fe(v):0.;vec3 q=dec(texture2D(a,u).rgb)*smoothstep(0.,.12,u.x)*smoothstep(0.,.12,1.-u.x)*smoothstep(0.,.1,u.y)*smoothstep(0.,.06,1.-u.y);gl_FragColor=vec4(mix(q,dec(texture2D(b,clamp(v,0.,1.)).rgb),w)*k,1.);}` }));
    glow.renderOrder = -18; glow.frustumCulled = false; glow.visible = !!c.lit; g.add(glow);
    const a = c.w / 2 - .055, b0 = -c.h / 2 + .07, b1 = c.h / 2 - .055, poly = c.round ? Array.from({ length: 40 }, (_, k) => [Math.cos(k * .15708) * (c.w / 2 - .02), Math.sin(k * .15708) * (c.w / 2 - .02)]) : [[-a, b0], [a, b0], [a, b1], [-a, b1]];
    const ho = new T.Path(); poly.forEach((p, k) => k ? ho.lineTo(c.x + p[0], c.y + p[1]) : ho.moveTo(c.x + p[0], c.y + p[1])); ho.closePath(); sh.holes.push(ho);
    const ps = new T.Shape(poly.map(p => new T.Vector2(p[0], p[1]))), pane = new T.Mesh(new T.ShapeGeometry(ps), S.glass); pane.position.set(c.x, c.y, -D - .05); pane.renderOrder = 6; g.add(pane);
    const n = c.lit ? 'kid' + ((c.kid ?? i) % 3) : 'cat', bx = window.ART[n].box, sc = c.lit ? 1.45 : 1.3, folk = new T.Group(), sp = S.sprite(tex[n], new T.PlaneGeometry((bx[1] - bx[0]) * sc, (bx[3] - bx[2]) * sc).translate((bx[0] + bx[1]) / 2 * sc, (bx[2] + bx[3]) / 2 * sc, 0)); sp.renderOrder = 5; sp.material.uniforms.g.value = c.lit ? 1.25 : 4; folk.add(sp); folk.visible = false; folk.position.z = -D - .55; const hold = new T.Group(); hold.position.set(c.x, c.y, 0); hold.add(folk); g.add(hold);
    g.userData.wins.push({ cfg: c, pane, folk, poly, glow: lit });
  });
  const wall = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({ colorWrite: false })); wall.position.z = -D; wall.renderOrder = -10; g.add(wall); return g;
};
// 左半分が色、右半分が透け具合の画像を貼る板
S.sprite = function (t, geo, flip) {
  const m = new T.Mesh(geo, raw({ ...over, side: T.DoubleSide, uniforms: { m: { value: t }, g: { value: 1 }, o: { value: 1 }, f: { value: flip ? 1 : 0 }, y: { value: new T.Vector2(0, 1) }, t: { value: new T.Color(1, 1, 1) } }, fragmentShader: `uniform sampler2D m;uniform float g,o,f;uniform vec2 y;uniform vec3 t;varying vec2 u;${DEC}void main(){if(u.y<y.x||u.y>y.y)discard;vec2 v=vec2(clamp(mix(u.x,1.-u.x,f),.002,.998)*.5,u.y);float a=texture2D(m,v+vec2(.5,0.)).g;if(a<.004)discard;vec3 c=dec(texture2D(m,v).rgb);gl_FragColor=vec4(c*g*t*o,a*o);}` })); m.frustumCulled = false; return m;
};
// 絵の形そのものでの当たり判定。円盤（横の半径 rx・縦の半径 ry、見た目より少し小さめ）が、絵の不透明な所に重なる割合を返す。top より上は切り取られて無い
const masks = {}, mask = name => { if (masks[name]) return masks[name]; const im = tex[name].image, w = im.width >> 1, h = im.height, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, w, 0, w, h, 0, 0, w, h); const p = g.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = p[i * 4 + 1] > 153 ? 1 : 0; return masks[name] = { a, w, h }; };
S.cover = function (name, z, flip, x, y, rx, ry, top = 1) {
  const m = mask(name), r = window.ART[name].rect, d = EYE[2] - z; let n = 0, k = 0;
  for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) { const a = i / 4, b = j / 2; if (a * a + b * b > 1.05) continue; n++; let u = (x + a * rx - EYE[0]) / d; if (flip) u = -u; const p = (u - r[0]) / (r[1] - r[0]), q = (y + b * ry - EYE[1]) / d, v = (q - r[2]) / (r[3] - r[2]); if (p >= 0 && p < 1 && v >= 0 && v < Math.min(1, top) && m.a[Math.floor((1 - v) * m.h) * m.w + Math.floor(p * m.w)]) k++; }
  return k / n;
};
S.cut = function (name, z, flip) { let r = window.ART[name].rect; if (flip) r = [-r[1], -r[0], r[2], r[3]]; return S.sprite(tex[name], plane(r, z), flip); };
S.setCut = function (m, name, z) { m.geometry.dispose(); m.geometry = plane(window.ART[name].rect, z); m.material.uniforms.m.value = tex[name]; };

// --- 円盤 ---
S.gift = function (env) {
  const g = new T.Group(), un = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
  const map = tex.paper; map.colorSpace = T.SRGBColorSpace; map.wrapS = map.wrapT = T.RepeatWrapping; map.anisotropy = 4; map.needsUpdate = true;
  const mats = { paper: new T.MeshPhysicalMaterial({ map, color: new T.Color(1.55, 1.25, 1.2), roughness: .3, clearcoat: .55, clearcoatRoughness: .12, envMap: env, envMapIntensity: 1 }), ribbon: new T.MeshPhysicalMaterial({ color: new T.Color(1.35, .60, .10), metalness: .45, roughness: .32, envMap: env, envMapIntensity: 1.35, side: T.DoubleSide }) };
  for (const k in window.GIFT) { const [p, n, u, i] = window.GIFT[k], b = new T.BufferGeometry(), P = new Int16Array(un(p)), f = new Float32Array(P.length); for (let j = 0; j < P.length; j++) f[j] = P[j] / 32767 * .5; b.setAttribute('position', new T.BufferAttribute(f, 3)); b.setAttribute('normal', new T.BufferAttribute(new Int16Array(un(n)), 3, true)); b.setAttribute('uv', new T.BufferAttribute(new Int16Array(un(u)), 2, true)); b.setIndex(new T.BufferAttribute(new Uint32Array(un(i)), 1)); g.add(new T.Mesh(b, mats[k])); }
  return g;
};

// --- ガラス ---
const gu = S.gu = { e: { value: null }, w: { value: new T.Vector3() } };
const ENV = `uniform sampler2D e;${DEC}vec3 env(vec3 r){return dec(texture2D(e,vec2(atan(r.z,r.x)*.159155+.5,asin(clamp(r.y,-1.,1.))*.31831+.5)).rgb);}`;
S.glass = raw({ transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: gu, vertexShader: 'varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: `varying vec3 p;${ENV}void main(){vec3 v=normalize(p-cameraPosition);vec3 n=normalize(vec3(.012*sin(p.x*3.1+p.y*1.3)+.006*sin(p.y*9.),.012*sin(p.y*2.7+p.x)+.02,1.));float c=max(dot(-v,n),0.);float f=.075+.9*pow(1.-c,5.);gl_FragColor=vec4(env(reflect(v,n))*f*1.5,.05);}` });
S.shard = raw({ transparent: true, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: gu, vertexShader: 'attribute float g;varying vec3 p,n;varying float q;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;q=g;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: `uniform vec3 w;varying vec3 p,n;varying float q;${ENV}void main(){vec3 v=normalize(p-cameraPosition),m=normalize(n);if(dot(v,m)>0.)m=-m;float c=max(dot(-v,m),0.);float f=.08+.9*pow(1.-c,4.);vec3 r=env(reflect(v,m))*f*2.;if(q>.5){vec3 s=env(refract(v,m,.7))*vec3(.62,.95,.86)+w*.35;gl_FragColor=vec4(s*.75+r,.72);}else gl_FragColor=vec4(r+w*.03+vec3(.004,.008,.008),.09);}` });
// ガラスを、当たった点のまわりほど細かく割る（ボロノイ分割）
S.fracture = function (poly, hx, hy, size) {
  const pts = [[hx, hy]], n = 58, th = .006; for (let i = 1; i < n; i++) { const a = Math.random() * 6.283, r = size * (.05 + 1.15 * Math.pow(Math.random(), 1.6)); pts.push([hx + Math.cos(a) * r, hy + Math.sin(a) * r]); }
  const out = []; pts.forEach((p, i) => {
    let c = poly; for (let j = 0; j < n && c.length > 2; j++) {
      if (j === i) continue; const q = pts[j], nx = q[0] - p[0], ny = q[1] - p[1], d = (q[0] * q[0] + q[1] * q[1] - p[0] * p[0] - p[1] * p[1]) / 2, r = [];
      for (let k = 0; k < c.length; k++) { const A = c[k], B = c[(k + 1) % c.length], a = A[0] * nx + A[1] * ny - d, b = B[0] * nx + B[1] * ny - d; if (a <= 0) r.push(A); if (a * b < 0) { const t = a / (a - b); r.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } } c = r;
    }
    if (c.length < 3) return; const cx = c.reduce((s, v) => s + v[0], 0) / c.length, cy = c.reduce((s, v) => s + v[1], 0) / c.length, v = [], nn = [], e = [];
    for (let k = 0; k < c.length; k++) { const A = c[k], B = c[(k + 1) % c.length], ax = A[0] - cx, ay = A[1] - cy, bx = B[0] - cx, by = B[1] - cy, l = Math.hypot(bx - ax, by - ay) || 1, ex = (by - ay) / l, ey = (ax - bx) / l; if (k && k < c.length - 1) { [[c[0][0] - cx, c[0][1] - cy], [ax, ay], [bx, by]].forEach(w => { v.push(w[0], w[1], th); nn.push(0, 0, 1); e.push(0); }); } [[ax, ay, th], [bx, by, th], [ax, ay, -th], [bx, by, th], [bx, by, -th], [ax, ay, -th]].forEach(w => { v.push(...w); nn.push(ex, ey, 0); e.push(1); }); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nn, 3)); g.setAttribute('g', new T.Float32BufferAttribute(e, 1)); const mesh = new T.Mesh(g, S.shard); mesh.renderOrder = 7; out.push({ mesh, x: cx, y: cy, d: Math.hypot(cx - hx, cy - hy), far: Math.max(...c.map(q => Math.hypot(q[0] - hx, q[1] - hy))), edge: c.some(q => poly.some((A, k) => { const B = poly[(k + 1) % poly.length], l = Math.hypot(B[0] - A[0], B[1] - A[1]); return Math.abs((B[0] - A[0]) * (A[1] - q[1]) - (A[0] - q[0]) * (B[1] - A[1])) / l < .004; })) });
  }); return out;
};

// --- 雪けむり・降る雪・煙・紙の切れはし ---
S.points = function (n, order) {
  const g = new T.BufferGeometry(), a = (k, s) => { const b = new T.BufferAttribute(new Float32Array(n * s), s); b.setUsage(T.DynamicDrawUsage); g.setAttribute(k, b); return b.array; }, o = { n, pos: a('position', 3), col: a('c', 4), dat: a('d', 3) };   // d: 大きさ・種類・乱数
  const m = raw({ ...over, uniforms: { h: { value: 1 } }, vertexShader: 'attribute vec4 c;attribute vec3 d;uniform float h;varying vec4 k;varying vec3 q;void main(){k=c;q=d;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;float s=d.x*projectionMatrix[1][1]*h*.5/max(.2,-p.z);if(d.y<.5&&s<1.6){k.a*=max(.15,s/1.6);s=1.6;}gl_PointSize=c.a>0.?min(s,220.):0.;}', fragmentShader: `varying vec4 k;varying vec3 q;float hs(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}void main(){vec2 p=gl_PointCoord-.5;float r=length(p)*2.,a;vec3 c=k.rgb;if(q.y>1.5){float t=q.z*6.283;p=mat2(cos(t),-sin(t),sin(t),cos(t))*p;p.x/=max(.12,abs(sin(q.z*17.)));a=step(max(abs(p.x),abs(p.y)),.32);c*=.45+1.1*abs(sin(q.z*17.));}else if(q.y>.5){float n=ns(p*5.+q.z*40.)*.6+ns(p*11.+q.z*70.)*.4;a=smoothstep(1.,.15,r+(n-.5)*1.1)*smoothstep(1.,.7,r);c*=.8+.35*(-p.y+.5);}else a=smoothstep(1.,.45,r);a*=k.a;if(a<.004)discard;gl_FragColor=vec4(c*a,a);}` });
  o.mesh = new T.Points(g, m); o.mesh.frustumCulled = false; o.mesh.renderOrder = order; o.up = () => { for (const k of ['position', 'c', 'd']) g.attributes[k].needsUpdate = true; }; return o;
};

// --- 仕上げ：光のにじみ、写真のような明暗、周辺の暗さ、つぶ ---
S.post = function (gl) {
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new T.Scene(), q = new T.Mesh(new T.PlaneGeometry(2, 2)); q.frustumCulled = false; sc.add(q);
  const V = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', mk = (f, un) => new T.ShaderMaterial({ vertexShader: V, fragmentShader: 'varying vec2 u;' + f, uniforms: un, depthTest: false, depthWrite: false, toneMapped: false });
  const rt = (w, h, s) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: s, depthBuffer: !!s, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); let A, B, C, D2, E;
  const pick = mk('uniform sampler2D m;uniform vec2 p;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i%2),float(i/2))*2.-1.;c+=min(texture2D(m,u+o*p).rgb,vec3(12.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.45,1.6,l),1.);}', { m: { value: null }, p: { value: new T.Vector2() } });
  const blur = mk('uniform sampler2D m;uniform vec2 p;void main(){vec3 c=texture2D(m,u).rgb*.2;float w[5];w[0]=.16;w[1]=.115;w[2]=.07;w[3]=.036;w[4]=.019;for(int i=0;i<5;i++){vec2 o=p*(float(i)*1.6+1.);c+=(texture2D(m,u+o).rgb+texture2D(m,u-o).rgb)*w[i];}gl_FragColor=vec4(c,1.);}', { m: { value: null }, p: { value: new T.Vector2() } });
  const fin = mk('uniform sampler2D m,b,c;uniform float x,t,a;float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}void main(){vec3 k=texture2D(m,u).rgb+texture2D(b,u).rgb*.10+texture2D(c,u).rgb*.13;k*=x;k=clamp(k*(2.51*k+.03)/(k*(2.43*k+.59)+.14),0.,1.);k=pow(k,vec3(.45455));vec2 v=(u-.5)*vec2(min(a,1.),min(1./a,1.));k*=1.-dot(v,v)*.75;float g=hs(gl_FragCoord.xy+t)-.5;k+=g*(.022+.012*(1.-k.g));gl_FragColor=vec4(k,1.);}', { m: { value: null }, b: { value: null }, c: { value: null }, x: { value: 1.6 }, t: { value: 0 }, a: { value: 1 } });
  const pass = (m, to) => { q.material = m; gl.setRenderTarget(to); gl.render(sc, cam); };
  return { fin, size(w, h) { [A, B, C, D2, E].forEach(r => r?.dispose()); const f = (a, k) => Math.max(1, Math.round(a / k)); A = rt(w, h, 4); B = rt(f(w, 4), f(h, 4), 0); C = rt(f(w, 4), f(h, 4), 0); D2 = rt(f(w, 14), f(h, 14), 0); E = rt(f(w, 14), f(h, 14), 0); fin.uniforms.a.value = w / h; },
    draw(scene, camera, t) {
      gl.setRenderTarget(A); gl.clear(); gl.render(scene, camera); pick.uniforms.m.value = A.texture; pick.uniforms.p.value.set(1 / A.width, 1 / A.height); pass(pick, B);
      const bl = (s, o, w, h) => { blur.uniforms.m.value = s.texture; blur.uniforms.p.value.set(1 / w, 0); pass(blur, o); blur.uniforms.m.value = o.texture; blur.uniforms.p.value.set(0, 1 / h); pass(blur, s); };
      bl(B, C, B.width, B.height); blur.uniforms.m.value = B.texture; blur.uniforms.p.value.set(1 / B.width, 1 / B.height); pass(blur, D2); bl(D2, E, D2.width, D2.height);
      fin.uniforms.m.value = A.texture; fin.uniforms.b.value = B.texture; fin.uniforms.c.value = D2.texture; fin.uniforms.t.value = t % 7; pass(fin, null);
    } };
};
S.dispose = o => o.traverse(m => { m.geometry?.dispose(); if (m.material && m.material !== S.glass && m.material !== S.shard) m.material.dispose(); });
}

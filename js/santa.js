// サンタとトナカイの動き。1コマずつ書き出した写真のような絵を、映像のように続けて見せる。
// 絵は縮んだまま持っておき、使う少し前に広げる（端末のメモリを使いすぎないため）。
{
const T = window.THREE, S = window.Scenery, C = window.ART.santa, blobs = {}, bmp = new Map(), busy = new Set(), KEEP = 66;
const has = n => blobs[n] && blobs[n].length === C[n].r.length, pin = k => k.startsWith('wind') || k.startsWith('swing');
// 1つの動きが1ファイル。中には、1コマずつの画像が文字に直して並べてある
const load = async (names, step) => {
  const q = names.filter(n => !has(n)); let d = 0;
  await Promise.all(q.map(async n => {
    let a; for (let k = 0; ; k++) { try { const r = await fetch('assets/motions/' + n + '.json'); if (!r.ok) throw 0; a = await r.json(); break; } catch { if (k > 2) throw new Error(n); await new Promise(f => setTimeout(f, 400 * (k + 1))); } }
    blobs[n] = a.map(s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Blob([u], { type: 'image/webp' }); }); step?.(++d / q.length);
  }));
};
const open = async b => { try { return await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { const m = new Image(); m.src = URL.createObjectURL(b); await m.decode(); URL.revokeObjectURL(m.src); return m; } };
const want = (n, i) => {
  const k = n + i, b = bmp.get(k); if (b) { bmp.delete(k); bmp.set(k, b); return b; }
  if (!busy.has(k) && has(n) && busy.size < 8) { busy.add(k); open(blobs[n][i]).then(m => { bmp.set(k, m); if (bmp.size > KEEP) for (const [o, x] of bmp) if (!pin(o)) { bmp.delete(o); x.close?.(); break; } }).catch(() => { }).finally(() => busy.delete(k)); } return null;
};
function create(scene, z, { rc: RC, idle: IDLE, rest: REST, next: NEXT, order = 20 }) {
  const slot = Array.from({ length: 5 }, () => { const t = new T.Texture(); t.colorSpace = T.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = T.LinearFilter; t.flipY = false; return { t, k: '', use: 0 }; }), zero = new T.DataTexture(new Uint8Array(4), 1, 1); zero.needsUpdate = true;
  const un = { r: { value: new T.Vector4(RC[0], RC[2], RC[1] - RC[0], RC[3] - RC[2]) }, k: { value: 0 }, j: { value: 0 } }; for (const c of 'abc') { un[c] = { value: zero }; un['r' + c] = { value: new T.Vector4(0, 0, 1, 1) }; }
  const d = S.EYE[2] - z, g = new T.PlaneGeometry((RC[1] - RC[0]) * d, (RC[3] - RC[2]) * d); g.translate((RC[0] + RC[1]) / 2 * d, S.EYE[1] + (RC[2] + RC[3]) / 2 * d, z);
  const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: un, vertexShader: 'varying vec2 u;uniform vec4 r;void main(){u=r.xy+uv*r.zw;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform sampler2D a,b,c;uniform vec4 ra,rb,rc;uniform float k,j;varying vec2 u;
vec4 s(sampler2D m,vec4 r){vec2 v=(u-r.xy)/r.zw;if(v.x<.001||v.y<.001||v.x>.999||v.y>.999)return vec4(0.);v=vec2(v.x*.5,1.-v.y);float al=texture2D(m,vec2(min(v.x,.4985)+.5,v.y)).g;return vec4((exp2(texture2D(m,vec2(min(v.x,.4985),v.y)).rgb*8.32643)-1.)/40.,al);}
void main(){vec4 q=s(a,ra);if(k>.001)q=mix(q,s(b,rb),k);if(j>.001)q=mix(q,s(c,rc),j);if(q.a<.004)discard;gl_FragColor=q;}` })); m.frustumCulled = false; m.renderOrder = order; scene.add(m);
  let tick = 0, cur = { n: IDLE, t: 0, v: 1 }, old = null, fk = 0, fd = .1, after = null;
  const put = (c, n, i, last) => {   // コマを面に貼る。まだ広がっていなければ、直前のコマのまま
    const k = n + i; let s = k && slot.find(s => s.k === k); if (!s) { const b = n && want(n, i); if (!b) { s = last.k && slot.find(s => s.k === last.k); if (!s) return false; const [, a, e] = last.k.match(/^(\D+)(\d+)$/), q = C[a].r[+e]; un[c].value = s.t; un['r' + c].value.set(q[0], q[2], q[1] - q[0], q[3] - q[2]); s.use = tick; return true; } s = slot.reduce((x, y) => y.use < x.use ? y : x); s.t.dispose(); s.t.image = b; s.t.needsUpdate = true; s.k = k; }
    s.use = tick; last.k = k; const r = C[n].r[i]; un[c].value = s.t; un['r' + c].value.set(r[0], r[2], r[1] - r[0], r[3] - r[2]); return true;
  };
  const la = { k: '' }, lb = { k: '' }, lc = { k: '' };
  const at = c => { const q = C[c.n], N = q.r.length; let f = Math.max(0, c.t) * q.f; if (q.loop === 2) { const p = 2 * (N - 1); f %= p; if (f > N - 1) f = p - f; return [Math.floor(f), Math.min(N - 1, Math.floor(f) + 1), f % 1]; } if (q.loop) { f %= N; return [Math.floor(f), (Math.floor(f) + 1) % N, f % 1]; } f = Math.min(f, N - (c.n === 'swing' ? 2 : 1)); return [Math.floor(f), Math.min(N - 1, Math.floor(f) + 1), f % 1]; };
  // 振る動きの最後の1コマは、円盤が線の始まりより先へ出てしまうので使わない
  const len = n => (C[n].r.length - (n === 'swing' ? 1 : 0)) / C[n].f;
  const A = {
    mesh: m, get clip() { return cur.n; },
    play(n, o = {}) { if (!has(n)) n = has(REST) && n !== IDLE ? REST : IDLE; if (cur.n === n && !o.force) return; if (o.fade !== 0) { old = { n: cur.n, t: cur.t }; lc.k = la.k; fk = 1; fd = o.fade || .12; } else fk = 0; cur = { n, t: o.from || 0, v: o.rate || 1 }; for (let i = 0; i < 4; i++) want(n, Math.min(at(cur)[0] + i, C[n].r.length - 1)); },
    // 動きを逆にたどって、もとの姿勢へ戻る
    back(n) { if (!has(n)) return A.play(IDLE); if (cur.n !== n) A.play(n, { fade: .12, from: len(n) }); else cur.t = Math.min(cur.t, len(n)); cur.v = -1.15; },
    wind() { if (cur.n !== 'wind') A.play('wind', { fade: .1 }); },
    unwind() { if (cur.n === 'wind') cur.v = -1.3; },
    // ふりかぶりを終えてから振り、手を離すコマで fn を呼ぶ
    throw(fn, whoosh, p = .4) { after = { fn, whoosh, p }; if (cur.n !== 'wind') A.play('wind', { fade: .08, from: len('wind') * .3 }); cur.v = 1.5 + p * 1.7; },
    update(dt) {
      tick++; cur.t += dt * cur.v; const L = len(cur.n);
      if (cur.n === 'wind') { if (cur.v < 0 && cur.t <= 0) A.play(IDLE, { fade: .1 }); else if (cur.t >= L) { cur.t = L; if (after) { const e = after; e.whoosh?.(); A.play('swing', { fade: 0, rate: .8 + e.p * .8 }); } } }
      else if (cur.v < 0 && cur.t <= 0) A.play(IDLE, { fade: .15 });
      else if (cur.t >= L && NEXT[cur.n]) { const n = cur.n, x = cur.t - L; A.play(NEXT[n], { fade: n === 'swing' ? 0 : n === 'follow' ? .3 : .12, from: x + (n === 'fetch' ? .4 : n === 'cheer' ? .9 : n === 'd_jump' ? 9 : 0) }); if (n === 'swing' && after) { const f = after.fn; after = null; f(); } }
      const [i, j, f] = at(cur), q = C[cur.n]; put('a', cur.n, i, la); un.k.value = q.mix && i !== j && put('b', cur.n, j, lb) && lb.k === cur.n + j ? f : 0; for (let e = 2; e < 7; e++) want(cur.n, q.loop ? (i + e) % q.r.length : Math.min(i + e, q.r.length - 1)); if (NEXT[cur.n]) want(NEXT[cur.n], 0);
      if (fk > 0) { fk = Math.max(0, fk - dt / fd); un.j.value = lc.k && put('c', '', '', lc) ? fk * fk * (3 - 2 * fk) : 0; } else un.j.value = 0;
    },
    prime: () => ['wind', 'swing'].forEach(n => C[n].r.forEach((_, i) => want(n, i))), ready: () => slot.some(s => s.k), want, info: () => [cur.n, +cur.t.toFixed(2), la.k, bmp.size, busy.size]
  };
  return A;
}
window.Santa = {
  load, first: ['idle', 'wind', 'swing', 'follow', 'show', 'd_idle', 'd_look', 'd_sorry'], rest: ['watch', 'blame', 'fetch', 'cheer', 'd_low', 'd_jump', 'sad'],
  santa: (sc, z) => create(sc, z, { rc: [-.18, .40, -.585, -.015], idle: 'idle', rest: 'watch', next: { swing: 'follow', follow: 'watch', sad: 'fetch', blame: 'fetch', fetch: 'idle', cheer: 'idle', show: 'idle' } }),
  deer: (sc, z) => create(sc, z, { rc: [-.605, -.03, -.625, -.055], idle: 'd_idle', rest: 'd_idle', next: { d_sorry: 'd_low', d_jump: 'd_look' }, order: 21 })
};
}

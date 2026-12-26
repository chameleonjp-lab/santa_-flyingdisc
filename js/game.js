// ゲームの進行：スワイプの読み取り、飛行、当たり判定、割れる演出、点数、音。
{
const $ = id => document.getElementById(id), box = $('game');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { } } };

const artOf = k => { const n = window.ART['win' + k].wins.length, a = ['plate' + k]; for (let i = 0; i < n; i++) a.push('win' + k + i, 'lit' + k + i, 'glow' + k + i); return a; };
const common = ['env', 'paper', 'tree', 'man', 'cat', 'kid0', 'kid1', 'kid2'];
async function start(saved) {
  if (!window.THREE || !window.Scenery || !window.ART || !window.GIFT || !window.Santa) { $('lt').textContent = 'ゲームの部品を読みこめませんでした。通信を確認して、ページを開きなおしてください。'; return; }
  const n = saved?.play ? saved.stage : 1; const pr = [0, 0], bar = () => { $('bar').style.width = (pr[0] * .4 + pr[1] * .6) * 100 + '%'; }; try { await Promise.all([window.Scenery.load([...common, ...artOf(n === 1 ? 'A' : n % 2 ? 'C' : 'B')], k => { pr[0] = k; bar(); }), window.Santa.load(window.Santa.first, k => { pr[1] = k; bar(); })]); } catch { $('lt').textContent = '絵を読みこめませんでした。通信を確認して、ページを開きなおしてください。'; return; }
  boot(saved);
}
function boot(saved) {
  let gl; try { gl = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true }); } catch { $('lt').textContent = 'このブラウザでは3Dを表示できないようです。別のブラウザでお試しください。'; return; }
  const T = THREE, S = window.Scenery, F = window.Flight, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  gl.outputColorSpace = T.LinearSRGBColorSpace; gl.toneMapping = T.NoToneMapping; gl.setClearColor(0, 1);
  const post = S.post(gl), scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .1, 400), envMap = S.env(gl); cam.position.set(...S.EYE); S.gu.e.value = S.tex.env;
  const lamp = new T.PointLight(new T.Color(1, .6, .28), 0, 14, 2); scene.add(lamp);

  const santa = window.Santa.santa(scene, .22), deer = window.Santa.deer(scene, .72), HAND = [.187, 1.1, 0]; let hold = null, handK = 0;

  // 降る雪
  const N = calm ? 150 : 620, snow = S.points(N, 22), sp = snow.pos; for (let i = 0; i < N; i++) { sp.set([Math.random() * 34 - 17, Math.random() * 14 - .3, 4.6 - Math.random() ** .8 * 26], i * 3); const near = sp[i * 3 + 2] > 2.6; snow.dat.set([near ? .03 : .018 + Math.random() * .03, near ? 0 : 0, Math.random()], i * 3); const v = .7 + Math.random() * .5; snow.col.set([.42 * v, .5 * v, .62 * v, near ? .28 : .8], i * 4); } snow.up(); scene.add(snow.mesh);

  // 雪けむり・紙の切れはし・煙
  const BN = 420, bits = S.points(BN, 12), bit = Array.from({ length: BN }, () => ({ life: 0 })), V = new T.Vector3(), Q = new T.Quaternion(); let bi = 0; scene.add(bits.mesh);
  const emit = (x, y, z, n, o) => { for (let i = 0; i < n; i++) { const b = bit[bi], q = () => (Math.random() - .5) * 2 * o.v; Object.assign(b, { x, y, z, vx: q() + (o.vx || 0), vy: q() + (o.up || 0), vz: q() + (o.vz || 0), g: o.g ?? 6, s: o.s * (.4 + Math.random()), life: o.life * (.7 + Math.random() * .5), k: o.k || 0, a: o.a ?? 1, grow: o.grow || 0, drag: o.drag || 0, c: o.c[i % o.c.length], r: Math.random() }); b.max = b.life; bi = (bi + 1) % BN; } };
  const SN = [[.24, .32, .45], [.32, .41, .56], [.18, .25, .37]], burst = (x, y, z, k = 1) => { emit(x, y, z, 60 * k | 0, { v: 2, up: 1.5, vz: .5, s: .035, life: .9, c: SN }); emit(x, y, z, 16 * k | 0, { v: .9, up: .7, vz: .3, s: .34, life: 1.1, g: .9, k: 1, a: .5, grow: 1.4, drag: 2.5, c: SN }); };

  // 円盤と、通ったあとに残る光の帯
  const disc = S.gift(envMap); scene.add(disc); const TR = 90, tPos = new Float32Array(TR * 6), tCol = new Float32Array(TR * 8), tg = new T.BufferGeometry(); tg.setAttribute('position', new T.BufferAttribute(tPos, 3)); tg.setAttribute('color', new T.BufferAttribute(tCol, 4)); { const id = []; for (let i = 0; i < TR - 1; i++) { const o = i * 2; id.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } tg.setIndex(id); }
  const trail = new T.Mesh(tg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false })); trail.frustumCulled = false; trail.renderOrder = 10; scene.add(trail); let path = [], trailA = 0;
  const blob = new T.Mesh(new T.PlaneGeometry(1.5, 1.5), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { o: { value: .5 } }, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float o;varying vec2 u;void main(){gl_FragColor=vec4(.01,.02,.05,o*smoothstep(1.,.1,length(u)));}' })); blob.rotation.x = -Math.PI / 2; blob.position.y = -.02; blob.renderOrder = 4; scene.add(blob);

  // --- サンタとトナカイのやりとり ---
  const LINES = {
    show: ['よく見ろ。おまえがおそいから\n25日に間に合わなかったんだぞ', 'この家の子も、きのうずっと\nこれを待ってたんだ', 'おまえが道草を食うから\nまだこんなに残ってる', 'もう26日だぞ。\nだれのせいだ？', 'おまえが走らないなら\nおれが投げる'],
    deer: ['すみません…', 'ごめんなさい…', 'はい…', '来年は走ります…']
  }, seen = {}, pick = k => { const a = LINES[k]; return a[(seen[k] = (seen[k] ?? -1) + 1) % a.length]; };
  let plans = [], talkT = 0, quiet = 0; const later = (t, fn) => plans.push({ t: clock + t, fn }), talkEl = $('talk');
  const talk = (who, text, sec = 2) => { talkEl.className = text ? 'on ' + who : ''; if (!text) talkEl.textContent = ''; else { talkEl.textContent = text; talkT = clock + sec; } };
  const sulk = on => { if (on) { if (deer.clip !== 'd_sorry' && deer.clip !== 'd_low') deer.play('d_sorry', { fade: .14 }); } else if (deer.clip === 'd_sorry' || deer.clip === 'd_low') deer.back('d_sorry'); else if (deer.clip !== 'd_idle') deer.back('d_look'); };
  const hush = () => { plans = []; talk(); };
  // 円盤を見せつける／外れたあとに指さす。セリフは、いちばん始めの投げる前だけ
  function scold(kind, wait = 0) {
    quiet = 0; if (wait) return later(wait, () => scold(kind)); if (kind === 'show' && santa.clip !== 'idle') return; plans = [];
    santa.play(kind, { fade: .16 }); later(.8, () => sulk(true)); later(kind === 'show' ? 4.1 : 2.4, () => sulk(false));
    if (kind === 'show' && !G.thrown) { later(.45, () => talk('santa', pick('show'), 2.1)); later(2.75, () => talk('deer', pick('deer'), 1.3)); }
  }

  // --- 音（すべてその場で合成） ---
  let ac = null, sound = store.get('sf-sound') !== '0', out, bgT = 0, bgI = 0;
  const tune = [[76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, .5], [76, 4], [77, 1], [77, 1], [77, 1.5], [77, .5], [77, 1], [76, 1], [76, 1], [76, .5], [76, .5], [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2], [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, .5], [76, 4], [77, 1], [77, 1], [77, 1.5], [77, .5], [77, 1], [76, 1], [76, 1], [76, .5], [76, .5], [79, 1], [79, 1], [77, 1], [74, 1], [72, 4], [0, 4]];
  const wake = () => { if (!sound) return; if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = .55; out.connect(ac.destination); bgT = ac.currentTime + .3; } if (ac.state === 'suspended') ac.resume().catch(() => { }); };
  const tone = (f, t, d, v, type = 'sine', f2) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .05); };
  let nb; const noise = (t, d, v, type, f, f2, q = 1) => { if (!nb) { nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = nb.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; } const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * .5); s.stop(t + d); };
  const sfx = k => {
    if (!sound || !ac || ac.state !== 'running') return; const t = ac.currentTime;
    if (k === 'throw') noise(t, .4, .5, 'bandpass', 500, 2200, 1.4);
    if (k === 'glass') { noise(t, .1, .9, 'highpass', 1500, 3000); noise(t + .03, .6, .35, 'highpass', 5000, 7500); for (let i = 0; i < 22; i++) tone(2200 + Math.random() * 5200, t + Math.random() ** 2 * .75, .08 + Math.random() * .22, .07, 'triangle'); }
    if (k === 'thud') { tone(150, t, .22, .7, 'sine', 55); noise(t, .1, .4, 'lowpass', 900, 200); }
    if (k === 'snow') noise(t, .28, .6, 'lowpass', 1300, 220);
    if (k === 'yay') [0, 4, 7, 12, 16].forEach((n, i) => tone(784 * 2 ** (n / 12), t + .3 + i * .075, .4, .16, 'triangle'));
    if (k === 'cat') { tone(620, t + .35, .4, .2, 'sawtooth', 380); }
    if (k === 'over') [67, 64, 60, 55].forEach((n, i) => tone(440 * 2 ** ((n - 69) / 12), t + i * .24, .5, .22, 'triangle'));
    if (k === 'bell') for (let i = 0; i < 6; i++) noise(t + i * .13, .11, .22, 'bandpass', 7200, 7600, 6);
  };
  const music = () => { if (!sound || !ac || ac.state !== 'running') return; if (bgT < ac.currentTime - .5) bgT = ac.currentTime + .1; while (bgT < ac.currentTime + .4) { const [n, b] = tune[bgI], d = b * .29; if (n) { const f = 440 * 2 ** ((n - 69) / 12); tone(f, bgT, .7, .055); tone(f * 2.01, bgT, .35, .022); noise(bgT, .06, .035, 'bandpass', 7400, 7600, 5); } bgT += d; bgI = (bgI + 1) % tune.length; } };

  // --- 家ごとの設定 ---
  const X = 2.45, w1 = (x, lit, o) => ({ x, y: 1.72, w: 1.75, h: 1.6, lit, f: '1階', ...o }), w2 = (x, lit) => ({ x, y: 4.25, w: 1.7, h: 1.6, lit, f: '2階' }), w3 = lit => ({ x: 0, y: 6.45, w: 1.5, h: 1.5, lit, round: true, f: '屋根裏' });
  const keyOf = n => n === 1 ? 'A' : n % 2 ? 'C' : 'B', SIDE = .5, tree = s => [s * (1.25 - SIDE), -8, 3.5, 1.25], man = s => [s * (1.2 - SIDE), -7.8, 1.2];
  // 家の絵が決まっているので、窓の並びは 左下・右下・左上・右上・屋根裏 の順に固定
  const plan = n => {
    let c; const five = a => [w1(-X, a[0]), w1(X, a[1]), w2(-X, a[2]), w2(X, a[3]), w3(a[4])];
    if (n === 1) c = { wins: [w1(-X, 1, { w: 2 }), w1(X, 1, { w: 2 })] };
    else if (n === 2) c = { wins: five([1, 0, 0, 1, 0]) };
    else if (n === 3) c = { wins: five([0, 1, 1, 0, 0]), trees: [tree(1)] };
    // 新しいことは1軒に1つずつ：4 弱い風、5 雪だるまと屋根裏、6 木と風
    else if (n === 4) c = { wins: five([0, 1, 1, 0, 0]), wind: 1.2 };
    else if (n === 5) c = { wins: five([1, 1, 0, 0, 1]), man: man(-1) };
    else if (n === 6) c = { wins: five([0, 1, 0, 1, 0]), trees: [tree(-1)], wind: -1.2 };
    else {   // 7軒目から：風は少しずつ強く（最大2）。じゃま物のすぐ後ろの窓は、風と重なるとむずかしすぎるので明かりをつけない
      const s = Math.random() < .5 ? -1 : 1, both = n >= 10 && Math.random() < .5, kind = Math.random() < .6, ts = both || kind ? [tree(s)] : [], mn = both ? man(-s) : kind ? null : man(s), max = Math.min(2, 1 + (n - 6) * .12);
      const free = [0, 1, 2, 3, 4].filter(i => !(i < 2 && (both || (i ? 1 : -1) === s))).sort(() => Math.random() - .5), on = [0, 0, 0, 0, 0]; free.slice(0, Math.random() < .5 ? 2 : 3).forEach(i => on[i] = 1);
      c = { wins: five(on), wind: (Math.random() < .5 ? -1 : 1) * (.7 + Math.random() * (max - .7)), trees: ts, man: mn };
    }
    const key = keyOf(n); c.wins.forEach((w, i) => w.kid = i + n); return Object.assign({ W: 8, key, D: window.ART['win' + key].D, wind: 0, trees: [], man: null, no: n }, c);
  };

  // --- 状態 ---
  const MAX = 5, G = { thrown: false, mode: 'title', stage: 1, got: 0, pts: 0, miss: 0, streak: 0, best: +store.get('sf-best') || 0, done: [] };
  let cfg, house, props = [], shards = [], lie = null, fly = null, tl = 0, slow = 0, view = null, pose = 'idle', clock = 0, sensI = +(store.get('sf-sens') ?? 1), body = null, headOff = null, wind = 0, rank = null;
  const sens = [['よわめ', .72], ['ふつう', 1], ['つよめ', 1.4]]; if (!sens[sensI]) sensI = 1;

  const lit = () => house.userData.wins.filter(w => w.cfg.lit), left = () => lit().filter(w => !w.broken);
  function build() {
    [house, ...props, ...shards.map(s => s.mesh)].forEach(o => { if (o) { scene.remove(o); S.dispose(o); } }); props = []; shards = []; headOff = lie = null; lamp.intensity = 0;
    cfg = plan(G.stage); wind = cfg.wind; house = S.house(cfg.key, cfg.wins); scene.add(house); const L = cfg.wins.filter(w => w.lit); lamp.position.set(L.reduce((s, w) => s + w.x, 0) / L.length, 2.6, -cfg.D + 1.8); lamp.intensity = 5;
    cfg.trees.forEach(t => { const o = S.cut('tree', t[1], t[0] < 0); o.position.x -= Math.sign(t[0]) * SIDE; o.renderOrder = 8; o.userData.tree = t; scene.add(o); props.push(o); });
    if (cfg.man) { const o = S.cut('man', cfg.man[1], cfg.man[0] < 0); o.position.x -= Math.sign(cfg.man[0]) * SIDE; o.renderOrder = 9; o.userData.man = cfg.man; o.userData.head = 1; scene.add(o); props.push(o); }
    hold = null; hush(); santa.play('idle', { fade: 0, from: 1 }); deer.play('d_idle', { fade: 0 }); scold('show', G.mode === 'title' ? 1 : .7); zones(); ready(); hud(); resize();
  }
  function ready() { fly = null; body = null; view = null; pose = 'idle'; handK = 0; trailA = 0; path = []; blob.visible = true; if (G.mode !== 'title') G.mode = 'aim'; }
  // 強さの目もり：いまの家で、まっすぐ投げたときに窓の高さへ届く範囲
  function zones() {
    const rows = {}; left().forEach(w => rows[w.cfg.f] = w.cfg); const hs = []; for (let i = 0; i <= 50; i++) hs.push(F.height(i / 50));
    $('zones').innerHTML = Object.entries(rows).map(([f, w]) => { const r = w.h / 2 - .1, ok = hs.map((h, i) => Math.abs(h - w.y) < r ? i : -1).filter(i => i >= 0); if (!ok.length) return ''; const a = ok[0] * 2, b = ok.at(-1) * 2; return `<i style="bottom:${a}%;height:${b - a}%"></i><span style="bottom:${(a + b) / 2}%">${f}</span>`; }).join('');
  }
  function hud() {
    $('n').textContent = G.got; $('pts').textContent = G.pts + '点'; $('stage').textContent = G.stage + '軒目'; $('rest').textContent = 'あと' + left().length + '部屋';
    $('lives').innerHTML = Array.from({ length: MAX }, (_, i) => `<svg class="${i < MAX - G.miss ? '' : 'off'}" viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="#d4222b"/><path d="M17 2v30M2 17h30" stroke="#fff" stroke-width="5"/><circle cx="17" cy="17" r="4.5" fill="#ffd166"/></svg>`).join(''); $('lives').setAttribute('aria-label', `残り${MAX - G.miss}回`);
    const a = Math.abs(wind); $('wind').innerHTML = a ? `風 ${a.toFixed(1)}m<svg viewBox="0 0 46 18" style="transform:scaleX(${wind > 0 ? 1 : -1})"><path d="M2 9h${(16 + a * 4.5).toFixed(0)}m-8-7l8 7-8 7" fill="none" stroke="#ffd166" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>` : '';
  }
  const say = (a, b, bad) => { const p = $('pop'); p.className = 'pop'; p.children[0].textContent = a; p.children[1].textContent = b; void p.offsetWidth; p.className = 'pop on' + (bad ? ' bad' : ''); clearTimeout(say.t); say.t = setTimeout(() => p.className = 'pop', 1900); };

  // --- カメラ ---
  // 目の位置は固定。画面に入れる範囲（傾き）を動かして、寄ったり引いたりする
  let vw = 1, vh = 1, res = 1; const v0 = { x: 0, y: -.1, h: 1 }, vNow = { x: 0, y: -.1, h: 1 }, FU = S.FULL;
  const base = () => { const a = vw / vh; let w = Math.max(.54, .88 * a), h = w / a; if (h > FU[3] - FU[2]) { h = FU[3] - FU[2]; w = h * a; } if (w > FU[1] - FU[0]) { w = FU[1] - FU[0]; h = w / a; } v0.h = h; v0.x = 0; v0.y = (h <= .88 ? .335 - h : Math.max(FU[2], -.545 - (h - .88) * .25)) + h / 2; return v0; };
  const frameTo = v => { const a = vw / vh, h = Math.min(v.h, FU[3] - FU[2], (FU[1] - FU[0]) / a), w = h * a, x = clamp(v.x, FU[0] + w / 2, FU[1] - w / 2), y = clamp(v.y, FU[2] + h / 2, FU[3] - h / 2), n = .1; cam.projectionMatrix.makePerspective((x - w / 2) * n, (x + w / 2) * n, (y + h / 2) * n, (y - h / 2) * n, n, 400); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld(); };
  const tan = p => [(p[0] - S.EYE[0]) / (S.EYE[2] - p[2]), (p[1] - S.EYE[1]) / (S.EYE[2] - p[2])];
  function resize() {
    vw = box.clientWidth || 1; vh = box.clientHeight || 1; const dpr = Math.min(window.devicePixelRatio || 1, 2), g = Math.max(.75, dpr * res); gl.setPixelRatio(g); gl.setSize(vw, vh, false); post.size(gl.domElement.width, gl.domElement.height); snow.mesh.material.uniforms.h.value = bits.mesh.material.uniforms.h.value = gl.domElement.height; const k = $('ink'); k.width = vw * dpr; k.height = vh * dpr; k.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const ro = new ResizeObserver(resize); ro.observe(box);
  const aimCam = () => frameTo(base());
  const toScreen = (x, y, z) => { V.set(x, y, z).project(cam); return [(V.x + 1) / 2 * vw, (1 - V.y) / 2 * vh]; };

  // --- スワイプ ---
  let pts = null, pid = null, ghost = 0, ghostPts = [];
  // 強さは、指がいちばん速く動いた瞬間（0.07秒ぶん）の速さで決める。画面の大きさがちがっても同じ感じになるよう、絵の大きさでそろえる
  const SP0 = 300, SP1 = 2700, unit = () => vh / base().h / 750, need = p => (SP0 + SP1 * p) * unit() / sens[sensI][1];
  const speed = a => { let best = 0; for (let i = 0, j = 0, len = 0; j < a.length - 1; j++) { len += Math.hypot(a[j + 1].x - a[j].x, a[j + 1].y - a[j].y); while (i < j && a[j + 1].t - a[i + 1].t >= 70) { len -= Math.hypot(a[i + 1].x - a[i].x, a[i + 1].y - a[i].y); i++; } best = Math.max(best, len / Math.max(50, a[j + 1].t - a[i].t)); } return best * 1000; };
  const read = list => {   // 点の並び → 強さと、線の形
    if (!list || list.length < 2) return null; let i0 = 0; list.forEach((p, i) => { if (p.y > list[i0].y + 2) i0 = i; }); const a = list.slice(i0); if (a.length < 2) return null;
    const s = a[0], e = a.at(-1), dx = e.x - s.x, dy = s.y - e.y; return { a, dx, dy, ch: Math.hypot(dx, dy), power: clamp((speed(a) / unit() * sens[sensI][1] - SP0) / SP1, 0, 1) };
  };
  // なぞった点の並びを、なめらかな1本の線（高さごとの横位置）にする。指の細かいふるえは消え、曲がり具合は残る
  const shape = s => {
    const S = s.dy, q = [], m = [0, 0, 0, 0, 0], r = [0, 0, 0]; let n = 0;
    for (let i = 1; i < s.a.length; i++) { const A = s.a[i - 1], B = s.a[i], l = Math.hypot(B.x - A.x, B.y - A.y), c = Math.max(1, Math.ceil(l / 4)); for (let k = 1; k <= c; k++) q.push([(s.a[0].y - lerp(A.y, B.y, k / c)) / S, lerp(A.x, B.x, k / c) - s.a[0].x, l / c]); }
    for (const [h, x, w] of q) { n += w; for (let k = 0, p = w; k < 5; k++, p *= h) { m[k] += p; if (k < 3) r[k] += p * x; } }
    const det = (a, b, c, d, e, f, g, h, i) => a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g), D = det(m[0], m[1], m[2], m[1], m[2], m[3], m[2], m[3], m[4]);
    let c0 = 0, c1 = s.dx, c2 = 0; if (Math.abs(D) > 1e-9 * n ** 3) { c0 = det(r[0], m[1], m[2], r[1], m[2], m[3], r[2], m[3], m[4]) / D; c1 = det(m[0], r[0], m[2], m[1], r[1], m[3], m[2], r[2], m[4]) / D; c2 = det(m[0], m[1], r[0], m[1], m[2], r[1], m[2], m[3], r[2]) / D; }
    const bow = Math.abs(c2) / 4 / s.ch, keep = clamp((bow - .012) / .02, 0, 1), l2 = clamp(c2 * keep, -1.4 * s.ch, 1.4 * s.ch), e = c0 + c1 + c2, x0 = c0 * keep; c0 = x0; c1 = e - x0 - l2; c2 = l2;
    // 指を離した先は、そのままの向きでまっすぐのばす
    return y => { const h = (s.a[0].y - y) / S; return s.a[0].x + (h <= 1 ? c0 + c1 * h + c2 * h * h : c0 + c1 + c2 + (c1 + 2 * c2) * (h - 1)); };
  };
  const push = e => { const r = box.getBoundingClientRect(), l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (l.length ? l : [e]).forEach(c => pts.push({ x: c.clientX - r.left, y: c.clientY - r.top, t: c.timeStamp || e.timeStamp })); };
  box.addEventListener('pointerdown', e => { if (e.target.closest('button,#over') || pts || (G.mode !== 'aim' && G.mode !== 'title')) return; wake(); pid = e.pointerId; try { box.setPointerCapture(pid); } catch { } pts = []; push(e); box.classList.add('drag'); santa.prime(); });
  box.addEventListener('pointermove', e => { if (pts && e.pointerId === pid) { push(e); if (Math.hypot(pts.at(-1).x - pts[0].x, pts.at(-1).y - pts[0].y) > 8) santa.wind(); } });
  const end = e => {
    if (!pts || e.pointerId !== pid) return; if (e.type === 'pointerup') { wake(); const last = pts.at(-1), r = box.getBoundingClientRect(); if (Math.hypot(e.clientX - r.left - last.x, e.clientY - r.top - last.y) > 1) push(e); }
    const s = read(pts), far = Math.hypot(pts.at(-1).x - pts[0].x, pts.at(-1).y - pts[0].y); ghostPts = pts; ghost = 1; pts = null; box.classList.remove('drag'); $('fill').style.height = 0; if (e.type !== 'pointerup' || far < 30) { santa.unwind(); return; }
    if (!s || s.ch < 30 || s.dy < s.ch * .3) { santa.unwind(); say('上へスワイプ', '家にむかって、指をはらうように', true); return; } shoot(s);
  };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  box.addEventListener('contextmenu', e => e.preventDefault());

  // なぞった線のとおりに飛ばす。円盤の近くからなぞったときは線をその場所のまま、離れた所からなぞったときは線を円盤まで平行に動かして使う
  let route = null, routeA = 0;
  function shoot(s) {
    aimCam(); const o = toScreen(...F.P.start), f = shape(s), u1 = unit(), near = clamp((170 * u1 - Math.hypot(s.a[0].x - o[0], s.a[0].y - o[1])) / (70 * u1), 0, 1), mv = o[1] - s.a[0].y;
    const T0 = (X, Y) => { V.set(X / vw * 2 - 1, 1 - Y / vh * 2, .5).unproject(cam).sub(cam.position); return [-V.x / V.z, -V.y / V.z]; }, [u0, w0] = T0(...o), [ux, wx] = T0(o[0] + 1, o[1] - 1), px = ux - u0, py = wx - w0;
    const far = y => f(y - mv) + o[0] - f(o[1] - mv), end = Math.min(o[1] - 60 * u1, s.a.at(-1).y + mv * (1 - near)), gap = o[0] - f(o[1]);
    const X = y => { const k = clamp((o[1] - y) / (o[1] - end), 0, 1); return near ? lerp(far(y), f(y) + gap * (1 - k) ** 2, near) : far(y); };
    const lim = 8 / (cfg.D + S.EYE[2]), line = w => clamp(u0 + (X(o[1] - (w - w0) / py) - o[0]) * px, -lim * 1.6, lim * 1.6), L = F.trace(s.power, line, cfg.D, S.EYE);
    const we = (F.height(s.power) - S.EYE[1]) / (cfg.D + S.EYE[2]); route = Array.from({ length: 41 }, (_, i) => { const w = lerp(w0, we, i / 40); return [o[0] + (line(w) - u0) / px, o[1] - (w - w0) / py]; }); routeA = 0;
    launch(L);
  }
  // スワイプが決まると、ふりかぶって投げる動きに入り、手を離すコマで円盤が飛び出す
  function launch(L) {
    if (G.mode === 'title') { $('title').classList.add('off'); box.classList.remove('wait'); } G.mode = 'throw'; G.thrown = true; hold = L; hush(); $('mark').style.display = 'block'; $('mark').style.bottom = `calc(${L.power * 100}% - 2px)`; santa.throw(release, () => sfx('throw'), L.power);
  }
  function release() {
    if (!hold) return; const L = hold; hold = null; G.mode = 'fly'; fly = F.launch(L.power, L.yaw, L.pitch, L.bank, L.nose); fly.power = L.power; path = [fly.p.slice()]; disc.position.set(...HAND); nv.set(...fly.n); trailA = 1; pose = 'rel'; tl = 0; handK = 1; deer.play('d_look', { fade: .16, from: .06 });
  }

  // --- 当たり判定 ---
  const inPoly = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  const NECK = 1.77, RX = .3, RY = .07, SLED = -3.9;   // 雪だるまの首の高さ／当たりに使う円盤の大きさ／そりの奥行き
  // 木や雪だるまの絵に、円盤が重なっているか（絵の置き場所を SIDE だけ内側へずらしたぶんも合わせる）
  const block = (p, x, y) => { const t = p.userData.tree || p.userData.man, tree = !!p.userData.tree; return !!t && S.cover(tree ? 'tree' : 'man', t[1], t[0] < 0, x + Math.sign(t[0]) * SIDE, y, RX, RY, p.material.uniforms.y.value.y) > .34; };
  // 物に当たったら、その手前ではね返って落ちる
  const bounce = (s, x, y, z) => { s.p = [x, y, z + .14]; s.v = [s.v[0] * .5, 0, Math.abs(s.v[2]) * .4]; };
  function check(o, s) {
    const [x, y, z] = s.p, at = q => { const k = (q - o[2]) / (z - o[2]); return o[2] > q && z <= q ? [o[0] + (x - o[0]) * k, o[1] + (y - o[1]) * k] : null; };
    for (const p of props) {
      const t = p.userData.tree, m = p.userData.man, c = (t || m) && at((t || m)[1]); if (!c || !block(p, ...c)) continue; const [cx, cy] = c, cz = (t || m)[1];
      burst(cx, cy, cz + .2); if (t) { bounce(s, cx, cy, cz); return fail('木にひっかかった', 'スワイプを曲げて、木をよけてみよう', 'snow'); }
      if (cy > NECK - .05 && p.userData.head) { p.userData.head = 0; const R = window.ART.man.rect, d = S.EYE[2] - m[1], cut = ((NECK - S.EYE[1]) / d - R[2]) / (R[3] - R[2]), h = S.cut('man', m[1], m[0] < 0), hy = 2.08; p.material.uniforms.y.value.set(0, cut); h.material.uniforms.y.value.set(cut, 1); h.geometry.translate(-m[0] - Math.sign(m[0]) * SIDE, -hy, -m[1]); h.position.set(m[0], hy, m[1]); h.renderOrder = 9; scene.add(h); props.push(h); headOff = lie = { o: h, v: [s.v[0] * .4, 3.2, s.v[2] * .3], r: .34 }; }
      bounce(s, cx, cy, cz); return fail('雪だるまに命中', 'ごめんね。曲げてよけてみよう', 'snow');
    }
    // 地面に転がった雪だるまの頭と、左に止めてあるそり
    if (lie && !headOff) { const h = lie.o.position, c = at(h.z); if (c && Math.hypot(c[0] - h.x, c[1] - h.y) < lie.r + .15) { burst(...c, h.z + .2); bounce(s, ...c, h.z); return fail('転がった頭に当たった', 'もっと速くスワイプしてみよう', 'snow'); } }
    { const c = at(SLED); if (c && c[0] < -3.6 && c[0] > -6.8 && c[1] < (c[0] < -4.2 && c[0] > -5.3 ? 1.7 : 1.2)) { bounce(s, ...c, SLED); return fail('そりにぶつかった', '家の窓をねらってみよう', 'thud'); } }
    if (o[2] > -cfg.D && z <= -cfg.D) {
      const k = (-cfg.D - o[2]) / (z - o[2]), hx = o[0] + (x - o[0]) * k, hy = o[1] + (y - o[1]) * k;
      if (hy > .1) for (const w of house.userData.wins) { const c = w.cfg, dx = hx - c.x, dy = hy - c.y; if (c.round ? Math.hypot(dx, dy) < c.w / 2 + .14 : Math.abs(dx) < c.w / 2 + .12 && Math.abs(dy) < c.h / 2 + .12) return smash(w, dx, dy, s); }
      const U = house.userData, wall = U.sil; if ([0, -.2, .2].some(q => inPoly(wall, hx + q, hy))) {
        s.p = [hx, hy, -cfg.D + .1]; s.v[2] *= -.28; s.v[0] *= .4; s.v[1] *= .15; burst(hx, hy, -cfg.D + .25, .5);
        const t = left().map(w => w.cfg).sort((a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy))[0], dx = t.x - hx, dy = t.y - hy, a = []; if (Math.abs(dx) > t.w / 2) a.push(dx > 0 ? 'もう少し右へ' : 'もう少し左へ'); if (Math.abs(dy) > t.h / 2) a.push(dy > 0 ? 'もう少し速く' : 'もう少しゆっくり');
        return fail(hx > 1.4 && hx < 2.6 && hy > U.under(hx) + U.snow ? 'えんとつにゴツン' : hy > U.under(hx) ? 'やねにゴツン' : 'かべにゴツン', a.join('、') || 'おしい！', 'thud');
      }
    }
    if (y < .09) { s.p[1] = .09; burst(x, .05, z, 1.2); return z < -cfg.D ? fail('とおりすぎた', '家をねらって、もう一度', 'snow') : fail('雪にボフッ', 'もっと速くスワイプしてみよう', 'snow'); }
    if (z < -cfg.D - 7 || Math.abs(x) > 15 || s.t > 4.5) return fail('とんでいった', y > 5 ? 'もう少しゆっくりでも届きます' : '家の窓をねらってみよう', '');
  }
  function fail(a, b, snd) { G.mode = 'after'; G.miss++; G.streak = 0; tl = 0; body = { p: fly.p, v: fly.v.map(v => v * .35), n: fly.n, floor: fly.p[2] < -cfg.D + 1 && Math.abs(fly.p[0]) < 1.1 ? .2 : .09 }; if (a === 'とんでいった') body = null; if (snd === 'thud') body.v = fly.v.slice(); fly = null; pose = 'sad'; if (G.miss < MAX) scold('blame'); else { santa.play('sad', { fade: .2 }); later(.5, () => sulk(true)); } if (snd) sfx(snd); if (snd === 'thud') view = null; say(a, b, true); G.next = 1.75; hud(); save(); return true; }
  function smash(w, hx, hy, s) {
    const c = w.cfg, was = w.broken, d = Math.hypot(hx, hy); G.mode = 'after'; tl = 0; fly = null; const ax = hx, ay = hy; hx = clamp(hx, -c.w / 2 + .3, c.w / 2 - .3); hy = clamp(hy, -c.h / 2 + .2, c.h / 2 - .2);
    body = { p: [c.x + ax, c.y + ay, -cfg.D - .1], v: s.v.map(v => v * .3), n: s.n, floor: c.y - c.h / 2 - .02, room: w }; const q = cfg.D + 5.6, a = vw / vh; view = calm ? null : { x: c.x / q, y: (c.y - 2.75) / q, h: Math.max(.2, .2 / a) };
    if (!was) {
      w.broken = true; w.pane.visible = false; slow = calm ? 0 : .42; sfx('glass'); deer.play('d_jump', { fade: .06 });
      S.gu.w.value.set(1, .6, .28).multiplyScalar(c.lit ? 1 : .02);
      S.fracture(w.poly, hx, hy, Math.max(c.w, c.h)).forEach(f => { f.mesh.position.set(c.x + f.x, c.y + f.y, -cfg.D - .05); scene.add(f.mesh); if (f.edge && f.d > .3 && Math.random() < .62) { f.mesh.rotation.set((Math.random() - .5) * .06, (Math.random() - .5) * .06, 0); shards.push({ mesh: f.mesh, rest: true }); return; } const near = 1 / (.35 + f.d), dir = Math.random() < .5 ? 1 : -1; shards.push({ mesh: f.mesh, wait: f.d * .07 + (f.d > .7 ? Math.random() * .7 : 0), v: [(f.x - hx) * 2.6 + (Math.random() - .5) * 1.4, (f.y - hy) * 2.2 + Math.random() * 1.6, dir * (.8 + Math.random() * 1.9) * Math.min(near, 2) * 1.05], w: [Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 10 - 5], floor: dir > 0 ? .0 : c.y - c.h / 2, back: dir < 0 }); });
      emit(c.x + hx, c.y + hy, -cfg.D + .05, 70, { v: 2, up: .6, vz: 1, s: .012, life: 1, g: 8, c: c.lit ? [[1.6, 1.2, .7], [.8, .9, 1]] : [[.5, .6, .8]] });
    }
    w.folk.visible = true; w.pop = 0; w.mad = !c.lit;
    if (c.lit && !was) {
      const a = path[0], e = [c.x + hx, 0, -cfg.D]; let dev = 0; path.forEach(p => { const k = (p[2] - a[2]) / (e[2] - a[2]); dev = Math.max(dev, Math.abs(p[0] - lerp(a[0], e[0], k))); });
      const cv = dev > .7 ? Math.round(clamp(dev * 40, 20, 100) / 10) * 10 : 0, ct = d < .32 ? 50 : 0, st = Math.min(G.streak, 5) * 10, p = 100 + cv + ct + st, note = []; G.streak++; G.got++; G.pts += p; if (cv) note.push('カーブ +' + cv); if (ct) note.push('まんなか +50'); if (st) note.push('れんぞく +' + st);
      say('とどいた！', '+' + p + '点' + (note.length ? '（' + note.join('・') + '）' : '')); pose = 'cheer'; santa.play('cheer', { fade: .2 }); later(1.9, () => sulk(false)); sfx('yay'); G.next = 2.3; zones(); hud(); save(); return true;
    }
    G.miss++; G.streak = 0; pose = 'sad'; santa.play('sad', { fade: .2 }); later(1.7, () => sulk(true)); later(4.1, () => sulk(false)); G.next = 2.1; if (c.lit) say('もうとどけた部屋', '明かりの残る窓をねらおう', true); else { sfx('cat'); say('るすの部屋だった', was ? 'ネコがまた怒っている' : 'ネコが怒っている', true); } hud(); save(); return true;
  }
  function advance() {
    if (G.miss >= MAX) { G.mode = 'over'; sfx('over'); const nb = G.pts > G.best; if (nb) { G.best = G.pts; store.set('sf-best', G.best); } $('on').textContent = G.got; $('op').textContent = `${G.pts}点・${G.stage}軒目まで`; $('oq').textContent = G.got ? '「来年は、もっと早く走ります…」' : '「やっぱり、ぼくのせいですか…」'; $('ob').textContent = nb ? 'じこベスト更新！' : `じこベスト ${G.best}点`; $('over').classList.add('on'); $('again').focus({ preventScroll: true }); save(); return; }
    if (!left().length) return go(G.stage + 1, true); ready();
  }
  // 次の家へ。いまの画面を写し取り、薄くしながら新しい家を見せる
  let tipT = 0; const tip = (t, ms = 4500) => { $('tip').textContent = t; clearTimeout(tipT); if (t) tipT = setTimeout(() => $('tip').textContent = '', ms); };
  async function go(n, clear) {
    G.mode = 'go'; for (; ;) { try { await S.load(artOf(keyOf(n))); break; } catch { tip('絵を読みこめませんでした。通信を確認しています…', 9000); await new Promise(k => setTimeout(k, 2000)); } }
    const f = $('fade'), v = gl.domElement; f.width = v.width; f.height = v.height; draw(); f.getContext('2d').drawImage(v, 0, 0); f.style.transition = 'none'; f.style.opacity = 1; void f.offsetWidth; f.style.transition = ''; f.style.opacity = 0;
    const heal = clear && G.miss > 0; if (heal) G.miss--; $('heal').className = ''; G.stage = n; build(); if (heal) { $('lives').children[MAX - 1 - G.miss].classList.add('back'); $('heal').className = ''; void $('heal').offsetWidth; $('heal').className = 'on'; } Object.assign(vNow, base()); G.mode = 'aim'; sfx('bell'); tip({ 2: '明かりのついた窓だけをねらおう', 3: '木をよけるように、線を曲げてなぞろう', 4: '弱い風がふいてきた。矢印と反対へ、少しずらそう', 5: '雪だるまも、線を曲げてよけよう' }[n] || ''); save();
  }
  $('again').onclick = () => { wake(); $('over').classList.remove('on'); Object.assign(G, { got: 0, pts: 0, miss: 0, streak: 0, thrown: false }); $('mark').style.display = 'none'; go(1); };
  const lab = () => { $('snd').textContent = '音 ' + (sound ? 'あり' : 'なし'); $('snd').setAttribute('aria-pressed', sound); $('sens').textContent = '感度 ' + sens[sensI][0]; };
  $('snd').onclick = () => { sound = !sound; store.set('sf-sound', sound ? 1 : 0); if (sound) wake(); else if (ac) ac.suspend(); lab(); };
  $('sens').onclick = () => { sensI = (sensI + 1) % 3; store.set('sf-sens', sensI); lab(); }; lab();
  let snap = {}; const save = () => { snap = { stage: G.stage, got: G.got, pts: G.pts, miss: G.miss, streak: G.streak, play: G.mode !== 'title' && G.miss < MAX, done: house.userData.wins.map((w, i) => w.broken ? i : -1).filter(i => i >= 0) }; }; window.claude?.hot?.snapshot(() => snap);

  // --- 手書きの線（指の跡と、始める前のお手本） ---
  const line = (c, a, col, al) => { if (a.length < 2) return; c.lineCap = c.lineJoin = 'round'; for (let i = 1; i < a.length; i++) { c.globalAlpha = al * i / a.length; c.strokeStyle = col; c.lineWidth = 3 + 9 * i / a.length; c.beginPath(); c.moveTo(a[i - 1].x, a[i - 1].y); c.lineTo(a[i].x, a[i].y); c.stroke(); } c.globalAlpha = 1; };
  // 1軒目の見本：次にねらう窓までの点線と、ちょうどよい速さで動く丸
  let demo = null, demoA = 0, demoT = 0;
  function sample(c, dt) {
    const w = left()[0]?.cfg; if (!w) return; if (demo?.w !== w) { let best = 0, e = 9; for (let i = 0; i <= 100; i++) { const d = Math.abs(F.height(i / 100) - w.y); if (d < e) { e = d; best = i / 100; } } demo = { w, p: best }; demoA = demoT = 0; }
    demoA = Math.min(1, demoA + dt * 3); demoT += dt; const s = toScreen(...F.P.start), t = toScreen(w.x, w.y, -cfg.D), L = Math.hypot(t[0] - s[0], t[1] - s[1]), at = k => [lerp(s[0], t[0], k), lerp(s[1], t[1], k)], a = at(26 / L), b = at(1 - 6 / L);
    c.save(); c.lineCap = 'round'; for (const [col, wd] of [['#0b1828', 8], ['#ffffff', 4.5]]) { c.globalAlpha = demoA * (wd > 6 ? .45 : .95); c.strokeStyle = col; c.lineWidth = wd; c.setLineDash([.1, 13]); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); } c.setLineDash([]); c.lineWidth = 3.5; c.strokeStyle = '#ffd166'; c.beginPath(); c.arc(...t, 15, 0, 7); c.stroke();
    if (!calm) { const d = 1.5 * L / need(demo.p), u = demoT % (d + 1.5), k0 = clamp((u - .35) / d, 0, 1), k = k0 * k0 * (3 - 2 * k0), f = clamp(u / .25, 0, 1) * clamp((d + 1.05 - u) / .3, 0, 1); if (f > 0) { const [x, y] = at(k); c.globalAlpha = demoA * f; c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 11, 0, 7); c.fill(); c.lineWidth = 2; c.strokeStyle = '#0b182888'; c.stroke(); } }
    c.restore();
  }
  function drawInk(dt) {
    const c = $('ink').getContext('2d'); c.clearRect(0, 0, vw, vh); if (pts) { line(c, pts, '#ffffff', .9); const s = read(pts); if (s && s.ch > 12) $('fill').style.height = s.power * 100 + '%'; } else if (ghost > 0) { ghost -= dt * 2.6; line(c, ghostPts, '#ffffff', Math.max(0, ghost) * .8); }
    // 投げたあとは、円盤がたどる線を見せておく
    if (route) { const on = G.mode === 'throw' || G.mode === 'fly'; routeA = clamp(routeA + dt * (on ? 6 : -5), 0, 1); if (!on && !routeA) route = null; else { c.save(); c.lineCap = 'round'; for (const [col, wd, al] of [['#0b1828', 6, .3], ['#ffffff', 3, .7]]) { c.globalAlpha = al * routeA; c.strokeStyle = col; c.lineWidth = wd; c.setLineDash([.1, 9]); c.beginPath(); route.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); } c.restore(); } }
    if (G.stage === 1 && !pts && (G.mode === 'title' || G.mode === 'aim')) sample(c, dt);
  }

  // --- 毎フレーム ---
  let acc = 0, prev = 0, up = new T.Vector3(0, 1, 0), nv = new T.Vector3(), spin = 0;
  function tick(dt0) {
    clock += dt0; for (const p of plans.filter(p => p.t <= clock)) { plans.splice(plans.indexOf(p), 1); p.fn(); } if (talkEl.className && clock > talkT) talk();
    if ((G.mode === 'title' || G.mode === 'aim' && !G.thrown) && !pts && santa.clip === 'idle' && !plans.length) { if ((quiet += dt0) > (G.mode === 'title' ? 3.2 : 7)) scold('show'); } else quiet = 0;
    if (talkEl.className) {
      const a = toScreen(-.02, .56, .3), w = talkEl.offsetWidth / 2, h = talkEl.offsetHeight, low = a[1] + h + 10 > vh, b = low && toScreen(1.05, 1.62, .3); talkEl.classList.toggle('side', !!low);   // 低い画面では、2人を隠さないように横へ出す
      talkEl.style.transform = low ? `translate(${Math.min(b[0], vw - 2 * w - 10).toFixed(1)}px,${Math.min(b[1], vh - h - 66).toFixed(1)}px)` : `translate(${clamp(a[0] - w, 10, vw - 2 * w - 10).toFixed(1)}px,${a[1].toFixed(1)}px)`;
    }
    let dt = dt0; if (slow > 0) { slow -= dt0; dt *= .22; }
    if (fly) { acc += dt; while (acc > F.P.dt && fly) { acc -= F.P.dt; const o = fly.p.slice(); F.step(fly, F.P.dt, wind); path.push(fly.p.slice()); if (check(o, fly)) break; } if (fly) { disc.position.set(...fly.p); nv.set(...fly.n); spin -= fly.spin * dt * 13; } }
    else if (body) {
      const b = body, r = b.room; b.v[1] -= 9 * dt; for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt; if (b.p[1] < b.floor + .05) { b.p[1] = b.floor + .05; b.v[1] = Math.abs(b.v[1]) * .28; b.v[0] *= .9 ** (dt * 60); b.v[2] *= .9 ** (dt * 60); }
      if (r) { b.p[2] = clamp(b.p[2], -cfg.D - 1.5, 0); b.p[0] = lerp(b.p[0], clamp(b.p[0], r.cfg.x - r.cfg.w / 2 + .2, r.cfg.x + r.cfg.w / 2 - .2), 1 - Math.exp(-dt * 14)); } nv.lerp(up, 1 - Math.exp(-dt * 5)).normalize(); spin += dt * 5 * Math.exp(-tl * 2); disc.position.set(...b.p);
    }
    if (G.mode === 'after' && (tl += dt0) > G.next) advance();
    // 手から離れた直後は、手の位置から飛ぶ道すじへなめらかに寄せる
    if (handK > 0 && fly) { handK *= Math.exp(-dt * 26); const st = F.P.start; for (let i = 0; i < 3; i++) disc.position.setComponent(i, disc.position.getComponent(i) + (HAND[i] - st[i]) * handK); }
    santa.update(calm && santa.clip === 'idle' ? 0 : dt0); deer.update(calm && deer.clip === 'd_idle' ? 0 : dt0);
    disc.quaternion.setFromUnitVectors(up, nv).multiply(Q.setFromAxisAngle(up, spin)); disc.visible = !!(fly || body); blob.position.x = disc.position.x; blob.position.z = disc.position.z; blob.visible = disc.visible && disc.position.z > -cfg.D; blob.scale.setScalar(clamp(.8 + disc.position.y * .16, .8, 1.8)); blob.material.uniforms.o.value = clamp(.62 - disc.position.y * .1, .12, .6);
    // 光の帯
    if (G.mode === 'after') trailA = Math.max(0, trailA - dt0 * 1.8); trail.visible = trailA > 0 && path.length > 2; if (trail.visible) { const n = path.length; for (let i = 0; i < TR; i++) { const f = i / (TR - 1) * (n - 1), a = path[Math.floor(f)], b = path[Math.min(n - 1, Math.floor(f) + 1)], k = f % 1, w = .015 + .06 * i / TR, x = lerp(a[0], b[0], k), y = lerp(a[1], b[1], k), z = lerp(a[2], b[2], k), al = trailA * (.02 + .2 * i / TR); tPos.set([x - w, y, z, x + w, y, z], i * 6); tCol.set([.75, .62, .42, al, .6, .66, .75, al], i * 8); } tg.attributes.position.needsUpdate = tg.attributes.color.needsUpdate = true; }
    // ガラス片
    for (const s of shards) { if (s.rest) continue; if (s.wait > 0) { s.wait -= dt; continue; } s.v[1] -= 9 * dt; const p = s.mesh.position; p.x += s.v[0] * dt; p.y += s.v[1] * dt; p.z += s.v[2] * dt; if (s.back) p.z = Math.max(p.z, -cfg.D - 1.7); s.mesh.rotation.x += s.w[0] * dt; s.mesh.rotation.y += s.w[1] * dt; s.mesh.rotation.z += s.w[2] * dt; if (p.y < s.floor + .03) { p.y = s.floor + .03; if (Math.abs(s.v[1]) < 1.2) { s.rest = true; s.mesh.rotation.x = Math.PI / 2; s.mesh.rotation.y = 0; } else { s.v[1] *= -.25; s.v[0] *= .5; s.v[2] *= .5; } } }
    if (headOff) { const h = headOff, p = h.o.position; h.v[1] -= 9 * dt; p.x += h.v[0] * dt; p.y += h.v[1] * dt; p.z = Math.max(p.z + h.v[2] * dt, -cfg.D + .4); h.o.rotation.z -= dt * 3.2 * Math.sign(h.v[0] || 1); if (p.y < h.r) { p.y = h.r; h.v[1] = Math.abs(h.v[1]) * .35; h.v[0] *= .7; h.v[2] *= .7; if (Math.abs(h.v[1]) < .4) headOff = null; } }
    house.userData.wins.forEach((w, i) => { if (w.pop == null) return; w.pop += dt; const t = Math.max(0, w.pop - .16), k = 1 - Math.exp(-t * 6) * Math.cos(t * 11), hh = w.cfg.h / 2; w.folk.position.y = lerp(-hh - 1.2, -hh + (w.mad ? .04 : -.1), k) + (w.mad ? 0 : Math.abs(Math.sin(clock * 5 + i)) * .05); w.folk.rotation.z = w.mad ? 0 : Math.sin(clock * 5 + i) * .035; if (!w.mad && !w.party && t > .15) { w.party = true; emit(w.cfg.x, w.cfg.y + .1, -cfg.D + .15, 46, { v: 1.5, up: 1.7, vz: 1.1, g: 2.2, drag: 1.2, s: .045, life: 2.1, k: 2, c: [[.95, .6, .16], [.62, .03, .03], [.95, .6, .16], [.75, .72, .66]] }); } if (w.mad && w.pop > 3.2) w.folk.visible = false; });
    if (!calm && Math.random() < dt0 * 5) { const q = house.userData.smoke; emit(q.x, q.y, -cfg.D + q.z, 1, { v: .06, up: .55, vx: wind * .15 + .1, g: -.05, s: .55, life: 4.5, k: 1, a: .2, grow: 1.1, c: [[.3, .37, .48], [.24, .31, .42]] }); }
    for (let i = 0; i < BN; i++) { const b = bit[i], k = i * 4; if (b.life <= 0) { bits.col[k + 3] = 0; continue; } b.life -= dt; b.vy -= b.g * dt; const f = Math.exp(-b.drag * dt); b.vx *= f; b.vy *= f; b.vz *= f; b.x += b.vx * dt; b.y = Math.max(-.02, b.y + b.vy * dt); b.z += b.vz * dt; const q = Math.max(0, b.life / b.max); bits.pos.set([b.x, b.y, b.z], i * 3); bits.dat.set([b.s * (1 + b.grow * (1 - q)), b.k, b.k === 2 ? (b.r + (1 - q) * 1.4) % 1 : b.r], i * 3); bits.col.set([...b.c, b.a * (b.k === 1 ? Math.min(1, (1 - q) * 9) * q : Math.min(1, q * 3))], k); } bits.up();
    for (let i = 0; i < N; i++) { const k = i * 3; sp[k + 1] -= dt * (.6 + (i % 7) * .09); sp[k] += dt * (wind * .6 + Math.sin(clock + i) * .2); if (sp[k + 1] < -.3) sp[k + 1] = 13.7; if (sp[k] > 17) sp[k] -= 34; if (sp[k] < -17) sp[k] += 34; } snow.mesh.geometry.attributes.position.needsUpdate = true;
    // 窓に寄る間は、手前で窓を隠す木や雪だるまを透かす
    for (const o of props) { const q = o.userData.tree || o.userData.man && [o.userData.man[0], o.userData.man[1]], m = o.material.uniforms.o; if (!q) continue; const hide = view && tl < 1.75 && Math.abs(q[0] / (5.6 - q[1]) - view.x) < .16 && view.y < .12; m.value = lerp(m.value, hide ? .1 : 1, 1 - Math.exp(-dt0 * 8)); }
    // カメラ
    const b = { ...base() }; /* 飛んでいる間は動かさない（なぞった線と見くらべられるように） */ if (!fly && view && tl < 1.75) Object.assign(b, view); else if (!calm && G.mode === 'after' && !view && !body?.room) b.h *= .93; if (pose === 'cheer' && (!view || tl >= 1.75)) b.x += .035;
    const k = 1 - Math.exp(-dt0 * (view ? 5 : 5.5)); for (const c of ['x', 'y', 'h']) vNow[c] = lerp(vNow[c], b[c], k); const sh = calm ? 0 : .0016 * vNow.h; frameTo({ x: vNow.x + sh * (Math.sin(clock * .9) + .5 * Math.sin(clock * 2.3)), y: vNow.y + sh * Math.sin(clock * 1.3 + 1), h: vNow.h * (calm ? 1 : .994) });
    music(); drawInk(dt0);
  }
  // 重い端末では、描く細かさを自動で下げる
  let fN = 0, fT = 0; const draw = () => post.draw(scene, cam, clock);
  function frame(t) { const raw = t - prev, dt = Math.min(.05, raw / 1000 || .016); prev = t; if (raw < 200 && raw > 0) { fT += raw; if (++fN >= 45) { if (fT / fN > 27 && res > .5) { res *= .82; resize(); } fN = fT = 0; } } tick(dt); draw(); requestAnimationFrame(frame); }
  if (saved && saved.play) { Object.assign(G, { stage: saved.stage, got: saved.got, pts: saved.pts, miss: saved.miss, streak: saved.streak, mode: 'aim', thrown: true }); $('title').classList.add('off'); box.classList.remove('wait'); }
  build(); if (saved && saved.play && saved.stage <= 6) { (saved.done || []).forEach(i => { const w = house.userData.wins[i]; if (w) { w.broken = true; w.pane.visible = false; } }); if (!left().length) build(); zones(); hud(); } save();
  window.__game = { G, go, get cfg() { return cfg; }, get left() { return left(); }, tick, render: draw, launch, need, disc, swipe: a => shoot(read(a)), block, get props() { return props; }, get body() { return body; }, get route() { return route; }, HAND, S, scene, cam, toScreen, aimCam, F, santa, deer, scold, get fly() { return fly; } };
  aimCam(); Object.assign(vNow, base()); santa.prime(); (async () => { for (let i = 0; i < 120 && !(santa.ready() && deer.ready()); i++) { santa.update(0); deer.update(0); await new Promise(k => setTimeout(k, 25)); } draw(); $('load').remove(); requestAnimationFrame(frame); })(); ['B', 'C', 'A'].reduce((p, k) => p.then(() => S.load(artOf(k))), window.Santa.load(window.Santa.rest)).catch(() => { });
}
const h = window.claude?.hot; if (h?.ready) h.ready(start); else start(h?.data);
}

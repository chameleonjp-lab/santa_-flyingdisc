// フリスビーの飛行計算。画面の描画とは切り離してある（Node でも動く）。
// 揚力は迎え角に比例、抗力は迎え角の2乗で増える。機首を上げ下げする力は、
// 回転しているため90度ずれて「左右の傾き」として現れ、終盤の曲がりになる。
// 係数の数字は、実測値ではなくゲーム用に調整したもの。
(function (root) {
  const P = {
    g: 8.2, mass: 0.175, area: 0.08, dia: 0.31, rho: 1.2,
    CL0: 0.2, CLa: 2.6, CD0: 0.05, CDa: 1.1, a0: -0.07,
    CM0: -0.012, CMa: 0.1, inertia: 0.0021, spin: 62,
    vMin: 7.2, vMax: 24, start: [0, 1.2, 0], dt: 1 / 120
  };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  // power 0..1, yaw(右が+), pitch(上が+), bank(右に傾くと+), nose(進む向きより円盤が上を向く角度) から初期状態を作る
  function launch(power, yaw, pitch, bank, nose = 0.05, from) {
    const v = P.vMin + (P.vMax - P.vMin) * power;
    const f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], q = pitch + nose;
    const fw = [Math.sin(yaw) * Math.cos(q), Math.sin(q), -Math.cos(yaw) * Math.cos(q)];
    const right = [Math.cos(yaw), 0, Math.sin(yaw)];
    const up = cross(right, fw);
    const n = [0, 1, 2].map(i => up[i] * Math.cos(bank) + right[i] * Math.sin(bank));
    return { p: (from || P.start).slice(), v: f.map(c => c * v), n: norm(n), spin: bank > 0.02 ? -1 : 1, t: 0 };
  }

  function step(s, dt, wind) {
    const a = [s.v[0] - (wind || 0), s.v[1], s.v[2]];   // 空気に対する速度
    const sp = Math.hypot(a[0], a[1], a[2]) || 1e-6, u = [a[0] / sp, a[1] / sp, a[2] / sp];
    const s1 = -dot(u, s.n), al = Math.asin(Math.max(-1, Math.min(1, s1)));
    const q = 0.5 * P.rho * sp * sp * P.area;
    const alc = Math.max(-0.5, Math.min(0.6, al));
    const L = q * (P.CL0 + P.CLa * alc), D = q * (P.CD0 + P.CDa * (alc - P.a0) ** 2);
    const ld = norm([s.n[0] + s1 * u[0], s.n[1] + s1 * u[1], s.n[2] + s1 * u[2]]);
    for (let i = 0; i < 3; i++) {
      s.v[i] += ((L * ld[i] - D * u[i]) / P.mass - (i === 1 ? P.g : 0)) * dt;
      s.p[i] += s.v[i] * dt;
    }
    const M = q * P.dia * (P.CM0 + P.CMa * alc);
    const r = norm(cross(u, s.n)), k = -s.spin * M / (P.inertia * P.spin) * dt;
    s.n = norm([s.n[0] + r[0] * k, s.n[1] + r[1] * k, s.n[2] + r[2] * k]);
    s.t += dt;
    return s;
  }

  // 強さごとに、家の壁のどの高さまで届くか。弱すぎると手前の雪に落ちる
  const height = power => -0.6 + power * 8;

  // 画面でなぞった線のとおりに飛ぶ、投げ出しの向き・傾きを求める。
  // eye から見た位置（横 u・縦 w）で線を比べ、飛行計算を繰り返して、ずれをいちばん小さくする。
  // line(w) は、縦の位置 w での線の横位置。風は計算に入れない（読むのは遊ぶ人の役目）。
  function trace(power, line, dist, eye, from) {
    const st = from || P.start, ty = height(power), D = dist + eye[2], wEnd = (ty - eye[1]) / D, x = [0, 0, 0.05, 0], LIM = [0.8, 0.9, 0.5, 1.25];
    const tx = eye[0] + line(wEnd) * D; x[0] = Math.atan2(tx - st[0], dist); x[1] = Math.atan2(ty - st[1], dist);
    const K = 9, res = q => {
      const s = launch(power, q[0], q[1], q[3], q[2], from), r = []; let k = 1, ox, oy, oz;
      while (s.t < 5 && k <= K) {
        [ox, oy, oz] = s.p; step(s, 1 / 60, 0);
        while (k <= K && s.p[2] <= st[2] - (dist + st[2]) * (k / K) ** 1.6) {
          const z = st[2] - (dist + st[2]) * (k / K) ** 1.6, a = (z - oz) / (s.p[2] - oz || -1), X = ox + (s.p[0] - ox) * a, Y = oy + (s.p[1] - oy) * a, d = eye[2] - z, u = (X - eye[0]) / d, w = (Y - eye[1]) / d;
          const g = (line(w + 0.004) - line(w - 0.004)) / 0.008; r.push((u - line(w)) / Math.hypot(1, g)); if (k === K) { r.push((u - line(wEnd)) * 3, (w - wEnd) * 3); } k++;
        }
        if (s.v[2] > -0.5) break;
      }
      while (r.length < K + 2) r.push(0.5); return r;
    };
    // 無理な傾きにならないよう、わずかに 0 へ引きもどす
    const full = q => res(q).concat([(q[2] - 0.05) * 0.02, q[3] * 0.004]), sq = r => r.reduce((a, b) => a + b * b, 0);
    let r = full(x), c = sq(r), lam = 1e-4, bestX = x.slice();
    for (let it = 0; it < 26; it++) {
      const J = x.map((_, i) => { const y = bestX.slice(), h = 0.003; y[i] += h; return full(y).map((v, m) => (v - r[m]) / h); });
      const A = J.map((a, i) => J.map((b, j) => a.reduce((s, v, m) => s + v * b[m], 0) + (i === j ? lam : 0))), g = J.map(a => -a.reduce((s, v, m) => s + v * r[m], 0));
      for (let i = 0; i < 4; i++) { for (let k = i + 1; k < 4; k++) { const f = A[k][i] / A[i][i]; for (let j = i; j < 4; j++) A[k][j] -= f * A[i][j]; g[k] -= f * g[i]; } }
      const d = [0, 0, 0, 0]; for (let i = 3; i >= 0; i--) { let s = g[i]; for (let j = i + 1; j < 4; j++) s -= A[i][j] * d[j]; d[i] = s / A[i][i]; }
      const y = bestX.map((v, i) => Math.max(-LIM[i], Math.min(LIM[i], v + Math.max(-0.25, Math.min(0.25, d[i]))))), r2 = full(y), c2 = sq(r2);
      if (c2 < c) { const done = c - c2 < 1e-9; bestX = y; r = r2; c = c2; lam = Math.max(1e-7, lam * 0.3); if (done) break; } else { lam *= 6; if (lam > 1) break; }
    }
    return { power, yaw: bestX[0], pitch: bestX[1], nose: bestX[2], bank: bestX[3], cost: c, off: Math.max(...res(bestX).slice(0, K).map(Math.abs)) };
  }
  const api = { P, launch, step, height, trace, dot, cross, norm };
  if (typeof module !== 'undefined') module.exports = api; else root.Flight = api;
})(this);

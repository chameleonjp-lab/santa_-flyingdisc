// 曲と効果音は個別にデコードする。読み込み前や失敗時も合成音で操作に応える。
window.createSantaAudio = function () {
  let ac, out, music, track, buffer, noise, flight;
  let enabled = false, hidden = document.hidden, loading = false, retryAt = 0;
  const voices = new Set(), recent = new Map();
  const active = () => enabled && !hidden && ac?.state === 'running';

  const clips = new Map(), pending = new Set(), retry = new Map();
  let startUntil = 0;

  async function loadClip(key) {
    if (clips.has(key) || pending.has(key) || Date.now() < retry.get(key)) return;
    pending.add(key);
    try {
      const response = await fetch('assets/audio/' + key + '.mp3');
      if (!response.ok) throw Error(key);
      clips.set(key, await ac.decodeAudioData(await response.arrayBuffer()));
    } catch {
      retry.set(key, Date.now() + 10000);
    } finally {
      pending.delete(key);
    }
  }

  function playable() {
    if (!active()) return;
    if (startUntil > performance.now()) sfx('start');
    startUntil = 0;
    for (const key of ['disc', 'glass', 'cat', 'laugh', 'angry']) loadClip(key);
    startMusic();
  }

  async function startMusic() {
    if (!active() || track || loading || Date.now() < retryAt) return;
    loading = true;
    try {
      if (!buffer) {
        const response = await fetch('assets/audio/snow-swing.mp3');
        if (!response.ok) throw Error('BGM');
        buffer = await ac.decodeAudioData(await response.arrayBuffer());
      }
      if (!active()) return;
      const src = ac.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(music);
      src.start();
      track = src;
    } catch {
      retryAt = Date.now() + 10000;
    } finally {
      loading = false;
    }
  }

  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    ac = new Audio();
    out = ac.createGain();
    out.gain.value = .6;
    out.connect(ac.destination);
    music = ac.createGain();
    music.gain.value = .34;
    music.connect(out);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    ac.onstatechange = () => {
      if (active()) playable();
      else silence();
    };
  }

  // 予約した音も破棄し、復帰時に古い結果音が一斉に鳴るのを防ぐ。
  function silence(keepMusic = false) {
    for (const src of voices) src.stop();
    voices.clear();
    recent.clear();
    flight = null;
    if (keepMusic) return;
    track?.stop();
    track = null;
  }

  function wake(on) {
    enabled = on;
    try {
      if (!on || hidden) {
        startUntil = 0;
        silence();
        return;
      }
      if (!ac || ac.state === 'closed') init();
      if (!active()) ac.resume().then(playable).catch(() => {});
      else playable();
    } catch { /* Web Audio が使えない端末でも投げられる */ }
  }
  function visibility(hide) {
    hidden = hide;
    if (ac) wake(enabled);
  }
  document.addEventListener('visibilitychange', () => visibility(document.hidden));
  window.addEventListener('pagehide', () => visibility(true));
  window.addEventListener('pageshow', () => visibility(document.hidden));

  function sample(key, t, level, rate = 1, offset = 0) {
    const clip = clips.get(key);
    if (!clip) return null;
    const src = ac.createBufferSource(), volume = ac.createGain();
    src.buffer = clip;
    volume.gain.value = level;
    src.playbackRate.setValueAtTime(rate, t);
    if (key === 'disc') {
      // 投球の強さで回転を変え、遠ざかるにつれて低く、小さくする。
      src.loop = true;
      src.loopStart = .32;
      src.loopEnd = 1.23;
      src.playbackRate.linearRampToValueAtTime(rate * .74, t + 1.35);
      volume.gain.setTargetAtTime(level * .32, t + .28, .52);
    }
    src.connect(volume).connect(out);
    src.onended = () => voices.delete(src);
    src.start(t, offset);
    voices.add(src);
    return src;
  }

  function play(src, node, at, duration, level) {
    const volume = ac.createGain(), g = volume.gain;
    g.setValueAtTime(0, at);
    g.linearRampToValueAtTime(level, at + .005);
    g.exponentialRampToValueAtTime(.0001, at + duration);
    node.connect(volume).connect(out);
    voices.add(src);
    src.onended = () => voices.delete(src);
    src.start(at);
    src.stop(at + duration + .01);
  }

  function tone(t, from, to, duration, level, type = 'sine') {
    const src = ac.createOscillator();
    src.type = type;
    src.frequency.setValueAtTime(from, t);
    src.frequency.exponentialRampToValueAtTime(to, t + duration);
    play(src, src, t, duration, level);
  }

  function rush(t, from, to, duration, level, q = 1) {
    const src = ac.createBufferSource(), filter = ac.createBiquadFilter();
    src.buffer = noise;
    src.loop = true;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + duration);
    src.connect(filter);
    play(src, filter, t, duration, level);
    return src;
  }

  function chime(t, notes, gap = .085, level = .15) {
    notes.forEach((f, i) => {
      const at = t + gap * i;
      tone(at, f, f, .46, level, 'triangle');
      tone(at, f * 2.01, f * 2.01, .19, level * .3);
    });
  }
  function knock(t, f, level = .42) {
    tone(t, f, f * .38, .24, level);
    rush(t, f * 8, 280, .12, level);
  }
  function duck(t, duration = .42) {
    music.gain.cancelScheduledValues(t);
    music.gain.setTargetAtTime(.13, t, .025);
    music.gain.setTargetAtTime(.34, t + duration, .22);
  }

  const effects = {
    select: (t, i) => chime(t, [587 + 147 * i], 0, .12),
    start: t => chime(t, [440, 587, 740]),
    grab: t => knock(t, 520, .14),
    windup: t => rush(t, 420, 1400, .32, .25),
    power: (t, p) => tone(t, 350 + p * 440, 440 + p * 440, .11, .1),
    cancel: t => tone(t, 440, 270, .12, .11),
    invalid: t => chime(t, [330, 220], .1),
    swing: (t, p) => rush(t, 550, 2300 + p * 1600, .34, .58),
    release(t, p) {
      tone(t, 640 + p * 370, 180, .16, .09);
      flight = sample('disc', t, 1.04 + p * .27, .89 + p * .46)
        || rush(t, 1800 + p * 1400, 380, 3, .38, 5);
    },
    curve: t => tone(t, 400, 1050, .48, .085),
    wind: (t, w) => rush(t, w > 0 ? 380 : 920, w > 0 ? 920 : 380, 1.6, .105 * Math.abs(w)),
    away: t => tone(t, 780, 115, .65, .14),
    snow: t => rush(t, 1700, 130, .38, .81),
    tree(t) {
      knock(t, 230);
      for (let i = 0; i < 4; i++) rush(t + .075 * i, 4200, 900, .32, .26);
    },
    snowman(t) { knock(t, 310); effects.snow(t); },
    head: t => tone(t, 270, 920, .39, .21),
    roll: t => knock(t, 290, .27),
    sled(t) { knock(t, 170); chime(t + .03, [1430, 1710, 1190], .06, .12); },
    wall: t => knock(t, 145, .65),
    roof(t) { knock(t, 210); knock(t + .09, 165, .22); effects.snow(t + .12); },
    chimney(t) { knock(t, 290); tone(t, 920, 890, .55, .19); },
    land: (t, speed) => rush(t, 1050, 220, .23, Math.min(.45, speed * .065)),
    floor: (t, speed) => knock(t, 250, Math.min(.34, speed * .05)),
    glass(t) {
      duck(t, 1.35);
      if (sample('glass', t, 1.5)) return;
      rush(t, 4800, 1800, .29, .8);
      rush(t + .04, 7100, 3200, .74, .38);
      for (let i = 0; i < 12; i++) {
        const f = 1750 + Math.random() * 4200;
        tone(t + Math.random() ** 2 * .31, f, f * .94, .19, .075, 'triangle');
      }
    },
    shard: t => chime(t, [2150 + 1400 * Math.random()], 0, .035),
    empty: t => rush(t, 1700, 360, .28, .32),
    cat(t) {
      if (sample('cat', t + .3, 1.1)) return;
      tone(t + .28, 540, 850, .14, .13, 'triangle');
      tone(t + .39, 850, 345, .52, .18, 'triangle');
    },
    miss(t, cat) {
      duck(t, cat ? 1.85 : 1.35);
      chime(t + .14, [294, 220], .11, .11);
      // 猫の威嚇が終わる頃に、サンタの短いうなり声を重ねる。
      if (cat) sample('angry', t + 1.26, 1.13, 1.12, .31);
      else sample('angry', t + .31, 1.13);
    },
    duplicate: t => chime(t, [330, 330, 247], .12),
    delivery(t) {
      duck(t, 1.85);
      chime(t + .18, [587, 740, 880, 1175], .075, .115);
      sample('laugh', t + .42, .95);
    },
    center: t => chime(t + .59, [1480, 1760], .06, .1),
    bend: t => tone(t + .49, 880, 1320, .24, .11),
    streak: (t, n) => chime(t + .79, [880, 1175, 1319, 1480, 1760].slice(0, n), .055, .095),
    party: t => rush(t, 5300, 1550, .32, .19),
    clear: t => chime(t + 1.18, [740, 880, 1175, 1480]),
    house: t => chime(t, [880, 1175], .1),
    heal: t => chime(t + .35, [587, 880, 1175, 1760]),
    santa: t => tone(t, 185, 115, .32, .12, 'triangle'),
    deer: t => tone(t, 560, 315, .31, .09),
    jump: t => tone(t, 210, 510, .18, .1),
    fetch: t => rush(t, 1400, 370, .24, .19),
    over(t) { duck(t); chime(t, [587, 440, 370, 294], .19, .22); },
    record: t => chime(t + .92, [587, 740, 880, 1175, 1480], .09, .2)
  };

  const priority = new Set(['release', 'glass', 'delivery', 'miss', 'cat', 'over', 'record']);
  function sfx(key, value) {
    if (!active()) {
      // 初回タップの直後に resume が完了する端末でも、開始音だけ一度鳴らす。
      if (key === 'start' && enabled && !hidden) startUntil = performance.now() + 900;
      return;
    }
    try {
      const t = ac.currentTime;
      if (key === 'impact') {
        flight?.stop();
        flight = null;
        return;
      }
      if (key === 'restart') {
        silence(true);
        music.gain.cancelScheduledValues(t);
        music.gain.value = .34;
        key = 'start';
      }
      // ガラス片の同時落下やボタン連打で発音数が膨らまないようにする。
      if (t - recent.get(key) < (key === 'shard' ? .14 : .055)) return;
      // 破砕の合成音は最大14音。混雑時は古い音から止め、今回の結果と声を優先する。
      if (priority.has(key)) {
        while (voices.size > 30) {
          const oldest = voices.values().next().value;
          voices.delete(oldest);
          oldest.stop();
        }
      } else if (voices.size > 32) return;
      recent.set(key, t);
      effects[key](t, value);
    } catch { /* 効果音の失敗はゲームの進行から切り離す */ }
  }
  return { wake, sfx };
};

// Run from the repository root with Playwright installed.
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

async function check(browser) {
  const page = await browser.newPage({ viewport: { width: 402, height: 700 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => { console.error(e); errors.push(e.message); });
  let requests = 0, failMusic = false;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'localhost') return route.abort();
    if (url.pathname.endsWith('/snow-swing.mp3')) {
      requests++;
      if (failMusic) return route.fulfill({status: 503});
    }
    const file = url.pathname.replace(/^\/santa_-flyingdisc\//, '') || 'index.html';
    if (!/^(index\.html|(js|css|assets|vendor)\/[\w./-]+)$/.test(file) || file.includes('..')) return route.abort();
    return route.fulfill({path: path.resolve(file)});
  });
  await page.addInitScript(() => {
    window.cues = [];
    window.played = [];
    const files = new WeakMap();
    const read = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function () {
      const data = await read.call(this);
      files.set(data, this.url.split('/').pop());
      return data;
    };
    // Sample the real output before the destination, not just the play calls.
    const Context = window.AudioContext || window.webkitAudioContext;
    window.AudioContext = class extends Context {
      async decodeAudioData(bytes) {
        const buffer = await super.decodeAudioData(bytes);
        files.set(buffer, files.get(bytes));
        return buffer;
      }
      createGain() {
        const gain = super.createGain();
        if (!window.meter) {
          window.meter = this.createAnalyser();
          gain.connect(meter);
        }
        return gain;
      }
    };
    window.peak = () => {
      const data = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(data);
      return Math.max(...data.map(Math.abs));
    };
    window.tracks = new Set();
    window.notes = 0;
    window.melodies = 0;
    const proto = AudioBufferSourceNode.prototype;
    const start = proto.start, stop = proto.stop;
    proto.start = function (...args) {
      start.apply(this, args);
      if (files.has(this.buffer)) played.push(files.get(this.buffer));
      if (this.loop && this.buffer.duration > 40) {
        tracks.add(this);
        window.melodies++;
      }
      else window.notes++;
    };
    proto.stop = function (...args) {
      tracks.delete(this);
      stop.apply(this, args);
    };
    Object.defineProperty(window, 'createSantaAudio', {
      set(factory) {
        this.instrumented = () => {
          const api = factory();
          return {wake: api.wake, sfx(k, v) { cues.push(k); api.sfx(k, v); }};
        };
      },
      get() { return this.instrumented; }
    });
  });
  const ready = () => page.waitForSelector('#load', {state:'detached', timeout:20000});
  await page.addInitScript(() => {
    window.starts = 0;
    Object.defineProperty(window, 'recordSantaStart', {
      set(fn) { this.onStart = () => { this.starts++; fn(); }; },
      get() { return this.onStart; }
    });
  });
  await page.goto('http://localhost/santa_-flyingdisc/');
  await ready();
  assert.equal(await page.evaluate(() => starts), 0);
  assert.equal(requests, 0);
  await page.touchscreen.tap(100, 305);
  assert.equal(await page.evaluate(() => starts), 1);
  assert.equal(await page.evaluate(() => __game.G.mode), 'aim');
  assert.equal(await page.evaluate(() => __game.G.thrown), false);
  assert.equal(await page.evaluate(() => cues.filter(k => k === 'start').length), 1);
  assert.equal(await page.evaluate(() => cues.includes('cancel')), false);
  await page.waitForFunction(() => tracks.size === 1, null, {timeout:8000});
  // Let the start cue decay. A single tap must leave the music playing.
  await page.waitForTimeout(750);
  await page.waitForFunction(() => peak() > .002, null, {timeout:4000});
  await page.evaluate(() => {
    for (let i = 0; i < 50; i++) document.getElementById('snd').click();
    window.dispatchEvent(new Event('pagehide'));
  });
  assert.equal(await page.evaluate(() => tracks.size), 0);
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  assert.equal(await page.evaluate(() => tracks.size), 1);
  assert.equal(requests, 1);
  await page.mouse.move(180, 510);
  await page.mouse.down();
  await page.mouse.move(190, 430);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.mouse.up();
  assert.equal(await page.evaluate(() => document.querySelector('.drag') || __game.G.thrown), false);
  await page.mouse.down();
  await page.mouse.move(190, 545);
  await page.mouse.up();
  assert(await page.evaluate(() => cues.includes('invalid')));
  const starts = await page.evaluate(() => melodies);
  // Real swipe followed by controlled collisions at the indicated planes.
  await page.mouse.down();
  await page.mouse.move(210, 325);
  await page.mouse.up();
  await page.waitForFunction(() => cues.includes('release'));
  assert.equal(await page.evaluate(() => melodies), starts);
  await page.evaluate(() => {
    const g = __game;
    const until = mode => {
      for (let i = 0; i < 180 && g.G.mode !== mode; i++) g.tick(.04);
      if (g.G.mode !== mode) throw Error(g.G.mode + ' instead of ' + mode);
    };
    until('aim');
    window.hit = (x, y, z = -g.cfg.D) => {
      cues.length = 0;
      g.launch({power:.5, yaw:0, pitch:.1, bank:.4, nose:.05});
      until('fly');
      g.fly.p = [x, y, z + .03];
      g.fly.v = [0, 0, -15];
      const before = g.cam.projectionMatrix.clone();
      g.tick(.02);
      if (cues.includes('delivery')) {
        for (let i = 0; i < 56; i++) {
          g.tick(.04);
          if (!before.equals(g.cam.projectionMatrix)) throw Error('camera moved on success');
        }
      }
      if (g.G.mode !== 'after') throw Error('No hit at ' + [x,y,z]);
      until(g.G.miss === 5 ? 'over' : g.left.length ? 'aim' : 'go');
      return cues.slice();
    };
  });
  async function hit(point, ...expected) {
    const sounds = await page.evaluate(p => hit(...p), point);
    for (const k of ['release', 'impact', ...expected]) assert(sounds.includes(k), k + ' missing in ' + sounds);
    return sounds;
  }
  const stage = n => page.evaluate(async n => {
    __game.G.miss = 0;
    await __game.go(n);
  }, n);
  await stage(1);
  await hit([0,2], 'wall', 'miss', 'land');
  await hit([0,5.55], 'roof');
  await hit([2,5.5], 'chimney');
  await hit([-4.5,1,-3.9], 'sled');
  await hit([-2.45,1.72], 'glass', 'delivery', 'center', 'party', 'shard');
  await hit([2.45,1.72], 'streak', 'clear');
  await page.waitForFunction(() => __game.G.stage === 2);
  assert.deepEqual(await page.evaluate(() => [__game.G.miss, cues.includes('heal')]), [4, false]);
  await hit([-2.45,1.72], 'delivery');
  await hit([2.45,4.25], 'clear');
  await page.waitForFunction(() => __game.G.stage === 3);
  assert.deepEqual(await page.evaluate(() => [__game.G.miss, cues.filter(k => k === 'heal').length]), [3, 1]);
  await page.evaluate(async () => {
    __game.G.miss = 0;
    cues.length = 0;
    await __game.go(4);
    await __game.go(5, true);
  });
  assert.deepEqual(await page.evaluate(() => [__game.G.miss, cues.includes('heal')]), [0, false]);
  await stage(2);
  const previousCats = await page.evaluate(() => played.filter(name => name === 'cat.mp3').length);
  await hit([2.45,1.72], 'cat', 'glass');
  assert.equal(await page.evaluate(() => played.filter(name => name === 'cat.mp3').length), previousCats + 1);
  assert(await page.evaluate(() => played.includes('angry.mp3')));
  assert(!(await hit([2.45,1.72], 'empty', 'cat')).includes('glass'));
  await hit([-2.45,1.72], 'delivery');
  assert(!(await hit([-2.45,1.72], 'duplicate', 'empty')).includes('delivery'));
  await stage(3);
  await hit([.75,1.6,-8], 'tree');
  await stage(6);
  assert.equal(await page.evaluate(() => __game.cfg.wind), -3.4);
  await stage(4);
  assert.equal(await page.evaluate(() => __game.cfg.wind), 3.4);
  await hit([0,.05,-6], 'wind', 'snow');
  await stage(5);
  await hit([-.7,2.08,-7.8], 'snowman', 'head', 'roll');
  assert(!(await hit([-.7,1,-7.8], 'snowman')).includes('head'));
  await hit([0,2], 'wall');
  await hit([0,2], 'wall');
  await hit([8,6,-22], 'away', 'over', 'record');
  await page.waitForSelector('#scoreImage', {timeout:5000});
  assert(await page.evaluate(() => {
    const image = document.getElementById('scoreImage');
    return image.naturalWidth === 1448 && image.alt.includes(__game.G.pts.toLocaleString('ja-JP') + '点') &&
      image.dispatchEvent(new MouseEvent('contextmenu', {bubbles:true,cancelable:true}));
  }));
  for (const name of ['glass', 'disc', 'cat', 'laugh', 'angry']) {
    assert(await page.evaluate(name => played.includes(name + '.mp3'), name), 'missing sample ' + name);
  }
  await page.setViewportSize({width:700,height:320});
  await page.click('#resultSound');
  assert.equal(await page.evaluate(() => starts), 1);
  assert.equal(await page.evaluate(() => tracks.size), 0);
  await page.click('#again');
  await page.waitForFunction(() => __game.G.mode === 'aim' && !__game.G.miss);
  assert.equal(await page.evaluate(() => starts), 2);
  assert.equal(await page.getAttribute('#scoreImage','src'), null);
  await page.reload();
  await ready();
  assert.equal(await page.getAttribute('#snd','aria-pressed'), 'false');
  await page.tap('#start');
  assert.equal(await page.evaluate(() => __game.G.mode), 'aim');
  assert.equal(await page.evaluate(() => !!window.meter), false);
  assert.equal(requests, 1);
  failMusic = true;
  await page.click('#snd');
  await page.mouse.click(55, 140);
  await page.waitForFunction(() => notes > 0, null, {timeout:3000});
  assert.equal(requests, 2);
  assert.equal(await page.evaluate(() => tracks.size), 0);
  failMusic = false;
  await page.reload();
  await ready();
  await page.tap('#start');
  await page.waitForFunction(() => tracks.size === 1 && peak() > .002);
  assert.equal(await page.evaluate(() => __game.G.mode), 'aim');
  assert.equal(await page.evaluate(() => melodies), 1);
  await page.addInitScript(() => {
    window.AudioContext = class { constructor() { throw Error('no audio device'); } };
    Object.defineProperty(window, 'localStorage', {get() { throw Error('storage disabled'); }});
  });
  await page.reload();
  await ready();
  await page.mouse.move(150, 200);
  await page.mouse.down();
  await page.mouse.move(150, 100);
  await page.mouse.up();
  await page.waitForFunction(() => __game.G.thrown);
  assert.equal(await page.evaluate(() => starts), 1);
  assert.deepEqual(errors, []);
}

(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? {args:['--enable-unsafe-swiftshader']} :
      {executablePath:process.env.WEBKIT_PATH});
    try { await check(browser); console.log(engine.name(), 'OK'); }
    finally { await browser.close(); }
  }
})();

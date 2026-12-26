// Use the local game with no outbound requests or real play counts.
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const path = require('node:path');
const site = 'http://localhost/santa_flyingdisc/';
const codes = ['ja','en','es','pt-BR','zh-Hans','fr','de','ko','ru','it','zh-Hant','id','tr','vi','th'];

async function check(engine) {
  const browser = await engine.launch(engine === webkit ? { executablePath: process.env.WEBKIT_PATH } :
    { args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({
      viewport:{ width:320, height:568 }, locale:'en-US', hasTouch:true, reducedMotion:'reduce',
      userAgent:'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Twitter for iPhone'
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(15000);
    await page.route('**/*', route => {
      const address = new URL(route.request().url());
      if (!address.href.startsWith(site)) return route.abort();
      const file = address.pathname.slice(new URL(site).pathname.length) || 'index.html';
      return route.fulfill({ path:path.resolve(file) });
    });
    await page.goto(site + '?ref=lab#test');
    await page.waitForSelector('#load', { state:'detached', timeout:30000 });
    await page.evaluate(() => {
      window.count = 0;
      window.recordSantaStart = () => count++;
    });
    assert.equal(await page.getAttribute('html', 'lang'), 'ja');
    assert.equal((await page.innerText('#language')).trim(), 'Language');
    const button = await page.locator('#language').boundingBox();
    assert(button.x < 20 && button.y < 20 && button.height >= 44);
    await page.tap('#language');
    assert.deepEqual(await page.locator('#choices button').evaluateAll(items => items.map(item => item.lang)), codes);
    await page.tap('#closeLanguage');
    await page.tap('#language');
    await page.keyboard.press('Escape');
    await page.tap('#language');
    await page.touchscreen.tap(2, 2);
    assert(!(await page.isVisible('#languages')));
    assert.equal(await page.evaluate(() => count), 0);

    // Every locale must have the same text keys and numeric placeholders.
    const dict = await page.evaluate(() => SantaLocales);
    assert.deepEqual(Object.keys(dict), codes);
    const tokens = s => (s.match(/\{\d+\}/g) || []).sort();
    for (const code of codes) {
      assert.deepEqual(Object.keys(dict[code]), Object.keys(dict.ja));
      for (const [key, text] of Object.entries(dict[code])) {
        assert(text.trim(), code+' '+key);
        assert.deepEqual(tokens(text), tokens(dict.ja[key]), code+' '+key);
      }
    }
    // Avoid multiple full scene loads. Exercise the real controls and JPEG for every language.
    for (const code of [...codes].reverse()) {
      const d = dict[code];
      await page.tap('#language');
      await page.tap('#choices button[lang="'+code+'"]');
      assert.equal(await page.title(), d.title);
      assert.equal(await page.getAttribute('html','lang'), code);
      assert.equal(await page.textContent('#start'), d.start);
      assert.equal(await page.textContent('#snd'), d.soundOn);
      assert.equal(await page.textContent('#stage'), d.house.replace('{0}', 1));
      assert.equal(await page.textContent('#zones span'), d.ground);
      assert.equal(await page.evaluate(() => localStorage.getItem('chameleonjp_lab_language')), code);
      assert.equal(await page.evaluate(() => __game.G.mode), 'title');
      assert.equal(await page.evaluate(() => count), 0);
      const url = new URL(page.url());
      assert.equal(url.searchParams.get('lang'), code === 'ja' ? null : code);
      assert.equal(url.searchParams.get('ref'), 'lab');
      assert.equal(url.hash, '#test');
      assert.equal(await page.evaluate(() => {
        const right = id => document.getElementById(id).getBoundingClientRect().right;
        return right('start') < document.getElementById('snd').getBoundingClientRect().left;
      }), true, 'start overlaps sound in ' + code);
      await page.evaluate(() => SantaResult.show({ pts:1250, got:9, stage:5, best:1250 }, true));
      await page.waitForSelector('#scoreImage');
      const post = await page.inputValue('#post');
      assert.equal(post.split('\n')[1], '#12月26日のサンタ');
      assert.equal(new URL(post.split('\n')[2]).searchParams.get('lang'), code === 'ja' ? null : code);
      assert.equal(new URL(await page.getAttribute('#intent','href')).searchParams.get('text'), post);
      assert.equal(await page.textContent('#oh'), d.report);
      assert((await page.getAttribute('#scoreImage','alt')).includes(d.record));
      assert(!/undefined|\{\d+\}/.test(post));
      assert.equal(await page.evaluate(() => {
        const el = document.getElementById('over');
        return el.scrollWidth <= el.clientWidth;
      }), true, 'score overflow in ' + code);
      await page.evaluate(() => SantaResult.hide());
    }
    await page.setViewportSize({width:700,height:320});
    await page.tap('#language');
    await page.tap('#choices button[lang="de"]');
    await page.tap('#start');
    assert(!(await page.isVisible('#language')));
    assert.equal(await page.evaluate(() => count), 1);
    await page.evaluate(() => __game.go(4, true));
    assert((await page.textContent('#wind')).includes('Wind 3,4'));
    assert.equal(await page.textContent('#tip'), dict.de.tip4);
    await page.goto(site + '?lang=invalid');
    assert.equal(await page.getAttribute('html','lang'), 'de');
    await page.addInitScript(() => {
      Object.defineProperty(window,'localStorage',{get(){throw Error('blocked');}});
    });
    await page.goto(site + '?lang=zh-TW');
    await page.waitForSelector('#load', {state:'detached',timeout:30000});
    assert.equal(await page.getAttribute('html','lang'), 'zh-Hant');
    await page.tap('#language');
    await page.tap('#choices button[lang="th"]');
    assert.equal(await page.title(), dict.th.title);
    assert.deepEqual(errors, []);
    console.log(engine.name(), '15 languages OK');
  } finally { await browser.close(); }
}
(async () => { for (const engine of [chromium, webkit]) await check(engine); })();

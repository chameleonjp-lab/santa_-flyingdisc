// Exercise browser sharing without sending anything to X.
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const site = 'https://chameleonjp.com/santa_flyingdisc/';
const title = '12月26日のサンタ';

async function check(browser) {
  const page = await browser.newPage({
    viewport: {width:320, height:568}, hasTouch:true, reducedMotion:'reduce',
    userAgent:'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // The sound/integration test runs the actual game. Isolate the result UI here.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!url.href.startsWith(site)) return route.abort();
    const file = url.pathname.slice(new URL(site).pathname.length) || 'index.html';
    if (file.endsWith('.js') && !['js/result.js', 'js/locales.js', 'js/i18n.js'].includes(file)) {
      return route.fulfill({contentType:'text/javascript', body:''});
    }
    return route.fulfill({path:path.resolve(file)});
  });
  await page.goto(site);
  assert.equal(await page.title(), title);
  assert.equal(await page.textContent('h1'), title);
  for (const tag of ['property="og:image"', 'name="twitter:image"']) {
    assert.equal(await page.getAttribute('meta[' + tag + ']', 'content'), site + 'assets/images/preview.jpg');
  }
  await page.evaluate(async () => {
    const image = new Image();
    image.src = document.querySelector('meta[name="twitter:image"]').content;
    await image.decode();
    if (image.naturalWidth !== 1200 || image.naturalHeight !== 630) throw Error('preview');
    document.getElementById('load').remove();
    document.getElementById('title').classList.add('off');
    window.shares = [];
    Object.defineProperties(navigator, {
      canShare:{value:({files}) => window.native && files[0] instanceof File},
      share:{value:async ({files, text}) => {
        const [file] = files;
        shares.push([file.name, file.type, file.size, text]);
        if (window.failure) throw new DOMException('', window.failure);
      }},
      clipboard:{value:{writeText:async text => {
        if (!window.allowCopy) throw Error('blocked');
        window.copied = text;
      }}}
    });
  });
  const ready = () => page.waitForSelector('#shareX[aria-disabled="false"]', {timeout:5000});
  const score = {pts:1250, got:9, stage:5, best:1250};
  await page.evaluate(score => SantaResult.show(score, true), score);
  await ready();
  const picture = await page.evaluate(async () => {
    const img = document.getElementById('scoreImage');
    await img.decode();
    return [img.naturalWidth, img.naturalHeight, img.alt, img.src];
  });
  assert.deepEqual(picture.slice(0,2), [1448,1086]);
  assert.match(picture[2], /1,250点.*9個.*5軒目.*自己ベスト更新/);
  assert.equal(await page.getAttribute('#saveImage','href'), picture[3]);
  assert.equal(await page.getAttribute('#saveImage','download'), 'santa-1226-1250.jpg');
  await page.tap('#shareX');
  assert(await page.isVisible('#intent'));
  const intent = new URL(await page.getAttribute('#intent','href'));
  assert.equal(intent.origin + intent.pathname, 'https://x.com/intent/tweet');
  const text = await page.inputValue('#post');
  assert.equal(intent.searchParams.get('text'), text);
  assert.equal(text, '1,250点！ プレゼントを9個とどけて、5軒目まで到達！\n#' + title + '\n' + site);
  assert.equal(await page.getAttribute('#intent','target'), '_blank');
  await page.tap('#copyText');
  assert.equal(await page.evaluate(() => document.querySelector('#post').selectionEnd), text.length);
  await page.evaluate(() => window.allowCopy = true);
  await page.tap('#copyText');
  assert.equal(await page.evaluate(() => window.copied), text);
  for (const [width,height] of [[320,568],[700,320],[1024,740]]) {
    await page.setViewportSize({width,height});
    assert(await page.evaluate(() => {
      const dialog = document.getElementById('over');
      return dialog.scrollWidth <= dialog.clientWidth &&
        ['oh','resultSound','shareX','saveImage','intent','again'].every(id => {
          const el = document.getElementById(id);
          return el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth;
        });
    }), 'horizontal overflow at ' + width);
  }
  await page.evaluate(score => {
    window.native = true;
    SantaResult.show(score, true);
  }, score);
  await ready();
  await page.tap('#shareX');
  const [shared] = await page.evaluate(() => shares);
  assert.deepEqual(shared.slice(0,2), ['santa-1226-1250.jpg', 'image/jpeg']);
  assert(shared[2] > 100000, 'missing game artwork');
  assert.equal(shared[3], text);
  await page.evaluate(() => window.failure = 'AbortError');
  await page.tap('#shareX');
  assert(!await page.isVisible('#intent'));
  await page.evaluate(() => window.failure = 'NotAllowedError');
  await page.tap('#shareX');
  assert(await page.isVisible('#intent'));
  assert.equal(page.url(), site);

  // Start over while the previous image is still being encoded.
  await page.evaluate(() => {
    SantaResult.show({pts:999999, best:999999, got:999, stage:400}, true);
    SantaResult.hide();
    SantaResult.show({pts:0, got:0, stage:1, best:1250}, false);
  });
  await ready();
  assert.equal(await page.getAttribute('#saveImage','download'), 'santa-1226-0.jpg');
  assert.match(await page.getAttribute('#scoreImage','alt'), /^0点.*自己ベスト 1,250点/);
  assert(!await page.isVisible('#intent'));
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = callback => callback(null);
    SantaResult.show({pts:100, got:1, stage:1, best:1250}, false);
  });
  await ready();
  assert(await page.isVisible('#summary'));
  assert(!await page.isVisible('#saveImage'));
  await page.tap('#shareX');
  assert.match(await page.inputValue('#post'), /^100点/);
  assert.equal(await page.evaluate(() => shares.length), 3);
  assert.deepEqual(errors, []);
}

(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === webkit ? {executablePath:process.env.WEBKIT_PATH} : {});
    try { await check(browser); console.log(engine.name(), 'result OK'); }
    finally { await browser.close(); }
  }
})();

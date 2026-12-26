// Mock the X WebView and clipboard. Intercept the composer before anything leaves the browser.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const site = 'https://chameleonjp.com/santa_flyingdisc/';
const score = {pts:1550, got:12, stage:6, best:1550};
const message = '1,550点！ プレゼントを12個とどけて、6軒目まで到達！\n#12月26日のサンタ\n' + site;

async function check(engine) {
  const browser = await engine.launch(engine === webkit ? {executablePath:process.env.WEBKIT_PATH} : {});
  try {
    const page = await browser.newPage({viewport:{width:390,height:585},hasTouch:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(6000);
    const errors = [], intents = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('popup', () => errors.push('popup'));
    await page.context().route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.origin === 'https://x.com') {
        intents.push([u.pathname, u.searchParams.get('text'), route.request().frame() === page.mainFrame()]);
        return route.fulfill({contentType:'text/html',body:'<p>Mock composer</p>'});
      }
      if (!u.href.startsWith(site)) return route.abort();
      const file = u.pathname.slice(new URL(site).pathname.length) || 'index.html';
      if (file.endsWith('.js') && !['js/result.js','js/locales.js','js/i18n.js'].includes(file))
        return route.fulfill({contentType:'text/javascript', body:''});
      return route.fulfill({path:path.resolve(file)});
    });
    let writes = 0;
    await page.exposeFunction('confirmPNG', function (matches, type, size) {
      writes++;
      if (!matches || type !== 'image/png' || size < 100000) errors.push('clipboard does not match score image');
    });
    async function start(mode, ua, referrer='') {
      await page.goto(site);
      await page.evaluate(({score, mode, ua, referrer}) => {
        document.querySelector('#load').remove();
        document.querySelector('#title').classList.add('off');
        Object.defineProperty(document, 'referrer', {value:referrer});
        Object.defineProperty(navigator, 'userAgent', {value:ua});
        Object.defineProperty(navigator, 'canShare', {value:()=>true});
        Object.defineProperty(navigator, 'share', {value:()=>{ window.native = true; }});
        window.ClipboardItem = class {
          static supports(type) { return type === 'image/png'; }
          constructor(items) { this.png = items['image/png']; }
        };
        Object.defineProperty(navigator, 'clipboard', {value: mode === 'unsupported' ? {} : {
          async write([item]) {
            window.calls = (window.calls || 0) + 1;
            if (mode === 'reject') throw new DOMException('blocked', 'NotAllowedError');
            if (mode === 'hang') return new Promise(()=>{});
            if (mode === 'wait') return new Promise(resolve=>{ window.finish = resolve; });
            const png = item.png;
            const url = await new Promise(resolve=>{
              const r = new FileReader();
              r.onload = ()=>resolve(r.result);
              r.readAsDataURL(png);
            });
            await confirmPNG(url === document.querySelector('#scoreImage').src, png.type, png.size);
          }
        }});
        if (mode === 'broken') HTMLCanvasElement.prototype.toBlob = fn=>fn(null);
        SantaResult.show(score, true);
      },{score, mode, ua, referrer});
      await page.waitForSelector('#shareX[aria-disabled=false]');
      assert.equal(await page.getAttribute('#shareX','target'), '_self');
      assert.equal(await page.inputValue('#post'), message);
      assert.equal(await page.evaluate(()=>!!window.native),false);
      if (mode !== 'broken') assert.equal(await page.getAttribute('#saveImage','download'), 'santa-1226-1550.png');
      assert(await page.evaluate(()=>document.querySelector('#over').scrollWidth <= innerWidth));
    }
    async function post() {
      await page.tap('#shareX');
      await page.waitForURL('https://x.com/intent/tweet?*');
      assert.deepEqual(intents.splice(0), [['/intent/tweet', message, true]]);
    }
    const iphone = 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Twitter for iPhone';
    await start('ok', iphone);
    assert.match(await page.innerText('#xHint'), /ペースト/);
    await post();
    assert.equal(writes, 1);
    for (const [mode,ua] of [['reject','TwitterAndroid'],['hang','XiOS']]) {
      await start(mode, ua);
      await page.tap('#shareX');
      await page.waitForSelector('#shareX[aria-disabled=false]');
      assert.match(await page.textContent('#xHint'), /コピーできません/);
      assert.equal(await page.evaluate(()=>window.calls),1);
      assert.equal(intents.length,0);
      await post();
    }
    await start('unsupported','Mozilla/5.0 (iPhone) Mobile Safari/604.1','https://t.co/123');
    assert.match(await page.innerText('#xHint'), /画像を保存/);
    await post();
    await start('broken','Mozilla/5.0 Android','android-app://com.twitter.android/');
    assert(!await page.isVisible('#saveImage'));
    await post();
    await start('wait','Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148');
    await page.tap('#shareX');
    await page.evaluate(()=>{ document.getElementById('shareX').click(); SantaResult.hide(); window.finish(); });
    assert.equal(await page.evaluate(()=>window.calls),1);
    assert.equal(intents.length,0);
    assert.deepEqual(errors,[]);
    console.log(engine.name(), 'X WebView OK');
  } finally { await browser.close(); }
}
(async()=>{for (const engine of [chromium,webkit]) await check(engine)})();

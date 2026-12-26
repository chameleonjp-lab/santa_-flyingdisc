// Use the production route with an intercepted sender. Never write live plays.
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const site = 'https://chameleonjp.com/santa_flyingdisc/';

async function check(browser) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let attempts = 0;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/js/starts.js')) return route.fulfill({path:path.resolve('js/starts.js')});
    if (route.request().isNavigationRequest())
      return route.fulfill({contentType:'text/html', body:'<script src="./js/starts.js"></script>'});
    if (url.origin !== 'https://chameleonjp.com' || url.pathname !== '/chameleonjp_lab/play-start.js')
      return route.abort();
    attempts++;
    if (attempts === 1) return route.fulfill({status:503});
    return route.fulfill({contentType:'text/javascript', body:`
      export function recordPlayStart(slug, options) {
        window.receipts.push({slug, ...options});
        return window.accept;
      }`});
  });
  await page.addInitScript(() => {window.receipts = [];window.accept = false;});
  await page.goto('http://localhost/santa_flyingdisc/');
  await page.evaluate(() => recordSantaStart());
  await page.goto('https://chameleonjp.com/elsewhere/');
  await page.evaluate(() => recordSantaStart());
  await page.goto('https://chameleonjp.com/santa_-flyingdisc/');
  await page.evaluate(() => recordSantaStart());
  assert.equal(attempts, 0);
  await page.goto(site);
  await page.waitForLoadState('networkidle');
  assert.deepEqual(await page.evaluate(() => receipts), []);
  await page.evaluate(() => recordSantaStart());
  await page.waitForFunction(() => receipts.length);
  const first = await page.evaluate(() => receipts[0]);
  assert.equal(first.slug, 'santa_-flyingdisc');
  assert.match(first.id, /^[a-f0-9-]{36}$/);
  await page.goto(site+'index.html');
  await page.waitForFunction(() => receipts.length);
  assert.deepEqual(await page.evaluate(() => receipts[0]), first);
  await page.evaluate(() => {window.accept = true;window.dispatchEvent(new Event('online'));});
  await page.waitForFunction(() => !Object.keys(localStorage).some(k=>k.includes('pending-start')));
  await page.evaluate(() => {receipts.length=0;recordSantaStart();window.dispatchEvent(new Event('pageshow'));});
  await page.waitForFunction(() => receipts.length);
  const results = await page.evaluate(() => receipts);
  assert.equal(results.length, 1);
  assert.notEqual(results[0].id, first.id);
  assert.deepEqual(errors, []);
}
(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === webkit ? {executablePath:process.env.WEBKIT_PATH} : {});
    try { await check(browser); console.log(engine.name(), 'starts OK'); }
    finally { await browser.close(); }
  }
})();

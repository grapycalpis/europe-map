import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const url = process.argv[2];
assert(url && url.endsWith('/'), 'Usage: node scripts/europe/browser-check.mjs <site URL ending in />');
const playwright = process.env.PLAYWRIGHT_MODULE;
const {chromium} = await import(playwright ? pathToFileURL(playwright).href : 'playwright');
const browser = await chromium.launch({headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE});
const errors = [];
async function track(page) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()}: ${response.url()}`); });
  page.on('requestfailed', request => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`Failed: ${request.url()}`);
  });
}
const testText = (page, selector, value) => page.waitForFunction(
  ([node, match]) => document.querySelector(node)?.textContent.includes(match), [selector, value]);
const snapPaths = selector => document.querySelectorAll(selector).length;

try {
  const page = await browser.newPage({viewport: {width: 1366, height: 900}, locale: 'zh-TW', acceptDownloads: true});
  await track(page);
  await page.goto(url);
  await page.waitForFunction(snapPaths, '#territory path');
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-Hant');
  await testText(page, '#active-year', '1648');
  assert.equal(await page.evaluate(() => performance.getEntriesByType('resource')
    .filter(entry => entry.name.includes('/data/articles/')).length), 0);
  const firstCamera = await page.locator('#map').getAttribute('viewBox');
  await page.locator('#zoom-in').click();
  assert.notEqual(await page.locator('#map').getAttribute('viewBox'), firstCamera);
  await page.locator('#reset-map').click();
  assert.equal(await page.locator('#map').getAttribute('viewBox'), firstCamera);
  await page.locator('#map').focus();
  await page.keyboard.press('ArrowLeft');
  assert.notEqual(await page.locator('#map').getAttribute('viewBox'), firstCamera);
  await page.keyboard.press('Home');
  await page.locator('#layers summary').click();
  await page.locator('[data-layer="borders"]').check();
  await page.locator('#borders path').first().waitFor({state: 'attached'});
  assert.equal(await page.locator('#borders').evaluate(node => getComputedStyle(node).display), 'inline');
  await page.locator('#compare').selectOption('1815');
  await page.waitForFunction(snapPaths, '#compare-layer path');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#export').click();
  assert.equal((await downloadPromise).suggestedFilename(), '1648.geojson');
  await page.keyboard.press('Escape');
  await page.locator('#year-input').fill('1649');
  await page.locator('#year-form').getByRole('button').click();
  await testText(page, '#coverage', '此年缺少');
  assert.equal(await page.locator('#territory path').count(), 0);
  await page.locator('#year-input').fill('0');
  await page.locator('#year-form').getByRole('button').click();
  await testText(page, '#active-year', '1649');
  assert(!(await page.locator('#year-input').evaluate(node => node.validity.valid)));
  await page.locator('#timeline-in').click();
  assert(Number(await page.locator('#year-range').getAttribute('max')) -
    Number(await page.locator('#year-range').getAttribute('min')) < 2825);
  await page.keyboard.press('/');
  await page.locator('#search').fill('French Revolution');
  await page.locator('#search-results button').filter({hasText: '法國大革命'}).click();
  await testText(page, '#detail-content h2', '法國大革命');
  assert(await page.locator('#detail-content a').filter({hasText: '獨立文章頁'}).isVisible());
  await page.locator('#detail-section-1 h3').waitFor();
  assert.equal(await page.evaluate(async () => (await window.atlasAPI.article('french-revolution')).id), 'french-revolution');
  await page.reload();
  await testText(page, '#detail-content h2', '法國大革命');
  await page.locator('#language').click();
  await testText(page, '#detail-content h2', 'French Revolution');
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  await page.getByRole('link', {name: 'Standalone article'}).click();
  await testText(page, 'h1', '法國大革命');
  assert((await page.locator('link[rel="canonical"]').getAttribute('href')).includes('/topics/events/french-revolution/'));
  await page.getByRole('link', {name: '在地圖開啟這個事件'}).click();
  await testText(page, '#detail-content h2', '法國大革命');

  await page.goto(new URL('?year=-776&event=ancient-olympic-games', url).href);
  await testText(page, '#detail-content h2', '奧林匹克');
  assert.equal(await page.evaluate(() => window.atlasAPI.getYear()), -776);
  await page.locator('#back-to-year').click();
  await testText(page, '#active-era', '西元前');
  await testText(page, '#coverage', '此年缺少');

  const mobile = await browser.newPage({
    viewport: {width: 390, height: 844}, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  });
  await track(mobile);
  await mobile.goto(new URL('?year=1648&event=peace-of-westphalia', url).href);
  await testText(mobile, '#detail-content h2', '威斯特伐利亞');
  assert(await mobile.locator('body').evaluate(body => body.scrollWidth <= window.innerWidth));
  await mobile.locator('#back-to-year').tap();
  await mobile.waitForFunction(snapPaths, '#territory path');
  await testText(mobile, '#active-year', '1648');
  await mobile.locator('#year-events').getByRole('button', {name: '威斯特伐利亞和約', exact: true}).tap();
  await testText(mobile, '#detail-content h2', '威斯特伐利亞');
  assert.equal(await mobile.evaluate(() => window.atlasAPI.getYear()), 1648);
  assert(await mobile.evaluate(async () => await window.atlasAPI.snapshot(1649) === null));
  await mobile.setViewportSize({width: 320, height: 720});
  assert(await mobile.locator('body').evaluate(body => body.scrollWidth <= window.innerWidth));
  await mobile.getByRole('link', {name: '測驗', exact: true}).tap();
  await testText(mobile, '#quiz .detail-meta', '第 1 題');
  assert.equal(await mobile.locator('.quiz-choices button').count(), 4);
  await mobile.locator('.quiz-choices button').first().tap();
  await mobile.locator('#quiz').getByRole('link', {name: '在地圖定位'}).waitFor();
  await mobile.locator('#quiz').getByRole('button', {name: '下一題'}).tap();
  await testText(mobile, '#quiz .detail-meta', '第 2 題');
  if (process.env.SCREENSHOT_DIR) {
    await page.goto(url);
    await page.waitForFunction(snapPaths, '#territory path');
    await page.screenshot({path: `${process.env.SCREENSHOT_DIR}/europe-desktop.png`, fullPage: true});
    await mobile.goto(url);
    await mobile.waitForFunction(snapPaths, '#territory path');
    await mobile.screenshot({path: `${process.env.SCREENSHOT_DIR}/europe-mobile.png`, fullPage: true});
  }
  assert.deepEqual(errors, []);
  console.log(`Chromium desktop and touch mobile scenarios passed at ${url} with no runtime or HTTP errors`);
} finally {
  await browser.close();
}

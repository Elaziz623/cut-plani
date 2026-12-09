// Test turundaki iyileştirmeler: zayıf internette hızlı açılış, çevrimdışı işareti, porsiyon düzenleme,
// tüm kilo geçmişi, hareket adı değişince geçmişin korunması.
const { test, expect } = require('./fixtures');
const base = require('@playwright/test');

const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const WED = new Date('2026-12-09T10:00:00+01:00'); // Çarşamba: örnek planda Lower A

test.afterEach(async ({ page }) => { expect(page.errors || [], 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('İyileştirmeler', () => {
  test.use({ state: { user: RECEP } });

  test('çevrimdışı olunca başlıkta görünür, bağlanınca kalkar', async ({ page, context }) => {
    await page.goto('/#bugun');
    await expect(page.locator('#saveSt')).toHaveText('Kaydedildi');
    await context.setOffline(true);
    await expect(page.locator('#saveSt')).toHaveText('Çevrimdışı');
    await expect(page.locator('#saveSt')).toHaveClass(/off/);
    await context.setOffline(false);
    await expect(page.locator('#saveSt')).toHaveText('Kaydedildi');
    await expect(page.locator('#saveSt')).not.toHaveClass(/off/);
  });

  test('günlükteki kaydın porsiyonu değiştirilir, değerler ölçeklenir', async ({ page }) => {
    await page.goto('/#menu');
    await page.click('[data-add="man"]');
    await page.fill('#mN', 'Pilav'); await page.fill('#mK', '200'); await page.fill('#mP', '4'); await page.fill('#mC', '44');
    await page.click('#manF button[type=submit]');
    await expect(page.locator('#fK')).toHaveText('200 / 2.400 kcal');
    await page.click('#fList [data-fedit]');
    await page.selectOption('#fQ', '1.5');
    await page.click('[data-fq]');
    await expect(page.locator('#fK')).toHaveText('300 / 2.400 kcal');
    await expect(page.locator('#fList li').first()).toContainText('×1,5');
    const e = await page.evaluate(() => dayLog(today())[0]);
    expect([e.q, e.kcal, e.p, e.c, e.f]).toEqual([1.5, 300, 6, 66, null]);
    await expect(page.locator('#fQ')).toHaveCount(0);
  });

  test('14ten fazla tartı varsa hepsi gösterilebilir', async ({ page }) => {
    await page.clock.install({ time: WED });
    await page.goto('/#kilo');
    await page.evaluate(() => { for (let i = 1; i <= 20; i++) S.w.push({ d: '2026-11-' + String(i).padStart(2, '0'), kg: 80 + i / 10 }); save(); });
    await expect(page.locator('#wList li')).toHaveCount(14);
    await expect(page.locator('#wMore')).toHaveText('Tüm tartıları göster (20)');
    await page.click('#wMore');
    await expect(page.locator('#wList li')).toHaveCount(20);
    await page.click('#wMore');
    await expect(page.locator('#wList li')).toHaveCount(14);
  });

  test('az tartı varken "tümünü göster" görünmez', async ({ page }) => {
    await page.goto('/#kilo');
    await page.fill('#wIn', '80'); await page.click('#wForm button');
    await expect(page.locator('#wMore')).toBeHidden();
  });

  test('hareket adı değişince kg ve set geçmişi korunur', async ({ page }) => {
    await page.clock.install({ time: WED });
    await page.goto('/#bugun');
    await page.locator('#exList button[data-ex="0"][data-s="0"]').click();
    await page.locator('[data-kg="0"]').fill('100'); await page.locator('[data-kg="0"]').blur();
    await page.evaluate(() => { location.hash = 'ayarlar'; });
    const la = page.locator('.wk', { has: page.locator('input[data-wf="n"][value="Lower A"]') });
    await la.locator('summary').click();
    await la.locator('.erow').first().locator('input[data-ef="0"]').fill('Back squat');
    await page.click('#cfgForm button[type=submit]');
    await expect(page.locator('#exList h3').first()).toHaveText('Back squat');
    await expect(page.locator('[data-kg="0"]')).toHaveValue('100');
    await expect(page.locator('#exList button[data-ex="0"][data-s="0"]')).toHaveClass(/done/);
    const r = await page.evaluate(() => ({ kg: S.kg, sets: S.sets }));
    expect(r).toEqual({ kg: { 'Back squat': 100 }, sets: { '2026-12-09': { 'Back squat': [true] } } });
  });

  test('aynı ad başka antrenmanda da varsa eski adın geçmişi silinmez', async ({ page }) => {
    await page.clock.install({ time: WED });
    await page.goto('/#bugun');
    // Leg curl hem Lower A'da hem Lower B'de var
    await page.locator('[data-kg="3"]').fill('40'); await page.locator('[data-kg="3"]').blur();
    await page.evaluate(() => { location.hash = 'ayarlar'; });
    const la = page.locator('.wk', { has: page.locator('input[data-wf="n"][value="Lower A"]') });
    await la.locator('summary').click();
    await la.locator('.erow').nth(3).locator('input[data-ef="0"]').fill('Lying leg curl');
    await page.click('#cfgForm button[type=submit]');
    expect(await page.evaluate(() => S.kg)).toEqual({ 'Leg curl': 40, 'Lying leg curl': 40 });
  });
});

base.test('zayıf internette uygulama telefondaki kopyadan hızlı açılır', async ({ browser }) => {
  const ctx = await browser.newContext({ serviceWorkers: 'allow', baseURL: 'http://127.0.0.1:4173' });
  const page = await ctx.newPage();
  await ctx.route('**/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ body: '' }));
  await page.goto('/');
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.register('sw.js');
    await new Promise(ok => { const w = reg.installing || reg.waiting || reg.active; if (w.state === 'activated') return ok(); w.addEventListener('statechange', () => w.state === 'activated' && ok()); });
  });
  await page.reload(); // artık service worker kontrol ediyor
  // Ağ çok yavaş: her yerel istek 15 sn gecikiyor
  await ctx.route(/127\.0\.0\.1:4173/, async r => { await new Promise(res => setTimeout(res, 15000)); r.continue().catch(() => {}); });
  const t0 = Date.now();
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 14000 });
  expect(Date.now() - t0).toBeLessThan(12000);
  await ctx.close().catch(() => {});
});

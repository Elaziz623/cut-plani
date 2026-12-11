const { test, expect, clickReload } = require('./fixtures');

// Hedef türüne (yağ verme / koruma / kas kazanma) göre değişen metinler ve kilo grafiği.
const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const PERSEMBE = new Date(2026, 11, 10, 12, 0, 0);
const BULK = { mode: 'bulk', goalLo: 80, goalHi: 82, kcalLo: 2800, kcalHi: 3000, protLo: 150, protHi: 170, lossLo: 0, lossHi: 0, gainLo: 0.1, gainHi: 0.25 };

test.afterEach(async ({ page }) => { expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]); });
test.use({ state: { user: RECEP } });

test('kas kazanmada hedef bandı grafikte görünür', async ({ page }) => {
  await page.clock.setFixedTime(PERSEMBE);
  await page.goto('/#kilo');
  await page.evaluate(c => { S.cfg = c; S.w = [{ d: '2026-12-01', kg: 76.2 }, { d: '2026-12-08', kg: 76.9 }]; save(); }, BULK);
  await expect(page.locator('#chart rect')).toHaveCount(1);
  const [y, h] = await page.evaluate(() => { const r = document.querySelector('#chart rect'); return [+r.getAttribute('y'), +r.getAttribute('height')]; });
  expect(y).toBeGreaterThanOrEqual(0);
  expect(h).toBeGreaterThan(0);
});

test('korumada hedefin altındaysan alt sınır yazılır', async ({ page }) => {
  await page.goto('/#kilo');
  await page.evaluate(() => { S.cfg = { mode: 'koru', goalLo: 78, goalHi: 80, lossLo: 0, lossHi: 0 }; S.w = [{ d: '2026-12-01', kg: 76 }]; save(); });
  await expect(page.locator('#stLeftL')).toHaveText('Hedefe (78 kg)');
  await expect(page.locator('#stLeft')).toHaveText('2,0 kg');
});

test('kas kazanmada yağ vermeye özgü öğütler gösterilmez', async ({ page }) => {
  await page.clock.setFixedTime(PERSEMBE);
  await page.goto('/#menu');
  await expect(page.locator('#fRules li')).toHaveCount(4);
  await expect(page.locator('#fRules')).toContainText('yarım porsiyon');
  await expect(page.locator('#wNote')).toContainText('Yağ verirken');
  await page.evaluate(c => { S.cfg = c; save(); }, BULK);
  await expect(page.locator('#fRules')).not.toContainText('yarım porsiyon');
  await expect(page.locator('#fRules')).toContainText('yoğun kalorili');
  await expect(page.locator('#wNote')).not.toContainText('Yağ verirken');
  await page.goto('/#bugun');
  await expect(page.locator('#exList')).toContainText('7–10 bin adım');
});

test('çıkışta hedef yardımcısının cihazdaki bilgileri silinir', async ({ page }) => {
  await page.goto('/#hesap');
  await page.evaluate(() => localStorage.setItem('y-hedef-u-recep', '{"age":30}'));
  await clickReload(page, '#accOut');
  await expect(page.locator('#auth')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('y-hedef-u-recep'))).toBeNull();
});

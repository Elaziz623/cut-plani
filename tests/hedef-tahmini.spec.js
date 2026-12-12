const { test, expect } = require('./fixtures');

// Vücut › hedefe varış tahmini: son 4 haftanın 7 günlük ortalamasının hızından hesaplanır, veri yazmaz.
const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const PERSEMBE = new Date(2026, 11, 10, 12, 0, 0);
const CUT = { goalLo: 76, goalHi: 78, kcalLo: 2000, kcalHi: 2200, protLo: 150, protHi: 170, lossLo: 0.5, lossHi: 0.7 };
// Her gün bir tartı: başlangıç kilosu, günlük değişim, kaç gün, son gün
const seri = (kg0, adim, gun, son = '2026-12-10') => {
  const out = [], e = new Date(son + 'T00:00:00Z');
  for (let i = gun - 1; i >= 0; i--) {
    const d = new Date(e - i * 864e5).toISOString().slice(0, 10);
    out.push({ d, kg: Math.round((kg0 + adim * (gun - 1 - i)) * 10) / 10 });
  }
  return out;
};
const kur = (page, cfg, w) => page.evaluate(([c, w]) => { S.cfg = c; S.w = w; save(); }, [cfg, w]);

test.afterEach(async ({ page }) => { expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]); });
test.use({ state: { user: RECEP } });
test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(PERSEMBE); await page.goto('/#kilo'); });

test('yağ verirken düşüş hızından varış tarihi tahmin edilir', async ({ page }) => {
  await kur(page, CUT, seri(83, -0.1, 40));
  const eta = page.locator('#wEta');
  await expect(eta).toBeVisible();
  await expect(eta).toContainText('Son 4 hafta: haftada −0,7 kg.');
  await expect(eta).toContainText('tahmini varış: 25 Aralık (yaklaşık 2 hafta)');
  // Veri biçimi değişmez: sadece cfg ve w yazılır
  expect(await page.evaluate(() => Object.keys(S).includes('eta'))).toBe(false);
});

test('başka yıla düşen tarih yılıyla yazılır', async ({ page }) => {
  await kur(page, CUT, seri(86, -0.05, 40));
  await expect(page.locator('#wEta')).toContainText(/tahmini varış: \d+ \S+ 2027/);
});

test('2 haftadan az tartı varsa tarih uydurulmaz', async ({ page }) => {
  await kur(page, CUT, [{ d: '2026-12-03', kg: 80 }, { d: '2026-12-10', kg: 79.5 }]);
  await expect(page.locator('#wEta')).toHaveText('Tahmin için en az 2 haftalık tartı gerekli.');
});

test('kilo ters yöne gidiyorsa tarih verilmez', async ({ page }) => {
  await kur(page, CUT, seri(80, 0.05, 40));
  await expect(page.locator('#wEta')).toContainText('Bu hızla hedefe yaklaşmıyorsun; ortalama düşmüyor.');
  await expect(page.locator('#wEta')).not.toContainText('varış');
});

test('son tartı 2 haftadan eskiyse yeni tartı istenir', async ({ page }) => {
  await kur(page, CUT, seri(83, -0.1, 40, '2026-11-20'));
  await expect(page.locator('#wEta')).toHaveText('Tahmin için yeni bir tartı gir.');
});

test('hedefteyken ve korumada aralıktayken satır gizlenir', async ({ page }) => {
  await kur(page, CUT, seri(77, 0, 30));
  await expect(page.locator('#stLeft')).toHaveText('Hedefte');
  await expect(page.locator('#wEta')).toBeHidden();
  await kur(page, { ...CUT, mode: 'koru', goalLo: 76, goalHi: 80, lossLo: 0, lossHi: 0 }, seri(78, 0, 30));
  await expect(page.locator('#wEta')).toBeHidden();
});

test('kas kazanırken artış hızından tahmin edilir', async ({ page }) => {
  await kur(page, { ...CUT, mode: 'bulk', goalLo: 80, goalHi: 82, lossLo: 0, lossHi: 0, gainLo: 0.2, gainHi: 0.3 }, seri(74, 0.04, 40));
  await expect(page.locator('#wEta')).toContainText('haftada +0,3 kg.');
  await expect(page.locator('#wEta')).toContainText('tahmini varış:');
});

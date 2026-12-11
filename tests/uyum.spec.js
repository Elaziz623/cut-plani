const { test, expect } = require('./fixtures');

// Y içindeki uygulamaların birlikte çalışması: Y Takvim ↔ Y Fit geçişleri, gereksiz yeniden çizim,
// hatırlatmanın Y Fit ekranında konumu, gün değişimi kancaları.
const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const PERSEMBE = new Date('2026-12-10T09:00:00+01:00'); // 10 Aralık 2026 Perşembe

test.afterEach(async ({ page }) => { expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('Uygulamalar arası uyum', () => {
  test.use({ state: { user: RECEP } });

  test('takvimden açılan eski gün geçicidir: Y Fit\'e sonra girince kilo ve beslenme bugüne döner', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await expect(page.locator('#tkSt')).toHaveText('Kaydedildi');
    await page.evaluate(() => {
      S.w = [{ d: '2026-12-01', kg: 79 }];
      S.log = { '2026-12-01': [{ id: 'a', n: 'Tavuk', q: 1, kcal: 650, p: 50, src: 'man', t: 1 }] };
      save();
    });
    await page.click('[data-tkd="2026-12-01"]');
    // Kilo satırı: o gün açılır
    await page.click('[data-tkgo="kilo"]');
    await expect(page).toHaveURL(/#kilo$/);
    await expect(page.locator('#wDate')).toHaveValue('2026-12-01');
    // Takvime dönüp beslenmeye geç: o gün açılır
    await page.goBack();
    await expect(page).toHaveURL(/#takvim$/);
    await page.click('[data-tkgo="menu"]');
    await expect(page).toHaveURL(/#menu$/);
    await expect(page.locator('#fListH')).not.toHaveText('Bugün yediklerin');
    // Ana menüden Y Fit'e normal girişte ikisi de bugünde
    await page.goto('/#ana');
    await page.click('.tile >> text=Y Fit');
    await page.click('#cut nav a[data-v="kilo"]');
    await expect(page.locator('#wDate')).toHaveValue('2026-12-10');
    await page.click('#cut nav a[data-v="menu"]');
    await expect(page.locator('#fListH')).toHaveText('Bugün yediklerin');
  });

  test('takvimden açılan gün Y Fit içinde gezerken korunur', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await expect(page.locator('#tkSt')).toHaveText('Kaydedildi');
    await page.evaluate(() => { S.log = { '2026-12-01': [{ id: 'a', n: 'Tavuk', q: 1, kcal: 650, p: 50, src: 'man', t: 1 }] }; save(); });
    await page.click('[data-tkd="2026-12-01"]');
    await page.click('[data-tkgo="menu"]');
    await page.click('#cut nav a[data-v="bugun"]');
    await page.click('#cut nav a[data-v="menu"]');
    await expect(page.locator('#fListH')).not.toHaveText('Bugün yediklerin');
  });

  test('set işaretlemek ekranı bir kez çizer; takvim gizliyken çizilmez, açılınca güncel', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-09T10:00:00+01:00')); // Çarşamba: örnek planda antrenman var
    await page.goto('/#bugun');
    await expect(page.locator('#saveSt')).toHaveText('Kaydedildi');
    await page.evaluate(() => {
      window.__n = { all: 0 };
      const ra = window.renderAll; window.renderAll = () => { window.__n.all++; ra(); };
      document.getElementById('tkGrid').innerHTML = '<i id="eski"></i>';
    });
    await page.locator('#exList button[data-ex]').first().click();
    await expect(page.locator('#saveSt')).toHaveText('Kaydedildi');
    await page.waitForTimeout(100);
    // Kaydın kendisi 1 kez çizer; sunucudan dönen aynı veri tekrar çizdirmez
    expect(await page.evaluate(() => window.__n.all)).toBe(1);
    // Takvim Y Fit'teyken çizilmedi
    await expect(page.locator('#eski')).toHaveCount(1);
    await page.goto('/#takvim');
    await expect(page.locator('#eski')).toHaveCount(0);
    await expect(page.locator('[data-tkd="2026-12-09"] b.fit')).toHaveCount(1);
  });

  test('başka cihazdan gelen Y Fit verisi yine çizilir (açık takvimde de)', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await expect(page.locator('#tkSt')).toHaveText('Kaydedildi');
    await page.evaluate(() => window.__fb.put('users/u-recep/apps/cutplan/ay/2026-12', { t: 5, sets: { '2026-12-09': JSON.stringify({ Squat: [true, true] }) } }));
    await expect(page.locator('[data-tkd="2026-12-09"] b.fit')).toHaveCount(1);
  });

  test('takvimde kendi kaydımızın yankısı ekranı tekrar çizmez; başka cihazdan gelen çizer', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await expect(page.locator('#tkSt')).toHaveText('Kaydedildi');
    await page.evaluate(() => { tkPut('x1', { n: 'Doktor', d: '2026-12-11' }); document.getElementById('tkGrid').dataset.mark = '1'; });
    await page.waitForTimeout(100);
    await expect(page.locator('#tkGrid')).toHaveAttribute('data-mark', '1');
    await expect(page.locator('[data-tkd="2026-12-11"] .ch:not(.hol)')).toHaveText('Doktor');
    await page.evaluate(() => {
      const d = 'users/u-recep/apps/takvim';
      window.__fb.put(d, { e: { x2: JSON.stringify({ n: 'Spor', d: '2026-12-12' }) } }, true);
    });
    await expect(page.locator('[data-tkd="2026-12-12"] .ch:not(.hol)')).toHaveText('Spor');
  });

  test('hatırlatma Y Fit ekranındayken en üstte çıkar, alt menüyü kapatmaz', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#bugun');
    await page.evaluate(() => { document.getElementById('tkToastT').textContent = 'Toplantı'; document.getElementById('tkToast').hidden = false; });
    const box = await page.locator('#tkToast').boundingBox();
    expect(box.y).toBeLessThan(100);
    await page.goto('/#takvim');
    const box2 = await page.locator('#tkToast').boundingBox();
    expect(box2.y).toBeGreaterThan(500);
  });

  test('çıkışta Y Fit ve Y Takvim verisi bellekten silinir', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await expect(page.locator('#tkSt')).toHaveText('Kaydedildi');
    await page.evaluate(() => { S.w = [{ d: '2026-12-01', kg: 79 }]; save(); tkPut('x1', { n: 'Doktor', d: '2026-12-11' }); });
    await page.evaluate(() => subsStop());
    expect(await page.evaluate(() => [S.w.length, Object.keys(TK).length, ref, tkRef])).toEqual([0, 0, null, null]);
  });
});

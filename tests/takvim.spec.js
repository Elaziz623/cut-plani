const { test, expect } = require('./fixtures');

// Y Takvim: ay görünümü, etkinlik ekleme/düzenleme/silme, tekrar, Y Fit özeti.
const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const DOC = 'users/u-recep/apps/takvim';
const PERSEMBE = new Date(2026, 11, 10, 9, 0, 0); // 10 Aralık 2026 Perşembe
const events = page => page.evaluate(d => Object.fromEntries(Object.entries((window.__fb.docs[d] || {}).e || {}).map(([k, v]) => [k, JSON.parse(v)])), DOC);

test.afterEach(async ({ page }) => { expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('Y Takvim', () => {
  test.use({ state: { user: RECEP } });

  test('ana menüden açılır, bugünün ayı görünür', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#ana');
    await page.click('.tile >> text=Y Takvim');
    await expect(page).toHaveURL(/#takvim$/);
    await expect(page.locator('#tkMonth')).toHaveText('Aralık 2026');
    await expect(page.locator('#tkGrid button.now')).toHaveAttribute('data-tkd', '2026-12-10');
    await expect(page.locator('#tkDayH')).toContainText('10 Aralık Perşembe · bugün');
    await expect(page.locator('#tkList')).toContainText('Bu gün için etkinlik yok.');
    // Ay değiştirme ve Bugün düğmesi
    await page.click('#tkNext');
    await expect(page.locator('#tkMonth')).toHaveText('Ocak 2027');
    await expect(page.locator('#tkGrid button.sel')).toHaveAttribute('data-tkd', '2027-01-01');
    await page.click('#tkToday');
    await expect(page.locator('#tkMonth')).toHaveText('Aralık 2026');
  });

  test('etkinlik eklenir, kaydedilir, düzenlenir ve silinir (geri alınabilir)', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await page.click('[data-tkd="2026-12-15"]');
    await page.click('#tkAdd');
    await expect(page.locator('#tkFormH')).toHaveText('Yeni etkinlik');
    await expect(page.locator('#tkD')).toHaveValue('2026-12-15');
    // Doğrulama
    await page.click('#tkForm button[type=submit]');
    await expect(page.locator('#tkErr')).toHaveText('Bir başlık yaz.');
    await page.fill('#tkN', 'Diş hekimi');
    await page.fill('#tkS', '14:30');
    await page.fill('#tkB', '14:00');
    await page.click('#tkForm button[type=submit]');
    await expect(page.locator('#tkErr')).toHaveText('Bitiş saati başlangıçtan sonra olmalı.');
    await page.fill('#tkB', '15:15');
    await page.fill('#tkNot', '<b>kart</b> getir');
    await page.click('[data-tkc="3"]');
    await page.click('#tkForm button[type=submit]');

    await expect(page).toHaveURL(/#takvim$/);
    await expect(page.locator('#tkList .tkev')).toHaveCount(1);
    await expect(page.locator('#tkList .tkev')).toContainText('Diş hekimi');
    await expect(page.locator('#tkList .tkev')).toContainText('<b>kart</b> getir'); // HTML olarak değil, metin olarak
    await expect(page.locator('[data-tkd="2026-12-15"] .dots i')).toHaveCount(1);
    const saved = Object.values(await events(page));
    expect(saved).toEqual([{ n: 'Diş hekimi', d: '2026-12-15', s: '14:30', b: '15:15', c: 3, not: '<b>kart</b> getir' }]);

    // Düzenle
    await page.click('#tkList .tkev');
    await expect(page.locator('#tkFormH')).toHaveText('Etkinliği düzenle');
    await expect(page.locator('#tkN')).toHaveValue('Diş hekimi');
    await expect(page.locator('#tkDelOne')).toBeHidden();
    await page.fill('#tkN', 'Diş kontrolü');
    await page.click('#tkForm button[type=submit]');
    await expect(page.locator('#tkList .tkev')).toContainText('Diş kontrolü');
    expect(Object.keys(await events(page))).toHaveLength(1);

    // Sil + geri al
    await page.click('#tkList .tkev');
    await page.click('#tkDelAll');
    await expect(page.locator('#tkList .tkev')).toHaveCount(0);
    expect(await events(page)).toEqual({});
    await page.click('#undoB');
    await expect(page.locator('#tkList .tkev')).toContainText('Diş kontrolü');
    expect(Object.values(await events(page))[0].n).toBe('Diş kontrolü');
  });

  test('haftalık tekrar: her hafta görünür, son günde biter, tek gün silinebilir', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await page.click('#tkAdd');
    await page.fill('#tkN', 'Boşnakça kursu');
    await page.selectOption('#tkR', 'h');
    await expect(page.locator('#tkUW')).toBeVisible();
    await page.fill('#tkU', '2026-12-24');
    await page.click('#tkForm button[type=submit]');
    for (const d of ['2026-12-10', '2026-12-17', '2026-12-24'])
      await expect(page.locator(`[data-tkd="${d}"] .dots i`), d).toHaveCount(1);
    for (const d of ['2026-12-03', '2026-12-11', '2026-12-31'])
      await expect(page.locator(`[data-tkd="${d}"] .dots i`), d).toHaveCount(0);
    await expect(page.locator('#tkList .tkev')).toContainText('Her hafta');
    await expect(page.locator('#tkList .tkev')).toContainText('Tüm gün');

    // 17 Aralık'ı tekrardan çıkar
    await page.click('[data-tkd="2026-12-17"]');
    await page.click('#tkList .tkev');
    await expect(page.locator('#tkDelAll')).toHaveText('Tümünü sil');
    await page.click('#tkDelOne');
    await expect(page.locator('[data-tkd="2026-12-17"] .dots i')).toHaveCount(0);
    await expect(page.locator('[data-tkd="2026-12-24"] .dots i')).toHaveCount(1);
    expect(Object.values(await events(page))[0].x).toEqual(['2026-12-17']);
  });

  test('Y Fit özeti: yapılan antrenman, kilo, beslenme; dokununca o gün açılır', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await page.evaluate(() => {
      S.sets = { '2026-12-08': { 'Bench press': [true, true, false] } };
      S.w = [{ d: '2026-12-08', kg: 78.4 }];
      S.log = { '2026-12-08': [{ id: 'a', n: 'Tavuk', q: 1, kcal: 650, p: 50, src: 'man', t: 1 }] };
      save();
    });
    await expect(page.locator('[data-tkd="2026-12-08"] .dots b')).toHaveCount(1);
    await page.click('[data-tkd="2026-12-08"]');
    await expect(page.locator('#tkFit')).toBeVisible();
    await expect(page.locator('#tkFitL')).toContainText('2 set yapıldı');
    await expect(page.locator('#tkFitL')).toContainText('78,4 kg');
    await expect(page.locator('#tkFitL')).toContainText('650 kcal · 50 g protein');
    await page.click('[data-tkgo="menu"]');
    await expect(page).toHaveURL(/#menu$/);
    await expect(page.locator('#v-menu')).toBeVisible();
    await expect(page.locator('#fDay')).not.toHaveText('Bugün');
  });

  test('başka cihazdan gelen etkinlik görünür; bozuk kayıt yok sayılır', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await page.evaluate(d => window.__fb.put(d, { v: 1, t: 1, e: { a1: JSON.stringify({ n: 'Doğum günü', d: '2020-12-10', r: 'y', c: 'constructor' }), bozuk: '{x', b2: JSON.stringify({ n: 5 }) } }), DOC);
    await expect(page.locator('#tkList .tkev')).toHaveCount(1);
    await expect(page.locator('#tkList .tkev')).toContainText('Doğum günü');
    await expect(page.locator('#tkList .tkev')).toHaveAttribute('style', '--c:#7c3aed');
  });
});

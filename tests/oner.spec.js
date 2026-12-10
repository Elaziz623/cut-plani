const { test, expect } = require('./fixtures');

const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const AKSAM = new Date(2026, 11, 10, 20, 0, 0);

test.afterEach(async ({ page }) => { expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('Bugün ne yesem?', () => {
  test.use({ state: { user: RECEP } });

  test('öneri mantığı: kalana sığar, protein öne alınır, yağ hedefi aşılmaz', async ({ page }) => {
    await page.goto('/#menu');
    const r = await page.evaluate(() => {
      const foods = [
        { id: 'a', n: 'Tavuk', kcal: 300, p: 45, c: 0, f: 8 },
        { id: 'b', n: 'Börek', kcal: 320, p: 8, c: 30, f: 20 },
        { id: 'c', n: 'Pizza', kcal: 900, p: 35, c: 100, f: 40 },
        { id: 'd', n: 'Fıstık', kcal: 300, p: 14, c: 6, f: 25 },
        { id: 'z', n: 'Su', kcal: 0, p: 0, c: 0, f: 0 }
      ];
      const rem = { mode: 'cut', kcal: 350, kt: 250, p: 40, pHi: 60 };
      const a = suggestFoods(rem, foods, 1);
      const b = suggestFoods(Object.assign({}, rem, { fHi: 5 }), foods.filter(x => x.id !== 'a'), 1);
      return {
        first: a[0].food.n, names: a.map(o => o.food.n), maxK: Math.max(...a.map(o => o.kcal)),
        fatLast: b[b.length - 1].food.n,
        full: suggestFoods(Object.assign({}, rem, { kcal: 50 }), foods, 1).length,
        n: [mealsLeft(8), mealsLeft(13), mealsLeft(21)]
      };
    });
    expect(r.first).toBe('Tavuk');
    expect(r.names).not.toContain('Su');
    expect(r.maxK).toBeLessThanOrEqual(380);
    expect(r.fatLast).toBe('Fıstık');
    expect(r.full).toBe(0);
    expect(r.n).toEqual([3, 2, 1]);
  });

  test('akşam: kalan hedefe göre Yemeklerim\'den önerir, Ekle günlüğe yazar', async ({ page }) => {
    await page.clock.setFixedTime(AKSAM);
    await page.goto('/#menu');
    await page.evaluate(() => { S.cfg = Object.assign({}, S.cfg || {}, { fatLo: 60, fatHi: 80, carbLo: 200, carbHi: 250 }); setDay(today(), [{ id: 'x', n: 'Gün', q: 1, kcal: 2000, p: 120, c: null, f: null, src: 'man', t: 1 }]); });
    await page.click('#fOner');
    await expect(page.locator('#fOner')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#onerRem')).toHaveText('Kalan: 400 kcal · 30 g protein · karb. en çok 250 g · yağ en çok 80 g');
    const fits = await page.evaluate(() => [...document.querySelectorAll('#fPanel *')].every(el => el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1));
    expect(fits, 'öneri paneli ekrandan taşmamalı').toBe(true);
    const rows = page.locator('#onerL li');
    await expect(rows).toHaveCount(4);
    const first = await rows.first().locator('b').textContent();
    await rows.first().locator('[data-oner-add]').click();
    await expect(page.locator('#onerOk')).toContainText('Eklendi: ' + first);
    await expect(page.locator('#fList li')).toHaveCount(2);
    const log = await page.evaluate(() => dayLog(today()));
    expect(log[1]).toMatchObject({ n: first, src: 'fav' });
    expect(log[1].kcal).toBeLessThanOrEqual(430);
    // Panel açık kalır, kalan güncellenir
    await expect(page.locator('#onerRem')).not.toHaveText('Kalan: 400 kcal · 30 g protein · karb. en çok 250 g · yağ en çok 80 g');
    await page.click('#fOner');
    await expect(page.locator('#onerB')).toHaveCount(0);
  });

  test('kalori dolunca, liste boşken ve geçmiş günde', async ({ page }) => {
    await page.clock.setFixedTime(AKSAM);
    await page.goto('/#menu');
    await page.evaluate(() => setDay(today(), [{ id: 'x', n: 'Gün', q: 1, kcal: 2380, p: 100, c: null, f: null, src: 'man', t: 1 }]));
    await page.click('#fOner');
    await expect(page.locator('#onerNone')).toContainText('kalori hedefini doldurdun');
    await expect(page.locator('#onerNone')).toContainText('Proteinin 50 g eksik');
    await page.evaluate(() => { setDay(today(), []); setFoods([]); save(); });
    await expect(page.locator('#onerNone')).toContainText('Yemeklerim listen boş');
    await page.click('#onerFav');
    await expect(page.locator('#favL')).toBeVisible();
    await page.click('#fPrev');
    await expect(page.locator('#fOner')).toBeHidden();
  });
});

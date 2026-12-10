// Dinlenme sayacı: bugünün seti işaretlenince başlar, +30 sn / Geç, ayarlardan süre ya da kapalı.
const { test, expect } = require('./fixtures');

const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const WED = new Date('2026-12-09T10:00:00+01:00'); // Çarşamba: örnek planda Lower A

test.afterEach(async ({ page }) => { expect(page.errors || [], 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('Dinlenme sayacı', () => {
  test.use({ state: { user: RECEP } });

  test('set işaretlenince 1:30 başlar, +30 sn ekler, bitince kapanır', async ({ page }) => {
    await page.clock.install({ time: WED });
    await page.goto('/#bugun');
    await expect(page.locator('#restT')).toBeHidden();
    await page.locator('#exList button[data-ex]').first().click();
    await expect(page.locator('#restT')).toBeVisible();
    await expect(page.locator('#restN')).toHaveText('1:30');
    await page.clock.runFor(10000);
    await expect(page.locator('#restN')).toHaveText('1:20');
    await page.click('#restAdd');
    await expect(page.locator('#restN')).toHaveText('1:50');
    await page.clock.runFor(110000);
    await expect(page.locator('#restT')).toHaveText(/Dinlenme bitti/);
    await page.clock.runFor(5000);
    await expect(page.locator('#restT')).toBeHidden();
  });

  test('set kaldırılınca başlamaz, Geç kapatır', async ({ page }) => {
    await page.clock.install({ time: WED });
    await page.goto('/#bugun');
    const b = page.locator('#exList button[data-ex]').first();
    await b.click();
    await page.click('#restSkip');
    await expect(page.locator('#restT')).toBeHidden();
    await b.click(); // işareti kaldır
    await expect(b).not.toHaveClass(/done/);
    await expect(page.locator('#restT')).toBeHidden();
  });

  test('başka günün seti sayacı başlatmaz', async ({ page }) => {
    await page.clock.install({ time: WED });
    await page.goto('/#bugun');
    await page.click('#days button[data-d="2"]');
    await page.locator('#exList button[data-ex]').first().click();
    await expect(page.locator('#restT')).toBeHidden();
  });

  test('ayarlardan süre değişir ve kapatılabilir', async ({ page }) => {
    await page.clock.install({ time: WED });
    await page.goto('/#ayarlar');
    await expect(page.locator('#cRest')).toHaveValue('90');
    await page.selectOption('#cRest', '180');
    await page.click('#cfgForm button[type=submit]');
    await expect(page).toHaveURL(/#bugun/);
    expect(await page.evaluate(() => S.cfg.rest)).toBe(180);
    await page.locator('#exList button[data-ex]').first().click();
    await expect(page.locator('#restN')).toHaveText('3:00');
    await page.click('#restSkip');
    await page.goto('/#ayarlar');
    await page.selectOption('#cRest', '0');
    await page.click('#cfgForm button[type=submit]');
    await page.locator('#exList button[data-ex]').nth(1).click();
    await expect(page.locator('#restT')).toBeHidden();
  });
});

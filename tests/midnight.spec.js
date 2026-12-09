const { test, expect } = require('./fixtures');

const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };

test.afterEach(async ({ page }) => {
  expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]);
});

test.describe('Gece yarısı', () => {
  test.use({ state: { user: RECEP } });

  test('açık kalan uygulama yeni güne geçer', async ({ page }) => {
    // Çarşamba 9 Aralık 2026, 23:58 (Europe/Sarajevo)
    await page.clock.install({ time: new Date('2026-12-09T23:58:00+01:00') });
    await page.goto('/#bugun');
    await expect(page.locator('#dayName')).toHaveText('Çarşamba · bugün');
    await page.evaluate(() => { location.hash = 'menu'; });
    await expect(page.locator('#fDay')).toHaveText('Bugün');
    await page.click('[data-add="fav"]');
    await page.locator('#favL li', { hasText: 'Öğle' }).locator('[data-fav-add]').click();
    await expect(page.locator('#fK')).toHaveText('650 / 2.400 kcal');

    await page.clock.runFor(3 * 60 * 1000); // gece yarısını geç
    await expect(page.locator('#fDay')).toHaveText('Bugün');
    await expect(page.locator('#fK')).toHaveText('0 / 2.400 kcal');
    await expect(page.locator('#fNext')).toBeDisabled();
    await page.click('#fPrev');
    await expect(page.locator('#fDay')).toHaveText('Dün');
    await expect(page.locator('#fK')).toHaveText('650 / 2.400 kcal');
    await page.evaluate(() => { location.hash = 'bugun'; });
    await expect(page.locator('#dayName')).toHaveText('Perşembe · bugün');
    await expect(page.locator('#todayLbl')).toContainText('10 Aralık');
  });

  test('elle seçilen gün korunur', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-09T23:58:00+01:00') });
    await page.goto('/#bugun');
    await page.click('#days button[data-d="6"]');
    await expect(page.locator('#dayName')).toHaveText('Cumartesi');
    await page.clock.runFor(3 * 60 * 1000);
    await expect(page.locator('#dayName')).toHaveText('Cumartesi');
    await expect(page.locator('#days button[data-d="4"]')).toBeVisible();
  });
});

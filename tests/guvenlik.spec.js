const { test, expect } = require('./fixtures');

const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };

test.afterEach(async ({ page }) => {
  expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]);
});

test.describe('Çıkış', () => {
  test.use({ state: { user: RECEP } });
  test('çıkışta telefondaki veri kopyası silinir ve giriş ekranı açılır', async ({ page }) => {
    await page.goto('/#hesap');
    await page.click('#accOut');
    await expect(page.locator('#auth')).toBeVisible();
    const c = await page.evaluate(() => window.__fb.calls);
    expect(c.terminated).toBe(true);
    expect(c.cleared).toBe(1);
    expect(c.reloaded).toBe(1);
  });
});

test.describe('Çıkış, gönderilmemiş değişiklik varken', () => {
  test.use({ state: { user: RECEP, pendingForever: true } });
  test('önce uyarır, ikinci dokunuşta çıkar', async ({ page }) => {
    await page.goto('/#hesap');
    await page.click('#accOut');
    await expect(page.locator('#accMsg')).toContainText('henüz gönderilmedi', { timeout: 8000 });
    await expect(page.locator('#s-hesap')).toBeVisible();
    await page.click('#accOut');
    await expect(page.locator('#auth')).toBeVisible();
    expect(await page.evaluate(() => window.__fb.calls.cleared)).toBe(1);
  });
});

test.describe('Doğrulanmamış hesaptan çıkış', () => {
  test.use({ state: { user: { uid: 'u-x', email: 'x@test.com', emailVerified: false } } });
  test('önbellek silinir', async ({ page }) => {
    await page.goto('/');
    await page.click('#vOut');
    await expect(page.locator('#auth')).toBeVisible();
    expect(await page.evaluate(() => window.__fb.calls.cleared)).toBe(1);
  });
});

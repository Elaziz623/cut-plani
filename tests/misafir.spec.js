const { test, expect, clickReload } = require('./fixtures');

// Misafir (hesapsız) kullanım: anonim giriş, hesaba dönüştürme, oturumu kapatınca verinin silinmesi.
const GUEST = { uid: 'g-1', isAnonymous: true };
const MAIN = 'users/g-1/apps/cutplan';

test.afterEach(async ({ page }) => {
  expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]);
});

test('giriş ekranında "Hesapsız devam et" misafir olarak ana menüyü açar', async ({ page }) => {
  await page.goto('/');
  await page.click('#aGuest');
  await expect(page.locator('#home')).toBeVisible();
  await expect(page.locator('#hMail')).toHaveText('Misafir');
  await page.click('#apps a.tile');
  await expect(page.locator('#cut')).toBeVisible();
});

test.describe('misafir girişi konsolda kapalıysa', () => {
  test.use({ state: { noAnon: true } });
  test('anlaşılır hata gösterir', async ({ page }) => {
    await page.goto('/');
    await page.click('#aGuest');
    await expect(page.locator('#aGErr')).toContainText('Misafir girişi şu an kapalı');
    await expect(page.locator('#auth')).toBeVisible();
  });
});

test.describe('misafir oturumu', () => {
  test.use({ state: { user: GUEST } });

  test('veri kaydedilir; hesap ekranında uyarı var, şifre ve bildirim alanları yok', async ({ page }) => {
    await page.goto('/#kilo');
    await page.fill('#wIn', '81.5');
    await page.click('#wForm button[type=submit]');
    await expect.poll(() => page.evaluate(p => !!window.__fb.docs[p], MAIN)).toBe(true);
    await page.goto('/#hesap');
    await expect(page.locator('#gCard')).toBeVisible();
    await expect(page.locator('#accMail')).toHaveText('Misafir');
    await expect(page.locator('#accReset')).toBeHidden();
    await expect(page.locator('#repCard')).toBeHidden();
  });

  test('hesap oluşturunca aynı kullanıcı kalır, doğrulama ekranı açılır', async ({ page }) => {
    await page.goto('/#kilo');
    await page.fill('#wIn', '80');
    await page.click('#wForm button[type=submit]');
    await expect.poll(() => page.evaluate(p => !!window.__fb.docs[p], MAIN)).toBe(true);
    await page.goto('/#hesap');
    await page.fill('#gMail', 'yeni@test.com');
    await page.fill('#gPass', 'sifre1234');
    await page.fill('#gPass2', 'farkli123');
    await page.click('#gGo');
    await expect(page.locator('#gMsg')).toContainText('aynı değil');
    await page.fill('#gPass2', 'sifre1234');
    await page.click('#gGo');
    await expect(page.locator('#verify')).toBeVisible();
    await expect(page.locator('#vMail')).toHaveText('yeni@test.com');
    const c = await page.evaluate(() => window.__fb.calls);
    expect(c.linked).toBe('yeni@test.com');
    expect(c.verifyMails).toBe(1);
    // Veri silinmedi, aynı uid altında duruyor
    expect(await page.evaluate(p => !!window.__fb.docs[p], MAIN)).toBe(true);
    await page.evaluate(() => window.__verifyEmail('yeni@test.com'));
    await page.click('#vDone');
    await expect(page.locator('#home')).toBeVisible();
    await expect(page.locator('#hMail')).toHaveText('yeni@test.com');
  });

  test('oturumu kapatmak önce uyarır, sonra veriyi siler', async ({ page }) => {
    await page.goto('/#kilo');
    await page.fill('#wIn', '80');
    await page.click('#wForm button[type=submit]');
    await expect.poll(() => page.evaluate(p => !!window.__fb.docs[p], MAIN)).toBe(true);
    await page.goto('/#hesap');
    await page.click('#accOut');
    await expect(page.locator('#accMsg')).toContainText('kalıcı olarak silinir');
    await expect(page.locator('#s-hesap')).toBeVisible();
    await clickReload(page, '#accOut');
    await expect(page.locator('#auth')).toBeVisible();
    const c = await page.evaluate(() => window.__fb.calls);
    expect(c.deleted).toContain('g-1');
    expect(c.deleted).toContain(MAIN);
    expect(c.cleared).toBe(1);
  });

  test('yapay zeka misafire kapalı, hesap oluşturmayı önerir', async ({ page }) => {
    await page.goto('/');
    const msg = await page.evaluate(async () => { try { await aiGen('food', [{ text: 'elma' }]); return 'çalıştı'; } catch (e) { return aiErrMsg(e); } });
    expect(msg).toContain('Yapay zeka için hesap gerekiyor');
  });
});

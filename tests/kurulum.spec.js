const fs = require('fs');
const path = require('path');
const { test, expect } = require('./fixtures');

// Uygulamayı yükle (Android: beforeinstallprompt, iPhone: Ana Ekrana Ekle adımları) ve Paylaş kartı (QR kod).
const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const HOME = '#home .inst', AUTH = '#auth .inst', ACC = '#s-hesap .inst';

// Tarayıcının kurulum olayını taklit eder; prompt() çağrıları window.__prompted'da sayılır.
const fireInstall = (page, outcome = 'accepted') => page.evaluate(o => {
  window.__prompted = 0;
  const e = new Event('beforeinstallprompt', { cancelable: true });
  e.prompt = () => { window.__prompted++; return Promise.resolve(); };
  e.userChoice = Promise.resolve({ outcome: o });
  window.dispatchEvent(e);
}, outcome);

test.afterEach(async ({ page }) => {
  expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]);
});

test('manifest kurulabilirlik şartlarını taşır', async ({ request }) => {
  const m = await (await request.get('/manifest.webmanifest')).json();
  expect(m.name).toBeTruthy();
  expect(m.start_url).toBeTruthy();
  expect(['standalone', 'fullscreen', 'minimal-ui']).toContain(m.display);
  const sizes = m.icons.map(i => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const i of m.icons) expect((await request.get('/' + i.src)).status()).toBe(200);
});

test('QR kod dosyaları depoda ve siteyi gösteriyor', async () => {
  const root = path.join(__dirname, '..');
  const svg = fs.readFileSync(path.join(root, 'qr.svg'), 'utf8');
  expect(svg).toContain('elaziz623.github.io/y');
  expect(svg).toContain('viewBox');
  expect(fs.statSync(path.join(root, 'qr.png')).size).toBeGreaterThan(100);
});

test.describe('giriş yapmamış', () => {
  test('kurulum olayı yoksa giriş ekranında kart görünmez; olay gelince görünür', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#auth')).toBeVisible();
    await expect(page.locator(AUTH)).toBeHidden();
    await fireInstall(page);
    await expect(page.locator(AUTH)).toBeVisible();
    await expect(page.locator(AUTH + ' .instGo')).toBeVisible();
  });
});

test.describe('Android / Chrome', () => {
  test.use({ state: { user: RECEP } });

  test('"Uygulamayı yükle" kurulum penceresini açar, kabul edilince kart kaybolur', async ({ page }) => {
    await page.goto('/#ana');
    await expect(page.locator(HOME)).toBeHidden();
    await fireInstall(page);
    await expect(page.locator(HOME)).toBeVisible();
    await expect(page.locator(HOME + ' .instIos')).toBeHidden();
    await page.click(HOME + ' .instGo');
    await expect.poll(() => page.evaluate(() => window.__prompted)).toBe(1);
    await expect(page.locator(HOME)).toBeHidden();
    await page.goto('/#hesap');
    await expect(page.locator(ACC)).toBeHidden();
  });

  test('vazgeçilirse düğme bir sonraki kurulum olayına kadar gizlenir', async ({ page }) => {
    await page.goto('/#ana');
    await fireInstall(page, 'dismissed');
    await page.click(HOME + ' .instGo');
    await expect(page.locator(HOME)).toBeHidden();
    await fireInstall(page);
    await expect(page.locator(HOME + ' .instGo')).toBeVisible();
  });

  test('"Şimdi değil" ana ekrandaki kartı kalıcı kapatır, Hesap ekranındaki kalır', async ({ page }) => {
    await page.goto('/#ana');
    await fireInstall(page);
    await page.click(HOME + ' .instOff');
    await expect(page.locator(HOME)).toBeHidden();
    await page.reload();
    await fireInstall(page);
    await expect(page.locator(HOME)).toBeHidden();
    await page.goto('/#hesap');
    await expect(page.locator(ACC + ' .instGo')).toBeVisible();
  });

  test('kurulum olayı yoksa Hesap ekranı tarayıcı menüsünü tarif eder', async ({ page }) => {
    await page.goto('/#hesap');
    await expect(page.locator(ACC)).toBeVisible();
    await expect(page.locator(ACC + ' .instGo')).toBeHidden();
    await expect(page.locator(ACC + ' .instAlt')).toBeVisible();
  });
});

test.describe('iPhone Safari', () => {
  test.use({
    state: { user: RECEP },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
  });

  test('"Ana Ekrana Ekle" adımları görünür, düğme yok', async ({ page }) => {
    await page.goto('/#ana');
    await expect(page.locator(HOME)).toBeVisible();
    await expect(page.locator(HOME + ' .instIos')).toBeVisible();
    await expect(page.locator(HOME + ' .instIos')).toContainText('Ana Ekrana Ekle');
    await expect(page.locator(HOME + ' .instGo')).toBeHidden();
  });
});

test.describe('zaten kurulu (ana ekrandan açılmış)', () => {
  test.use({ state: { user: RECEP } });

  test('kurulum kartları hiç görünmez', async ({ page }) => {
    await page.addInitScript(() => {
      const mm = window.matchMedia.bind(window);
      window.matchMedia = q => q.includes('display-mode: standalone') ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm(q);
    });
    await page.goto('/#ana');
    await fireInstall(page);
    await expect(page.locator(HOME)).toBeHidden();
    await page.goto('/#hesap');
    await expect(page.locator(ACC)).toBeHidden();
    await expect(page.locator('#shareCard')).toBeVisible();
  });
});

test.describe('Paylaş kartı', () => {
  test.use({ state: { user: RECEP } });

  test('QR kod yüklenir ve "Bağlantıyı paylaş" site adresini paylaşır', async ({ page }) => {
    await page.addInitScript(() => { navigator.share = d => { window.__shared = d; return Promise.resolve(); }; });
    await page.goto('/#hesap');
    const qr = page.locator('#shareCard img.qr');
    await expect(qr).toBeVisible();
    expect(await qr.evaluate(i => i.complete && i.naturalWidth > 0)).toBe(true);
    await page.click('#shareBtn');
    await expect.poll(() => page.evaluate(() => window.__shared && window.__shared.url)).toBe('https://elaziz623.github.io/y/');
  });

  test('paylaşım yoksa bağlantı panoya kopyalanır', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.addInitScript(() => { delete Navigator.prototype.share; });
    await page.goto('/#hesap');
    await page.click('#shareBtn');
    await expect(page.locator('#shareMsg')).toHaveText('Bağlantı kopyalandı.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://elaziz623.github.io/y/');
  });
});

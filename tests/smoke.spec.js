// Duman testi: her PR'da uygulama gerçek bir tarayıcıda açılır, ana ekranlar 390 px telefonda
// açık ve koyu temada gezilir. Eksik dosya, JavaScript hatası ve ekrandan taşan öğe aranır;
// her ekranın görüntüsü test-results/ekranlar/ altına kaydedilir (CI'da "ekran-goruntuleri" olarak yüklenir).
// Gerçek Firebase'e bağlanılmaz: fixtures.js sahte Firebase kullanır.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('./fixtures');

const ROOT = path.join(__dirname, '..');
const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const SHOTS = path.join(ROOT, 'test-results', 'ekranlar');
const SCREENS = [
  ['ana', '#home'], ['bugun', '#v-bugun'], ['kilo', '#v-kilo'], ['menu', '#v-menu'],
  ['plan', '#v-plan'], ['ayarlar', '#v-ayarlar'], ['program', '#v-program'], ['hedef', '#v-hedef'], ['hafta', '#v-hafta'], ['takvim', '#v-takvim'], ['etkinlik', '#v-etkinlik'], ['tkliste', '#v-tkliste'], ['tkayar', '#v-tkayar'], ['hesap', '#s-hesap']
];

test.use({ viewport: { width: 390, height: 844 } });

// Sayfada görünen ve sağdan/soldan ekran dışına taşan öğeler (yatay kaydırılan kutuların içi hariç)
const overflowing = page => page.evaluate(() => {
  const W = document.documentElement.clientWidth, out = [];
  const scrollsX = el => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || el.closest('[hidden]') || getComputedStyle(el).visibility === 'hidden') continue;
    if ((r.right > W + 1 || r.left < -1) && !scrollsX(el)) out.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '')) + ` (${Math.round(r.left)}–${Math.round(r.right)} px)`);
  }
  return out.slice(0, 10);
});

test.describe('Dosyalar', () => {
  test("index.html'deki ve sw.js önbellek listesindeki her yerel dosya var", async ({ request }) => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const local = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]);
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const shell = JSON.parse(sw.match(/const SHELL=(\[[^\]]*\])/)[1].replace(/'/g, '"')).map(s => s.replace(/^\.\//, ''));
    // Ekrana yüklenen her yerel dosya çevrimdışı önbellekte de olmalı
    const missing = local.filter(f => !shell.includes(f));
    expect(missing, "sw.js SHELL listesine eklenmeli (ve C artırılmalı)").toEqual([]);
    for (const f of shell) {
      const r = await request.get('/' + f);
      expect(r.status(), f + ' bulunamadı').toBe(200);
    }
  });

  test('service worker kurulur ve uygulama dosyalarını önbelleğe alır', async ({ browser }) => {
    const ctx = await browser.newContext({ serviceWorkers: 'allow' });
    const page = await ctx.newPage();
    await page.route('**/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ body: '' }));
    await page.goto('/');
    const cached = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.register('sw.js');
      await new Promise((ok, no) => {
        const w = reg.installing || reg.waiting || reg.active;
        if (w.state === 'activated') return ok();
        w.addEventListener('statechange', () => w.state === 'activated' ? ok() : w.state === 'redundant' && no(new Error('service worker kurulamadı')));
      });
      const keys = await caches.keys();
      const c = await caches.open(keys[0]);
      return (await c.keys()).map(r => new URL(r.url).pathname);
    });
    expect(cached).toEqual(expect.arrayContaining(['/index.html', '/js/core.js', '/js/main.js']));
    await ctx.close();
  });
});

for (const scheme of ['light', 'dark']) {
  test.describe(`Ana ekranlar (${scheme === 'light' ? 'açık' : 'koyu'} tema)`, () => {
    test.use({ state: { user: RECEP }, colorScheme: scheme });

    test('giriş ekranı açılır', async ({ page }) => {
      await page.addInitScript(() => { window.__TEST__ = {}; });
      const bad = [];
      page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
      await page.goto('/');
      await expect(page.locator('#auth')).toBeVisible();
      await expect(page.locator('#aMail')).toBeVisible();
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, `${scheme}-0-giris.png`), fullPage: true });
      expect(await overflowing(page), 'ekrandan taşan öğe olmamalı').toEqual([]);
      expect(bad, 'eksik dosya olmamalı').toEqual([]);
      expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]);
    });

    test('giriş yapınca tüm ekranlar hatasız açılır', async ({ page }) => {
      const bad = [];
      page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
      fs.mkdirSync(SHOTS, { recursive: true });
      for (const [i, [hash, sel]] of SCREENS.entries()) {
        await page.goto('/#' + hash);
        await expect(page.locator(sel), hash + ' ekranı açılmalı').toBeVisible();
        await page.screenshot({ path: path.join(SHOTS, `${scheme}-${i + 1}-${hash}.png`), fullPage: true });
        expect(await overflowing(page), hash + ': ekrandan taşan öğe olmamalı').toEqual([]);
      }
      expect(bad, 'eksik dosya olmamalı').toEqual([]);
      expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]);
    });
  });
}

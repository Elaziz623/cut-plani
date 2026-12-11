const base = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const stub = fs.readFileSync(path.join(__dirname, 'firebase-stub.js'), 'utf8');

// Her test: Firebase istekleri sahte sürüme yönlendirilir, sayfa hataları toplanır.
exports.test = base.test.extend({
  state: [{}, { option: true }],
  page: async ({ page, state }, use) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.addInitScript(s => { window.__TEST__ = s; }, state);
    await page.route('**/firebasejs/**', r => r.fulfill({
      contentType: 'text/javascript',
      body: r.request().url().includes('app-compat') ? stub : ''
    }));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ body: '' }));
    page.errors = errors;
    await use(page);
  }
});
exports.expect = base.expect;
// Çıkış ve hesap silme sayfayı yeniler (signOutClean → location.reload). #auth yenilemeden önce de görünebildiği için
// sonraki page.evaluate yenilemenin ortasına denk gelip "Execution context was destroyed" hatası verebiliyordu.
// Tıklamadan önce yüklenmeyi beklemeye başla, tıkla, yeni sayfanın yüklenmesini bekle.
exports.clickReload = async (page, sel) => {
  const loaded = page.waitForEvent('load');
  await page.click(sel);
  await loaded;
};

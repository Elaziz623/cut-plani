// Baştan sona test turunda bulunan hataların düzeltmeleri (2026-12-09).
const { test, expect } = require('./fixtures');

const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const DOC = 'users/u-recep/apps/cutplan';
const WED = new Date('2026-12-09T10:00:00+01:00'); // Çarşamba: örnek planda Lower A

test.afterEach(async ({ page }) => { expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('Düzeltmeler', () => {
  test.use({ state: { user: RECEP } });

  test('gece yarısını geçen açık uygulamada kilo bugüne kaydedilir', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-09T23:58:00+01:00') });
    await page.goto('/#kilo');
    await expect(page.locator('#wDate')).toHaveValue('2026-12-09');
    await page.clock.runFor(3 * 60 * 1000);
    await expect(page.locator('#wDate')).toHaveValue('2026-12-10');
    await page.fill('#wIn', '80');
    await page.click('#wForm button');
    expect(await page.evaluate(() => S.w)).toEqual([{ d: '2026-12-10', kg: 80 }]);
  });

  test('elle seçilen geçmiş tarih gece yarısında değişmez', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-09T23:58:00+01:00') });
    await page.goto('/#kilo');
    await page.fill('#wDate', '2026-12-05');
    await page.clock.runFor(3 * 60 * 1000);
    await expect(page.locator('#wDate')).toHaveValue('2026-12-05');
  });

  test('kg yazıp hemen set butonuna basınca ikisi de kaydedilir', async ({ page }) => {
    await page.clock.install({ time: WED });
    await page.goto('/#bugun');
    await page.locator('[data-kg="0"]').fill('100');
    await page.locator('#exList button[data-ex="0"][data-s="0"]').click();
    await expect(page.locator('#exList button[data-ex="0"][data-s="0"]')).toHaveClass(/done/);
    expect(await page.evaluate(() => ({ kg: S.kg, sets: S.sets }))).toEqual({ kg: { Squat: 100 }, sets: { '2026-12-09': { Squat: [true] } } });
  });

  test('kg yazarken başka cihazdan veri gelince yazılan silinmez', async ({ page }) => {
    await page.clock.install({ time: WED });
    await page.goto('/#bugun');
    await page.locator('#exList button[data-ex="1"][data-s="0"]').click();
    await page.locator('[data-kg="0"]').fill('105');
    await page.evaluate(p => window.__fb.put(p, { kg: JSON.stringify({ 'Leg press': 140 }), v: 2, t: 9 }, true), DOC);
    await expect(page.locator('[data-kg="2"]')).toHaveValue('140');
    await expect(page.locator('[data-kg="0"]')).toHaveValue('105');
    await expect(page.locator('[data-kg="0"]')).toBeFocused();
  });

  test('aralık dışı ya da sayı olmayan kilo için mesaj gösterilir', async ({ page }) => {
    await page.goto('/#kilo');
    await page.fill('#wIn', '250');
    await page.click('#wForm button');
    await expect(page.locator('#wErr')).toHaveText('Kilo 40–200 kg arasında olmalı.');
    await page.fill('#wIn', 'abc');
    await page.click('#wForm button');
    await expect(page.locator('#wErr')).toHaveText('Kilonu sayı olarak yaz (örn. 78,4).');
    await page.fill('#wIn', '80,4');
    await page.click('#wForm button');
    await expect(page.locator('#wErr')).toHaveText('');
    await expect(page.locator('#stLast')).toHaveText('80,4');
  });

  test('silinen yemek ve tartı geri alınabilir', async ({ page }) => {
    await page.goto('/#menu');
    await page.click('[data-add="fav"]');
    await page.locator('#favL li', { hasText: 'Kahvaltı' }).locator('[data-fav-add]').click();
    await page.locator('#favL li', { hasText: 'Öğle' }).locator('[data-fav-add]').click();
    await page.locator('#fList li', { hasText: 'Kahvaltı' }).locator('[data-fdel]').click();
    await expect(page.locator('#fList li')).toHaveCount(1);
    await expect(page.locator('#undo')).toContainText('Kahvaltı silindi.');
    await page.click('#undoB');
    await expect(page.locator('#undo')).toBeHidden();
    await expect(page.locator('#fList li').first()).toContainText('Kahvaltı');
    await expect(page.locator('#fList li')).toHaveCount(2);

    await page.evaluate(() => { location.hash = 'kilo'; });
    await page.fill('#wIn', '80'); await page.click('#wForm button');
    await page.click('#wList [data-del]');
    await expect(page.locator('#wList li')).toHaveCount(0);
    await page.click('#undoB');
    await expect(page.locator('#wList li')).toHaveCount(1);
  });

  test('geri al çubuğu birkaç saniye sonra kaybolur', async ({ page }) => {
    await page.clock.install({ time: WED });
    await page.goto('/#kilo');
    await page.fill('#wIn', '80'); await page.click('#wForm button');
    await page.click('#wList [data-del]');
    await expect(page.locator('#undo')).toBeVisible();
    await page.clock.runFor(7000);
    await expect(page.locator('#undo')).toBeHidden();
  });

  test('tüm antrenmanlar silinince örnek antrenmanlar geri gelmez', async ({ page }) => {
    await page.goto('/#ayarlar');
    for (let i = 0; i < 4; i++) { await page.locator('.wk summary').first().click(); await page.locator('[data-wrm]').first().click(); }
    await page.click('#cfgForm button[type=submit]');
    await expect(page).toHaveURL(/#bugun$/);
    await expect(page.locator('#days small').first()).toHaveText('Dinlen');
    await page.evaluate(() => { location.hash = 'ayarlar'; });
    await expect(page.locator('#cWk .wk')).toHaveCount(0);
  });

  test('uzun, boşluksuz adlar ekranı taşırmaz', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-08T10:00:00+01:00') }); // Salı: ilk antrenman
    await page.goto('/#ayarlar');
    const w = page.locator('.wk').first();
    await w.locator('summary').click();
    await w.locator('input[data-wf="n"]').fill('Çokuzunbirantrenmanadıboşluksuz');
    await w.locator('.erow').first().locator('input[data-ef="0"]').fill('Çokuzunhareketadıboşluksuzbirşekildeyazıldı');
    await w.locator('.erow').first().locator('input[data-ef="2"]').fill('12121212121212121212');
    await page.click('#cfgForm button[type=submit]');
    await expect(page.locator('#wName')).toContainText('Çokuzunbirantrenman');
    const wide = await page.evaluate(() => {
      const W = document.documentElement.clientWidth;
      const scrolls = el => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)) return true; return false; };
      return [...document.querySelectorAll('#v-bugun *, #cut nav')].filter(e => e.getBoundingClientRect().right > W + 1 && !scrolls(e)).map(e => e.id || e.tagName + '.' + e.className);
    });
    expect(wide).toEqual([]);
  });

  test('yapay zeka fotoğrafı: kamerayla çek ya da galeriden seç', async ({ page }) => {
    await page.goto('/#menu');
    await page.click('[data-add="ai"]');
    expect(await page.getAttribute('#aiC', 'capture')).toBe('environment');
    expect(await page.getAttribute('#aiF', 'capture')).toBeNull();
    await expect(page.locator('label:has(#aiC)')).toHaveText('Fotoğraf çek');
    await expect(page.locator('label:has(#aiF)')).toHaveText('Galeriden seç');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    await page.setInputFiles('#aiC', { name: 'kamera.png', mimeType: 'image/png', buffer: png });
    await expect(page.locator('#aiFn')).toHaveText('Fotoğraf eklendi');
    await expect(page.locator('#aiImg')).toBeVisible();
  });
});

test.describe('Veri yüklenirken', () => {
  test.use({ state: { user: RECEP } });

  test('veri gelmeden dokunuş kabul edilmez, gelince açılır', async ({ page }) => {
    await page.clock.install({ time: WED });
    // Ay belgeleri dinleyicisinin ilk cevabını geciktir
    await page.addInitScript(() => {
      let fb;
      Object.defineProperty(window, 'firebase', { configurable: true, get: () => fb, set: v => {
        const fs = v.firestore(), mkCol = fs.collection;
        const wrapDoc = d => { const sub = d.collection; d.collection = x => { const r = sub.call(d, x); if (x === 'ay') { const on = r.onSnapshot; r.onSnapshot = (o, cb) => { window.__release = () => on.call(r, o, cb); return () => {}; }; } else if (x === 'apps') { const dd = r.doc; r.doc = id => wrapDoc(dd.call(r, id)); } return r; }; return d; };
        fs.collection = n => { const c = mkCol(n); const doc = c.doc; c.doc = id => wrapDoc(doc.call(c, id)); return c; };
        fb = v;
      } });
    });
    await page.goto('/#bugun');
    await expect(page.locator('body')).toHaveClass(/cpwait/);
    await expect(page.locator('#saveSt')).toHaveText('Yükleniyor…');
    await page.evaluate(() => window.__release());
    await expect(page.locator('body')).not.toHaveClass(/cpwait/);
    await page.locator('#exList button[data-ex="0"][data-s="0"]').click();
    await expect(page.locator('#exList button[data-ex="0"][data-s="0"]')).toHaveClass(/done/);
  });
});

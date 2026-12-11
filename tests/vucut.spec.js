// Su, uyku, vücut ölçüleri (Firestore ay belgesi "body") ve cihazda saklanan ilerleme fotoğrafları.
const { test, expect } = require('./fixtures');

const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const DOC = 'users/u-recep/apps/cutplan';
const CARSAMBA = new Date(2026, 11, 9, 9, 0, 0);
const mon = (page, id) => page.evaluate(p => window.__fb.docs[p], DOC + '/ay/' + id);
const body = async (page, d) => { const m = await mon(page, d.slice(0, 7)); return m && m.body && m.body[d] ? JSON.parse(m.body[d]) : null; };
// 600×800 renkli PNG: fotoğraf seçici için
const png = async page => Buffer.from(await page.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 600; c.height = 800;
  const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 600, 800); g.fillStyle = '#33c'; g.fillRect(100, 100, 200, 300);
  return c.toDataURL('image/png').split(',')[1];
}), 'base64');

test.afterEach(async ({ page }) => { expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('Su, uyku, ölçü', () => {
  test.use({ state: { user: RECEP } });

  test('su bardak bardak eklenir, gün değişince o günün suyu görünür, hedef değişir', async ({ page }) => {
    await page.clock.setFixedTime(CARSAMBA);
    await page.goto('/#menu');
    await expect(page.locator('#suN')).toHaveText('0 / 2,5 L');
    await expect(page.locator('#suMinus')).toBeDisabled();
    await page.click('#suPlus'); await page.click('#suPlus'); await page.click('#suPlus');
    await expect(page.locator('#suN')).toHaveText('0,8 / 2,5 L');
    await page.click('#suMinus');
    await expect(page.locator('#suN')).toHaveText('0,5 / 2,5 L');
    expect(await body(page, '2026-12-09')).toEqual({ su: 500 });
    await page.click('#fPrev');
    await expect(page.locator('#suN')).toHaveText('0 / 2,5 L');
    await page.click('#suPlus');
    expect(await body(page, '2026-12-08')).toEqual({ su: 250 });
    await page.click('#fNext');
    await expect(page.locator('#suN')).toHaveText('0,5 / 2,5 L');
    await page.selectOption('#suHedef', '3000');
    await expect(page.locator('#suN')).toHaveText('0,5 / 3 L');
    expect(await page.evaluate(() => S.cfg.su)).toBe(3000);
    // Hepsi çıkarılınca gün silinir
    await page.click('#suMinus'); await page.click('#suMinus');
    expect(await body(page, '2026-12-09')).toBeNull();
  });

  test('uyku saati ve kalitesi kaydedilir, 7 günlük özet çıkar', async ({ page }) => {
    await page.clock.setFixedTime(CARSAMBA);
    await page.goto('/#kilo');
    await expect(page.locator('#uyH')).toHaveText('–');
    await page.click('#uyCard [data-uy="0.5"]'); // ilk dokunuş 7 saat
    await expect(page.locator('#uyH')).toHaveText('7');
    await page.click('#uyCard [data-uy="0.5"]');
    await expect(page.locator('#uyH')).toHaveText('7,5');
    await page.click('#uyQ [data-uq="4"]');
    await expect(page.locator('#uyQ [data-uq="4"]')).toHaveClass(/on/);
    expect(await body(page, '2026-12-09')).toEqual({ uy: 7.5, uk: 4 });
    await expect(page.locator('#uySum')).toContainText('ortalama 7,5 saat, çoğunlukla iyi');
    // Dün gece için: önceki kayıttan başlar
    await page.fill('#uyDate', '2026-12-08'); await page.dispatchEvent('#uyDate', 'change');
    await expect(page.locator('#uyH')).toHaveText('–');
    await page.click('#uyCard [data-uy="-0.5"]');
    await expect(page.locator('#uyH')).toHaveText('7,5');
    await page.click('#uyCard [data-uy="-0.5"]');
    expect(await body(page, '2026-12-08')).toEqual({ uy: 7 });
    await expect(page.locator('#uySum')).toContainText('ortalama 7,3 saat');
  });

  test('ölçüler kaydedilir, değişim gösterilir, silinip geri alınır; eski veri bozulmaz', async ({ page }) => {
    await page.clock.setFixedTime(CARSAMBA);
    await page.goto('/#kilo');
    await page.click('#olForm .btn');
    await expect(page.locator('#olErr')).toHaveText('En az bir ölçü yaz.');
    await page.fill('#olDate', '2026-12-01'); await page.dispatchEvent('#olDate', 'change');
    await page.fill('#olBel', '88,5'); await page.fill('#olKol', '35');
    await page.click('#olForm .btn');
    await expect(page.locator('#olErr')).toHaveText('');
    expect(await body(page, '2026-12-01')).toEqual({ bel: 88.5, kol: 35 });
    await page.fill('#olDate', '2026-12-09'); await page.dispatchEvent('#olDate', 'change');
    await expect(page.locator('#olBel')).toHaveValue('');
    await page.fill('#olBel', '86'); await page.fill('#olGog', '300');
    await page.click('#olForm .btn');
    await expect(page.locator('#olErr')).toContainText('Göğüs 15–250');
    await page.fill('#olGog', '101');
    await page.click('#olForm .btn');
    await expect(page.locator('#olSt')).toContainText('86');
    await expect(page.locator('#olSt')).toContainText('−2,5 cm');
    await expect(page.locator('#olList li')).toHaveCount(2);
    // Aynı günün suyu korunur
    await page.goto('/#menu'); await page.click('#suPlus');
    await page.goto('/#kilo');
    expect(await body(page, '2026-12-09')).toEqual({ bel: 86, gog: 101, su: 250 });
    await page.click('#olList [data-oldel="2026-12-09"]');
    expect(await body(page, '2026-12-09')).toEqual({ su: 250 });
    await page.click('#undoB');
    expect(await body(page, '2026-12-09')).toEqual({ su: 250, bel: 86, gog: 101 });
    // Ay belgesindeki diğer alanlar (eski uygulamaların yazdığı) olduğu gibi durur
    const m = await mon(page, '2026-12');
    expect(Object.keys(m).sort()).toEqual(['body', 't']);
  });

  test('body alanı olmayan eski ay belgeleri ve bozuk değerler sorunsuz okunur', async ({ page }) => {
    await page.clock.setFixedTime(CARSAMBA);
    await page.goto('/#kilo');
    await page.evaluate(p => {
      window.__fb.put(p + '/ay/2026-12', { t: 5, log: { '2026-12-09': '[]' }, body: { '2026-12-09': '{"su":"çok","uy":null,"bel":"<b>x</b>"}', '2026-12-08': 'bozuk' } });
    }, DOC);
    await expect(page.locator('#uyH')).toHaveText('–');
    await expect(page.locator('#olList li')).toHaveCount(0);
    await page.goto('/#menu');
    await expect(page.locator('#suN')).toHaveText('0 / 2,5 L');
  });
});

test.describe('İlerleme fotoğrafı', () => {
  test.use({ state: { user: RECEP } });

  test('önden ve yandan fotoğraf cihazda saklanır, Firestore\'a gitmez, karşılaştırılır, silinir', async ({ page }) => {
    await page.clock.setFixedTime(CARSAMBA);
    await page.goto('/#kilo');
    const img = await png(page);
    // Geçen haftanın fotoğrafını doğrudan veritabanına koy (karşılaştırma için)
    await page.evaluate(async () => {
      const b = await new Promise(r => { const c = document.createElement('canvas'); c.width = 30; c.height = 40; c.toBlob(r, 'image/jpeg'); });
      await foTx('readwrite', st => st.put({ id: 'u-recep|2026-11-30|on', uid: 'u-recep', w: '2026-11-30', s: 'on', b, th: b, t: 1 }));
      await foTx('readwrite', st => st.put({ id: 'baska|2026-11-30|on', uid: 'baska', w: '2026-11-30', s: 'on', b, th: b, t: 1 }));
      await fotoOpen();
    });
    await expect(page.locator('#foBody .fow')).toHaveCount(2);
    const chooser = page.waitForEvent('filechooser');
    await page.click('[data-foadd="on"]');
    await (await chooser).setFiles({ name: 'on.png', mimeType: 'image/png', buffer: img });
    await expect(page.locator('#foBody .fow').first().locator('img')).toHaveCount(1);
    const recs = await page.evaluate(() => foAll('u-recep').then(l => l.map(p => ({ id: p.id, type: p.b.type, small: p.th.size < p.b.size }))));
    expect(recs).toEqual([{ id: 'u-recep|2026-11-30|on', type: 'image/jpeg', small: false }, { id: 'u-recep|2026-12-07|on', type: 'image/jpeg', small: true }]);
    // Firestore'a fotoğraf yazılmadı
    expect(await page.evaluate(() => JSON.stringify(window.__fb.docs).includes('image'))).toBe(false);
    await expect(page.locator('.focmp img')).toHaveCount(2);
    await page.click('.focmp [data-foside="yan"]');
    await expect(page.locator('.focmp')).toContainText('en az iki haftada yandan');
    await page.locator('#foBody .fow').first().locator('[data-fo]').click();
    await expect(page.locator('#foView')).toBeVisible();
    await expect(page.locator('#foCap')).toHaveText('7 Ara haftası · Önden');
    await expect(page.locator('#foDl')).toHaveAttribute('download', 'y-2026-12-07-on.jpg');
    await page.click('#foDel');
    await expect(page.locator('#foView')).toBeHidden();
    await expect(page.locator('[data-foadd="on"]')).toBeVisible();
    await page.click('#undoB');
    await expect(page.locator('#foBody .fow').first().locator('img')).toHaveCount(1);
    // Hesap silinince bu cihazdaki fotoğraflar da silinir, başkasınınkine dokunulmaz
    await page.evaluate(() => fotoWipe('u-recep'));
    expect(await page.evaluate(() => foAll('u-recep').then(l => l.length))).toBe(0);
    expect(await page.evaluate(() => foAll('baska').then(l => l.length))).toBe(1);
  });
});

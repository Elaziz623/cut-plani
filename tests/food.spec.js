const { test, expect } = require('./fixtures');
const fs = require('fs');
const path = require('path');

const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const DOC = 'users/u-recep/apps/cutplan';
const readCut = page => page.evaluate(p => {
  // Ana belge + ay belgeleri, uygulamanın kendi birleştirme kuralıyla okunur
  const docs = window.__fb.docs, mons = Object.keys(docs).filter(k => k.startsWith(p + '/ay/')).map(k => docs[k]);
  return docs[p] || mons.length ? cpJoin(docs[p] || null, mons) : null;
}, DOC);
const todayOf = page => page.evaluate(() => today());

test.afterEach(async ({ page }) => { expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('Beslenme günlüğü', () => {
  test.use({ state: { user: RECEP } });

  test('yağ/karbonhidrat hedefi varsa çubuklar gösterilir; yoksa hedef ekleme bağlantısı', async ({ page }) => {
    await page.goto('/#menu');
    await expect(page.locator('#fMac .bar')).toHaveCount(0);
    await expect(page.locator('#fMacGo')).toBeVisible();
    await page.evaluate(() => {
      S.cfg = Object.assign({}, S.cfg || {}, { carbLo: 200, carbHi: 250, fatLo: 60, fatHi: 80 });
      setDay(today(), [
        { id: 'a', n: 'Makarna', q: 1, kcal: 900, p: 30, c: 220, f: 20, src: 'man', t: 1 },
        { id: 'b', n: 'Fıstık ezmesi', q: 1, kcal: 600, p: 25, c: 20, f: 70, src: 'man', t: 2 },
        { id: 'c', n: 'Protein tozu', q: 1, kcal: 120, p: 24, c: null, f: null, src: 'fav', t: 3 }
      ]);
    });
    await expect(page.locator('#fMacGo')).toBeHidden();
    await expect(page.locator('[data-mac="carb"]')).toHaveText('240 / 200–250 g');
    await expect(page.locator('[data-macr="carb"]')).toHaveText('Hedef aralığındasın.');
    await expect(page.locator('[data-mac="fat"]')).toHaveText('90 / 60–80 g');
    await expect(page.locator('[data-macr="fat"]')).toHaveText('Hedefin 10 g üstündesin.');
    await expect(page.locator('#fMac .bar i.over')).toHaveCount(1);
    await expect(page.locator('#fCF')).toHaveText('1 kayıtta yağ/karbonhidrat bilgisi yok.');
  });

  test('yemeklerimden porsiyonla eklenir, kalan kalori ve protein hesaplanır', async ({ page }) => {
    await page.goto('/#menu');
    await expect(page.locator('#fDay')).toHaveText('Bugün');
    await expect(page.locator('#fNext')).toBeDisabled();
    await expect(page.locator('#fKr')).toHaveText('Kalan: 2.400 kcal (hedef 2.200–2.400)');
    await page.click('[data-add="fav"]');
    const row = page.locator('#favL li', { hasText: 'Kahvaltı' });
    await row.locator('select').selectOption('2');
    await row.locator('[data-fav-add]').click();
    await expect(page.locator('#fK')).toHaveText('920 / 2.400 kcal');
    await expect(page.locator('#fKr')).toHaveText('Kalan: 1.480 kcal (hedef 2.200–2.400)');
    await expect(page.locator('#fPr')).toHaveText('Kalan: 88 g protein (hedef 150–170)');
    await expect(page.locator('#fList li')).toHaveCount(1);
    await expect(page.locator('#fList li')).toContainText('×2');
    const d = await readCut(page);
    const log = d.log[await todayOf(page)];
    expect(log[0]).toMatchObject({ n: 'Kahvaltı', q: 2, kcal: 920, p: 62, src: 'fav' });
    expect(d.foods.length).toBe(5);
  });

  test('elle giriş: doğrulama, yemeklerime kaydetme ve silme', async ({ page }) => {
    await page.goto('/#menu');
    await page.click('[data-add="man"]');
    await page.click('#manF button[type=submit]');
    await expect(page.locator('#mErr')).toHaveText('Yemeğin adını yaz.');
    await page.fill('#mN', 'Tavuk döner');
    await page.fill('#mK', 'çok');
    await page.click('#manF button[type=submit]');
    await expect(page.locator('#mErr')).toContainText('Kaloriyi');
    await page.fill('#mK', '550,5');
    await page.fill('#mP', '38');
    await page.fill('#mC', '45');
    await page.check('#mS');
    await page.click('#manF button[type=submit]');
    await expect(page.locator('#fPanel')).toBeEmpty();
    await expect(page.locator('#fK')).toHaveText('551 / 2.400 kcal');
    await expect(page.locator('#fCF')).toContainText('Karbonhidrat 45 g');
    await page.click('[data-add="fav"]');
    await expect(page.locator('#favL')).toContainText('Tavuk döner');
    await page.locator('#fList [data-fdel]').first().click();
    await expect(page.locator('#fList')).toContainText('Henüz bir şey eklemedin');
    const fav = page.locator('#favL li', { hasText: 'Tavuk döner' });
    await fav.locator('[data-fav-del]').click();
    await expect(fav.locator('[data-fav-del]')).toHaveText('Sil?');
    await fav.locator('[data-fav-del]').click();
    await expect(page.locator('#favL')).not.toContainText('Tavuk döner');
  });

  test('yeni yemek kaydet sadece listeye ekler, günlüğe eklemez', async ({ page }) => {
    await page.goto('/#menu');
    await page.click('[data-add="fav"]');
    await page.click('#favNew');
    await page.fill('#mN', 'Protein içeceği 0,5 L');
    await page.fill('#mK', '325');
    await page.fill('#mP', '50');
    await page.click('#manF button[type=submit]');
    await expect(page.locator('#favL')).toContainText('Protein içeceği');
    await expect(page.locator('#fList')).toContainText('Henüz bir şey eklemedin');
  });

  test('önceki güne kayıt eklenir, gün değiştirilebilir', async ({ page }) => {
    await page.goto('/#menu');
    await page.click('#fPrev');
    await expect(page.locator('#fDay')).toHaveText('Dün');
    await expect(page.locator('#fNext')).toBeEnabled();
    await page.click('[data-add="fav"]');
    await page.locator('#favL li', { hasText: 'Öğle' }).locator('[data-fav-add]').click();
    await expect(page.locator('#fListH')).toHaveText('Dün yediklerin');
    await page.click('#fNext');
    await expect(page.locator('#fDay')).toHaveText('Bugün');
    await expect(page.locator('#fList')).toContainText('Henüz bir şey eklemedin');
    await expect(page.locator('#fWeek .fwc')).toHaveCount(7);
    await expect(page.locator('#fWeekT')).toContainText('1 günün ortalaması: 650 kcal');
  });

  test('ayarlarda menü düzenleme yok, kaydetmek yemek verisini bozmaz', async ({ page }) => {
    await page.goto('/#ayarlar');
    await expect(page.locator('#cMeals')).toHaveCount(0);
    await page.click('#cfgForm button[type=submit]');
    const d = await readCut(page);
    expect(d.cfg.meals.length).toBe(5);
  });
});

const TODAY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Sarajevo' }).format(new Date());
test.describe('Eski menü işaretleri', () => {
  test.use({ state: { user: RECEP, docs: { [DOC]: { data: JSON.stringify({ t: 1, w: [], sets: {}, kg: {}, meals: { [TODAY]: [true, false, true] } }), t: 1 } } } });
  test('eski işaretli öğünler günlükte görünür, yeni kayıtla günlüğe taşınır', async ({ page }) => {
    await page.goto('/#menu');
    await expect(page.locator('#fList li')).toHaveCount(2);
    await expect(page.locator('#fK')).toHaveText('710 / 2.400 kcal');
    await expect(page.locator('#fList')).toContainText('Menü');
    await page.click('[data-add="fav"]');
    await page.locator('#favL li', { hasText: 'Gece' }).locator('[data-fav-add]').click();
    await expect(page.locator('#fK')).toHaveText('960 / 2.400 kcal');
    const d = await readCut(page);
    expect(d.log[TODAY].length).toBe(3);
    expect(d.meals[TODAY]).toBeUndefined();
  });
});

test.describe('Barkod', () => {
  test.use({ state: { user: RECEP } });

  test('ürün bulunur, miktara göre hesaplanır ve eklenir', async ({ page }) => {
    await page.route('https://world.openfoodfacts.org/**', r => {
      const code = r.request().url().match(/product\/(\d+)/)[1];
      if (code === '3850108023718') return r.fulfill({ json: { status: 1, product: { product_name: 'Protein čokolada-banana', brands: 'Vindija', serving_size: '500 ml', serving_quantity: 500, nutriments: { 'energy-kcal_100g': 65, proteins_100g: 10, carbohydrates_100g: 4.9, fat_100g: 0.5 } } } });
      return r.fulfill({ status: 404, json: { status: 0 } });
    });
    await page.goto('/#menu');
    await page.click('[data-add="bar"]');
    await page.fill('#barCode', '123');
    await page.click('#barF button');
    await expect(page.locator('#barRes')).toContainText('en az 8 rakam');
    await page.fill('#barCode', '00000000');
    await page.click('#barF button');
    await expect(page.locator('#barRes')).toContainText('veritabanında yok');
    await page.fill('#barCode', '3850108023718');
    await page.click('#barF button');
    await expect(page.locator('#barRes')).toContainText('Vindija');
    await expect(page.locator('#barCalc')).toHaveText('325 kcal · 50 g protein');
    await page.fill('#barAmt', '250');
    await expect(page.locator('#barCalc')).toHaveText('163 kcal · 25 g protein');
    await page.check('#barSave');
    await page.click('#barAdd');
    await expect(page.locator('#fK')).toHaveText('163 / 2.400 kcal');
    await expect(page.locator('#fList')).toContainText('Barkod');
    await page.click('[data-add="fav"]');
    await expect(page.locator('#favL')).toContainText('(250 g)');
  });

  test('hesaplanan ürün günlüğe eklemeden Yemeklerime kaydedilir', async ({ page }) => {
    await page.route('https://world.openfoodfacts.org/**', r => r.fulfill({ json: { status: 1, product: { product_name: 'Skyr', brands: 'Meggle', nutriments: { 'energy-kcal_100g': 60, proteins_100g: 11, carbohydrates_100g: 4, fat_100g: 0.2 } } } }));
    await page.goto('/#menu');
    await page.click('[data-add="bar"]');
    await page.fill('#barCode', '4000000000001');
    await page.click('#barF button');
    await page.fill('#barAmt', '150');
    await page.click('#barFav');
    await expect(page.locator('#barErr')).toContainText('Yemeklerime kaydedildi');
    await expect(page.locator('#barAdd')).toBeVisible();
    await expect(page.locator('#fK')).toHaveText('0 / 2.400 kcal');
    await page.click('[data-add="fav"]');
    await expect(page.locator('#favL')).toContainText('Skyr · Meggle (150 g)');
    await expect(page.locator('#favL')).toContainText('90');
    /* Aynı barkod bir dahakine Yemeklerimden, internetsiz tanınır */
    await page.unroute('https://world.openfoodfacts.org/**');
    await page.route('https://world.openfoodfacts.org/**', r => r.abort());
    await page.click('[data-add="bar"]');
    await page.fill('#barCode', '4000000000001');
    await page.click('#barF button');
    await expect(page.locator('#barRes')).toContainText('Yemeklerimde kayıtlı');
    await expect(page.locator('#barFav')).toHaveCount(0);
  });

  test('veritabanına ulaşılamazsa anlaşılır mesaj', async ({ page }) => {
    await page.route('https://world.openfoodfacts.org/**', r => r.abort());
    await page.goto('/#menu');
    await page.click('[data-add="bar"]');
    await page.fill('#barCode', '3850108023718');
    await page.click('#barF button');
    await expect(page.locator('#barRes')).toContainText('ulaşılamadı');
  });
});

test.describe('Barkod bulunamazsa', () => {
  test.use({ state: { user: RECEP } });
  const stubAi = async page => {
    const dir = path.join(__dirname, 'stubs');
    for (const m of ['app', 'app-check', 'ai']) await page.route(`**/firebasejs/13.4.0/firebase-${m}.js`, r => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(dir, `firebase-${m}-mod.js`), 'utf8') }));
  };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8DwnwEJMDEgAUYGBgYAN+UD/fN1JYEAAAAASUVORK5CYII=', 'base64');

  test('etiket fotoğrafı okunur, barkodla kaydedilir ve bir dahakine internetsiz tanınır', async ({ page }) => {
    await stubAi(page);
    let offCalls = 0;
    await page.route('https://world.openfoodfacts.org/**', r => { offCalls++; return r.fulfill({ status: 404, json: { status: 0 } }); });
    await page.goto('/#menu');
    await page.click('[data-add="bar"]');
    await page.fill('#barCode', '3870000123456');
    await page.click('#barF button');
    await expect(page.locator('#barRes')).toContainText('veritabanında yok');
    expect(await page.getAttribute('#barLblC', 'capture')).toBe('environment');
    expect(await page.getAttribute('#barLblF', 'capture')).toBeNull();
    await page.setInputFiles('#barLblC', { name: 'etiket.png', mimeType: 'image/png', buffer: png });
    await expect(page.locator('#barN')).toHaveValue('Protein Shake Vanilla');
    const parts = await page.evaluate(() => window.__aiCalls[0]);
    expect(parts[0].inlineData.mimeType).toBe('image/jpeg');
    await expect(page.locator('#barAmt')).toHaveValue('500');
    await expect(page.locator('#barCalc')).toHaveText('300 kcal · 50 g protein');
    await expect(page.locator('#barSave')).toBeChecked();
    await page.fill('#b1p', '11');
    await expect(page.locator('#barCalc')).toHaveText('300 kcal · 55 g protein');
    await page.click('#barAdd');
    await expect(page.locator('#fK')).toHaveText('300 / 2.400 kcal');
    await expect(page.locator('#fList')).toContainText('Protein Shake Vanilla (500 ml)');
    const d = await readCut(page);
    expect(d.foods.find(f => f.b === '3870000123456')).toMatchObject({ n: 'Protein Shake Vanilla (500 ml)', kcal: 300, p: 55, a: 500 });
    // ikinci okutma: Yemeklerim'den, veritabanına sorulmadan
    const before = offCalls;
    await page.click('[data-add="bar"]');
    await page.fill('#barCode', '3870000123456');
    await page.click('#barF button');
    await expect(page.locator('#barRes')).toContainText('Yemeklerimde kayıtlı');
    await expect(page.locator('#barCalc')).toHaveText('300 kcal · 55 g protein');
    await page.fill('#barAmt', '250');
    await expect(page.locator('#barCalc')).toHaveText('150 kcal · 28 g protein');
    await page.click('#barAdd');
    await expect(page.locator('#fK')).toHaveText('450 / 2.400 kcal');
    await expect(page.locator('#fList')).toContainText('Protein Shake Vanilla (250 ml)');
    expect(offCalls).toBe(before);
    expect((await readCut(page)).foods.filter(f => f.b).length).toBe(1);
  });

  test('etiket okunamazsa mesaj; elle girilen barkodla kaydedilir', async ({ page }) => {
    await stubAi(page);
    await page.addInitScript(() => { window.__aiLabel = { bulundu: false, ad: '', birim: 'g', kcal: 0, p: 0, c: 0, f: 0, paket: 0, not: 'Tablo bulanık.' }; });
    await page.route('https://world.openfoodfacts.org/**', r => r.fulfill({ status: 404, json: { status: 0 } }));
    await page.goto('/#menu');
    await page.click('[data-add="bar"]');
    await page.fill('#barCode', '3870000999999');
    await page.click('#barF button');
    await page.setInputFiles('#barLblF', { name: 'etiket.png', mimeType: 'image/png', buffer: png });
    await expect(page.locator('#barMsg')).toContainText('okunamadı');
    await expect(page.locator('#barMsg')).toContainText('Tablo bulanık.');
    await page.click('#barMan');
    await expect(page.locator('#mS')).toBeChecked();
    await page.fill('#mN', 'Bar');
    await page.fill('#mK', '200');
    await page.fill('#mP', '20');
    await page.click('#manF button[type=submit]');
    await expect(page.locator('#fK')).toHaveText('200 / 2.400 kcal');
    await page.click('[data-add="bar"]');
    await page.fill('#barCode', '3870000999999');
    await page.click('#barF button');
    await expect(page.locator('#barRes')).toContainText('Yemeklerimde kayıtlı');
    await page.locator('#barQ').selectOption('2');
    await page.click('#barAddQ');
    await expect(page.locator('#fK')).toHaveText('600 / 2.400 kcal');
  });
});

test.describe('Yapay zeka', () => {
  test.use({ state: { user: RECEP } });
  const stubAi = async page => {
    const dir = path.join(__dirname, 'stubs');
    await page.route('**/firebasejs/13.4.0/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(dir, 'firebase-app-mod.js'), 'utf8') }));
    await page.route('**/firebasejs/13.4.0/firebase-app-check.js', r => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(dir, 'firebase-app-check-mod.js'), 'utf8') }));
    await page.route('**/firebasejs/13.4.0/firebase-ai.js', r => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(dir, 'firebase-ai-mod.js'), 'utf8') }));
  };

  test('yazıdan tahmin: düzenlenip hepsi eklenir', async ({ page }) => {
    await stubAi(page);
    await page.goto('/#menu');
    await page.click('[data-add="ai"]');
    await page.click('#aiGo');
    await expect(page.locator('#aiMsg')).toHaveText('Ne yediğini yaz ya da fotoğraf ekle.');
    await page.fill('#aiT', "5'li ćevapi ve yarım somun");
    await page.click('#aiGo');
    await expect(page.locator('#aiRes .airow')).toHaveCount(2);
    await expect(page.locator('#aiTot')).toHaveText('Toplam: 720 kcal · 37 g protein');
    await expect(page.locator('#aiRes')).toContainText('Somun boyutu belirsiz.');
    await page.locator('.airow').nth(1).locator('[data-k="kcal"]').fill('250');
    await expect(page.locator('#aiTot')).toHaveText('Toplam: 670 kcal · 37 g protein');
    await page.click('#aiAdd');
    await expect(page.locator('#fK')).toHaveText('670 / 2.400 kcal');
    await expect(page.locator('#fCF')).toHaveText('Karbonhidrat 64 g · Yağ 34 g');
    await expect(page.locator('#fList li')).toHaveCount(2);
    await expect(page.locator('#fList')).toContainText('Yapay zeka');
    const ac = await page.evaluate(() => window.__appCheck);
    expect(ac.app).toBe('y-ai');
    expect(ac.key).toMatch(/^6L[\w-]{30,}$/);
    expect(ac.auto).toBe(true);
    const opts = await page.evaluate(() => window.__aiOpts);
    expect(opts.model).toBeTruthy();
    expect(opts.generationConfig.responseMimeType).toBe('application/json');
  });

  test('fotoğraf küçültülüp gönderilir', async ({ page }) => {
    await stubAi(page);
    await page.goto('/#menu');
    await page.click('[data-add="ai"]');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8DwnwEJMDEgAUYGBgYAN+UD/fN1JYEAAAAASUVORK5CYII=', 'base64');
    await page.setInputFiles('#aiF', { name: 'tabak.png', mimeType: 'image/png', buffer: png });
    await expect(page.locator('#aiImg')).toBeVisible();
    await page.click('#aiGo');
    await expect(page.locator('#aiRes .airow')).toHaveCount(2);
    const parts = await page.evaluate(() => window.__aiCalls[0]);
    expect(parts[0].inlineData.mimeType).toBe('image/jpeg');
    expect(parts[0].inlineData.data.length).toBeGreaterThan(20);
  });

  test('model bulunamazsa sıradaki model denenir', async ({ page }) => {
    await stubAi(page);
    await page.addInitScript(() => { window.__aiMode = 'nomodel'; });
    await page.goto('/#menu');
    await page.click('[data-add="ai"]');
    await page.fill('#aiT', 'tost');
    await page.click('#aiGo');
    await expect(page.locator('#aiRes .airow')).toHaveCount(2);
    expect(await page.evaluate(() => window.__aiUsedModel)).toBe('gemini-3.5-flash-lite');
  });

  test('sunucu isteği reddederse ayrıntılı mesaj gösterilir', async ({ page }) => {
    await stubAi(page);
    await page.addInitScript(() => { window.__aiMode = 'bad'; });
    await page.goto('/#menu');
    await page.click('[data-add="ai"]');
    await page.fill('#aiT', 'tost');
    await page.click('#aiGo');
    await expect(page.locator('#aiMsg')).toContainText('kabul etmedi');
    await expect(page.locator('#aiMsg')).toContainText('Ayrıntı: AI/fetch-error 400');
  });

  test('yapay zeka açılmamışsa anlaşılır mesaj', async ({ page }) => {
    await stubAi(page);
    await page.addInitScript(() => { window.__aiMode = 'disabled'; });
    await page.goto('/#menu');
    await page.click('[data-add="ai"]');
    await page.fill('#aiT', 'tost');
    await page.click('#aiGo');
    await expect(page.locator('#aiMsg')).toContainText('henüz açılmamış');
    await expect(page.locator('#aiGo')).toBeEnabled();
  });
});

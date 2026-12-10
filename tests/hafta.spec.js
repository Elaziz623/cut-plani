const { test, expect } = require('./fixtures');
const fs = require('fs');
const path = require('path');

// Haftalık yemek planı ve market listesi (Beslenme › Haftalık plan), sahte Gemini ile.
const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const DOC = 'users/u-recep/apps/cutplan';
const CARSAMBA = new Date(2026, 11, 9, 9, 0, 0);

const stubAi = async page => {
  const dir = path.join(__dirname, 'stubs');
  for (const f of ['firebase-app', 'firebase-app-check', 'firebase-ai'])
    await page.route(`**/firebasejs/13.4.0/${f}.js`, r => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(dir, f + '-mod.js'), 'utf8') }));
};

test.afterEach(async ({ page }) => { expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('Haftalık plan', () => {
  test.use({ state: { user: RECEP } });

  test('plan hazırlanır, saklanır, öğün eklenir, market listesi işaretlenir', async ({ page }) => {
    await stubAi(page);
    await page.clock.setFixedTime(CARSAMBA);
    await page.goto('/#menu');
    await page.evaluate(() => { S.cfg = Object.assign({}, S.cfg || {}, { mode: 'bulk', carbLo: 250, carbHi: 300 }); save(); });
    await page.click('#fHafta');
    await expect(page.locator('#hpGoal')).toContainText('250–300 g karb.');
    await page.selectOption('#hpUl', 'BA');
    await page.selectOption('#hpOg', '5');
    await page.fill('#hpNot', 'balık sevmem');
    // Yaşam koşulları: yurtta, mutfak yok
    await page.selectOption('#hpMt', 'yok');
    await expect(page.locator('#hpSrW')).toBeHidden();
    await page.selectOption('#hpBz', 'kucuk');
    await page.check('[data-hpdis="Öğle"]');
    await page.selectOption('#hpBt', 'dusuk');
    await page.fill('#hpSev', 'mantar');
    await page.click('#hpGo');
    await expect(page.locator('#hpMeals li')).toHaveCount(4);

    // Gemini'ye giden bilgi: hedef türü, makrolar, 7 gün (bugünden başlayarak), not
    const sent = await page.evaluate(() => window.__aiCalls.at(-1)[0].text);
    expect(sent).toContain('kas kazanmak');
    expect(sent).toContain('"ulke":"Bosna-Hersek","yaygin_marketler":"Bingo, Konzum, Amko","yerel_dil":"Boşnakça"');
    expect(sent).toContain('"gunluk_karbonhidrat":"250–300 g"');
    expect(sent).toContain('"ogun_sayisi":"3 öğün + 2 ara öğün"');
    expect(sent).toContain('"not":"balık sevmem"');
    expect(sent).toContain('"mutfak":"Mutfak yok, hazır yenebilenler","buzdolabi":"Küçük ya da ortak","disarida_yenen_ogunler":["Öğle"],"butce":"Düşük","yemedikleri_ve_alerjileri":"mantar"');
    expect(sent).not.toContain('ogun_hazirlama_suresi');
    await expect(page.locator('#hpMeals li').nth(1)).toContainText('Öğle · Dışarıda');
    const days = JSON.parse(sent.replace('Kullanıcı bilgileri: ', '')).gunler;
    expect(days.map(d => d.gun)).toEqual(['Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar', 'Pazartesi', 'Salı']);

    // Gün 1 = bugün; toplamlar plandan hesaplanır
    await expect(page.locator('.pday.on')).toContainText('Bugün');
    await expect(page.locator('#hpTot')).toHaveText('Toplam: 2.200 kcal · 150 g protein · 200 g karb. · 71 g yağ');

    // Öğün bugünün günlüğüne eklenir, düğme "Eklendi" olur
    await page.locator('#hpMeals [data-hpadd]').first().click();
    await expect(page.locator('#hpMeals [data-hpadd]').first()).toHaveText('Eklendi');
    await expect(page.locator('#hpMeals [data-hpadd]').nth(1)).toHaveText('Günlüğe ekle');
    const log = await page.evaluate(() => dayLog(today()));
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ n: 'Yumurta ve peynir', kcal: 450, p: 35, src: 'plan' });

    // Başka gün
    await page.click('[data-hpd="2"]');
    await expect(page.locator('#hpMeals li').first()).toContainText('Yumurta ve peynir 3');
    // Başka günün öğünü bugüne eklenemez (karışıklık olmasın)
    await expect(page.locator('#hpMeals [data-hpadd]')).toHaveCount(0);
    await expect(page.locator('#hpAddHint')).toContainText('o gün günlüğe');

    // Market listesi: gruplu, Boşnakça adla; bilinmeyen grup "Diğer"e gider; işaret kaydedilir
    await expect(page.locator('.hpl li')).toHaveCount(4);
    await expect(page.locator('.hpl').first()).toContainText('Pileća prsa');
    await expect(page.locator('.hpg').last()).toHaveText('Diğer');
    await page.locator('[data-hpl="1"]').check();
    await expect(page.locator('#hpGot')).toHaveText('1 / 4');

    const fits = await page.evaluate(() => [...document.querySelectorAll('#v-hafta *')].every(el => el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1));
    expect(fits, 'plan ekrandan taşmamalı').toBe(true);

    // Firestore: ana belgede hplan alanı
    const hp = await page.evaluate(p => JSON.parse(window.__fb.docs[p].hplan), DOC);
    expect(hp).toMatchObject({ d: '2026-12-09', n: 1, u: 'BA', og: 5, nt: 'balık sevmem', o: { mt: 'yok', bz: 'kucuk', dis: ['Öğle'], bt: 'dusuk', sev: 'mantar' } });
    expect(hp.g[0][1].x).toBe(1);
    expect(hp.g[0][0].x).toBeUndefined();
    expect(hp.g).toHaveLength(7);
    expect(hp.l[1].a).toBe(1);

    // Tekrar açınca yapay zekâya gitmeden aynı plan gösterilir
    const calls = await page.evaluate(() => window.__aiCalls.length);
    await page.goto('/#menu');
    await page.click('#fHafta');
    await expect(page.locator('#hpMeals li')).toHaveCount(4);
    expect(await page.evaluate(() => window.__aiCalls.length)).toBe(calls);
    expect(calls).toBe(1);

    // Bir kez yeniden hazırlanabilir, sonra hak biter
    await page.click('#hpRedo');
    await expect(page.locator('#hpOg')).toHaveValue('5');
    await expect(page.locator('#hpUl')).toHaveValue('BA');
    await expect(page.locator('#hpMt')).toHaveValue('yok');
    await expect(page.locator('[data-hpdis="Öğle"]')).toBeChecked();
    await expect(page.locator('#hpSev')).toHaveValue('mantar');
    await expect(page.locator('#hpNot')).toHaveValue('balık sevmem');
    await page.click('#hpCancel');
    await page.click('#hpRedo');
    await stubAi(page);
    await page.click('#hpGo');
    await expect(page.locator('#hpMeals li')).toHaveCount(4);
    await expect(page.locator('#hpRedo')).toHaveCount(0);
    await expect(page.locator('#v-hafta')).toContainText('Yeni planı');
  });

  test('"Bugün ne yesem?" planın bugünkü öğünlerini gösterir', async ({ page }) => {
    await page.clock.setFixedTime(CARSAMBA);
    await page.goto('/#menu');
    await page.evaluate(() => {
      S.hplan = { d: today(), t: 1, n: 1, og: 3, g: [0, 1, 2, 3, 4, 5, 6].map(i => [{ o: 'Kahvaltı', n: 'Omlet ' + i, i: '', kcal: 400, p: 30, c: 5, f: 25 }, { o: 'Akşam', n: 'Ćevapi ' + i, i: '', kcal: 700, p: 45, c: 60, f: 30 }]), l: [], not: '' };
      save();
    });
    await page.click('#fOner');
    await expect(page.locator('#onerPl li')).toHaveCount(2);
    await expect(page.locator('#onerPl')).toContainText('Omlet 0');
    await page.locator('#onerPl [data-onpl-add]').first().click();
    await expect(page.locator('#onerOk')).toHaveText('Eklendi: Omlet 0');
    await expect(page.locator('#onerPl li')).toHaveCount(1);
    expect((await page.evaluate(() => dayLog(today())))[0]).toMatchObject({ n: 'Omlet 0', src: 'plan' });
    await expect(page.locator('#fList')).toContainText('Haftalık plan');

    // 7 gün geçince plan süresi dolar: öneride görünmez, yeni plan formu açılır
    await page.clock.setFixedTime(new Date(2026, 11, 16, 9, 0, 0));
    await page.click('#fOner');
    await page.click('#fOner');
    await expect(page.locator('#onerPl')).toHaveCount(0);
    await page.goto('/#hafta');
    await expect(page.locator('#hpGo')).toBeVisible();
    await expect(page.locator('#v-hafta')).toContainText('Önceki planının süresi doldu');
  });

  test('yapay zekâ hatası anlaşılır gösterilir, plan kaydedilmez', async ({ page }) => {
    await stubAi(page);
    await page.addInitScript(() => { window.__aiMode = 'quota'; });
    await page.goto('/#hafta');
    await page.click('#hpGo');
    await expect(page.locator('#hpMsg')).toContainText('ücretsiz kullanım sınırı');
    expect(await page.evaluate(() => S.hplan)).toBeUndefined();
    await expect(page.locator('#hpGo')).toBeEnabled();
  });
});

test.describe('Haftalık plan · ülke', () => {
  test.use({ state: { user: RECEP }, timezoneId: 'Europe/Istanbul' });
  test('ülke telefondan tahmin edilir, başka ülke yazılabilir', async ({ page }) => {
    await stubAi(page);
    await page.goto('/#hafta');
    await expect(page.locator('#hpUl')).toHaveValue('TR');
    await expect(page.locator('#hpUlX')).toBeHidden();
    await page.selectOption('#hpUl', 'x');
    await expect(page.locator('#hpUlT')).toBeFocused();
    await page.click('#hpGo');
    await expect(page.locator('#hpMsg')).toHaveText('Ülke adını yaz.');
    await page.fill('#hpUlT', 'İsviçre');
    await page.click('#hpGo');
    await expect(page.locator('#hpMeals li')).toHaveCount(4);
    const sent = await page.evaluate(() => window.__aiCalls.at(-1)[0].text);
    expect(sent).toContain('"ulke":"İsviçre"');
    expect(sent).not.toContain('yaygin_marketler');
    await expect(page.locator('#v-hafta')).toContainText('İsviçre');
  });
});

test.describe('Haftalık plan · misafir', () => {
  test.use({ state: { user: { uid: 'g-1', isAnonymous: true } } });
  test('misafire hesap gerektiği söylenir', async ({ page }) => {
    await page.goto('/#hafta');
    await expect(page.locator('#hpGuest')).toContainText('hesap gerekiyor');
    await expect(page.locator('#hpGo')).toHaveCount(0);
  });
});

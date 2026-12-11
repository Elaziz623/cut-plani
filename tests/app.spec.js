const { test, expect, clickReload } = require('./fixtures');

const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const CUT_DOC = 'users/u-recep/apps/cutplan';
const readCut = page => page.evaluate(p => {
  // Ana belge + ay belgeleri, uygulamanın kendi birleştirme kuralıyla okunur
  const docs = window.__fb.docs, mons = Object.keys(docs).filter(k => k.startsWith(p + '/ay/')).map(k => docs[k]);
  return docs[p] || mons.length ? cpJoin(docs[p] || null, mons) : null;
}, CUT_DOC);

test.afterEach(async ({ page }) => {
  expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]);
});

test.describe('Giriş yapılmamışken', () => {
  test('giriş ekranı açılır, yanlış şifrede Türkçe hata gösterilir', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#auth')).toBeVisible();
    await expect(page.locator('#aPass2W')).toBeHidden();
    await page.fill('#aMail', 'recep@test.com');
    await page.fill('#aPass', 'yanlis1');
    await page.click('#aBtn');
    await expect(page.locator('#aErr')).toHaveText('E-posta ya da şifre hatalı.');
  });

  test('doğru şifreyle girilince ana menü açılır', async ({ page }) => {
    await page.goto('/');
    await page.fill('#aMail', 'recep@test.com');
    await page.fill('#aPass', 'dogru123');
    await page.click('#aBtn');
    await expect(page.locator('#home')).toBeVisible();
    await expect(page.locator('#hMail')).toHaveText('recep@test.com');
  });

  test('kayıt olunca doğrulama ekranı gelir, doğrulayınca ana menüye geçer', async ({ page }) => {
    await page.goto('/');
    await page.click('#tUp');
    await expect(page.locator('#aPass2W')).toBeVisible();
    await page.fill('#aMail', 'yeni@test.com');
    await page.fill('#aPass', 'sifre123');
    await page.fill('#aPass2', 'baska123');
    await page.click('#aBtn');
    await expect(page.locator('#aErr')).toHaveText('Şifreler aynı değil.');
    await page.fill('#aPass2', 'sifre123');
    await page.click('#aBtn');
    await expect(page.locator('#verify')).toBeVisible();
    await expect(page.locator('#vMail')).toHaveText('yeni@test.com');
    expect(await page.evaluate(() => window.__fb.calls.verifyMails)).toBe(1);
    await page.click('#vDone');
    await expect(page.locator('#vMsg')).toContainText('Henüz doğrulanmamış');
    await page.evaluate(() => window.__verifyEmail('yeni@test.com'));
    await page.click('#vDone');
    await expect(page.locator('#home')).toBeVisible();
  });

  test('şifremi unuttum e-posta gönderir', async ({ page }) => {
    await page.goto('/');
    await page.click('#aForgot');
    await expect(page.locator('#aErr')).toHaveText('Önce e-posta adresini yaz.');
    await page.fill('#aMail', 'recep@test.com');
    await page.click('#aForgot');
    await expect(page.locator('#aMsg')).toContainText('recep@test.com');
  });
});

test.describe('Giriş yapılmışken', () => {
  test.use({ state: { user: RECEP } });

  test('ana menüde Y Fit kartı var ve açılıyor', async ({ page }) => {
    await page.goto('/#ana');
    await expect(page.locator('#home')).toBeVisible();
    await page.click('.tile >> text=Y Fit');
    await expect(page.locator('#cut')).toBeVisible();
    await expect(page.locator('#v-bugun')).toBeVisible();
    await expect(page.locator('#days button')).toHaveCount(7);
  });

  test('Y Fit sekmeleri açılıyor', async ({ page }) => {
    for (const v of ['bugun', 'kilo', 'menu', 'plan', 'ayarlar']) {
      await page.goto('/#' + v);
      await expect(page.locator('#v-' + v)).toBeVisible();
      await expect(page.locator('#cut header h1')).toBeInViewport();
    }
  });

  test('antrenman günü seçilince hareketler görünür ve set işaretlenir', async ({ page }) => {
    await page.goto('/#bugun');
    await page.click('#days button[data-d="2"]');
    await expect(page.locator('#wName')).toHaveText('Upper A');
    const first = page.locator('#exList .sets button').first();
    await first.click();
    await expect(page.locator('#exList .sets button').first()).toHaveClass(/done/);
    await expect(page.locator('#prog')).toContainText('1 /');
    const d = await readCut(page);
    expect(Object.values(d.sets)[0]['Bench press'][0]).toBe(true);
  });

  test('kilo kaydedilir ve hedef hesabı gösterilir', async ({ page }) => {
    await page.goto('/#kilo');
    await page.fill('#wIn', '79,4');
    await page.click('#wForm button');
    await expect(page.locator('#stLast')).toHaveText('79,4');
    await expect(page.locator('#stLeft')).toContainText('kg');
    const d = await readCut(page);
    expect(d.w.length).toBe(1);
    expect(d.w[0].kg).toBe(79.4);
  });

  test('geçmiş bir güne kilo girilir, ileri tarih seçilemez', async ({ page }) => {
    await page.goto('/#kilo');
    const t = await page.inputValue('#wDate');
    expect(await page.getAttribute('#wDate', 'max')).toBe(t);
    const [y, m, dd] = t.split('-').map(Number);
    const p = new Date(y, m - 1, dd - 3);
    const past = `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, '0')}-${String(p.getDate()).padStart(2, '0')}`;
    await page.fill('#wDate', past);
    await page.fill('#wIn', '81');
    await page.click('#wForm button');
    await page.fill('#wIn', '80,5');
    await page.click('#wForm button');
    await expect(page.locator('#wList li')).toHaveCount(2);
    await expect(page.locator('#stLast')).toHaveText('80,5');
    expect(await page.inputValue('#wDate')).toBe(t);
    const d = await readCut(page);
    expect(d.w.find(x => x.d === past).kg).toBe(81);
    expect(d.w.find(x => x.d === t).kg).toBe(80.5);
  });

  test('plan ayarları: yeni antrenman eklenip güne atanır ve kaydedilir', async ({ page }) => {
    await page.goto('/#ayarlar');
    await page.fill('#cGLo', '65');
    await page.fill('#cGHi', '68');
    await page.click('#cAddWk');
    const wk = page.locator('.wk').last();
    await wk.locator('input[data-wf="n"]').fill('Full Body');
    await wk.locator('input[data-wf="n"]').dispatchEvent('change');
    await wk.locator('.erow input[data-ef="0"]').first().fill('Goblet squat');
    await page.selectOption('select[data-day="1"]', { label: 'Full Body' });
    await page.click('#cfgForm button[type=submit]');
    await expect(page.locator('#v-bugun')).toBeVisible();
    await page.click('#days button[data-d="1"]');
    await expect(page.locator('#wName')).toHaveText('Full Body');
    await expect(page.locator('#sample')).toBeHidden();
    const d = await readCut(page);
    expect(d.cfg.goalHi).toBe(68);
    expect(d.cfg.days['1']).toBe(Object.keys(d.cfg.workouts).find(k => d.cfg.workouts[k].n === 'Full Body'));
  });

  test('plan ayarları hatalı değeri kabul etmez', async ({ page }) => {
    await page.goto('/#ayarlar');
    await page.fill('#cGLo', '80');
    await page.fill('#cGHi', '70');
    await page.click('#cfgForm button[type=submit]');
    await expect(page.locator('#cErr')).toContainText('Hedef kilo');
    await expect(page.locator('#v-ayarlar')).toBeVisible();
  });

  test('hesap sayfasında sürüm numarası görünür', async ({ page }) => {
    await page.goto('/#hesap');
    await expect(page.locator('#appVer')).toHaveText(/^Sürüm \d+\.\d+\.\d+$/);
  });

  test('hesap silme: SİL yazmadan silinmez, doğru şifreyle hesap ve veriler silinir', async ({ page }) => {
    await page.goto('/#kilo');
    await page.fill('#wIn', '80');
    await page.click('#wForm button');
    await expect.poll(() => readCut(page)).not.toBeNull();
    await page.goto('/#hesap');
    await page.click('#delOpen');
    await page.fill('#delPass', 'dogru123');
    await page.fill('#delWord', 'evet');
    await page.click('#delGo');
    await expect(page.locator('#delMsg')).toContainText('SİL');
    await page.fill('#delWord', 'sil');
    await page.fill('#delPass', 'yanlis1');
    await page.click('#delGo');
    await expect(page.locator('#delMsg')).toContainText('hatalı');
    await page.fill('#delPass', 'dogru123');
    await clickReload(page, '#delGo');
    await expect(page.locator('#auth')).toBeVisible();
    expect(await readCut(page)).toBeNull();
    expect(await page.evaluate(() => window.__fb.calls.deleted)).toContain('u-recep');
  });
});

test.describe('Doğrulanmamış hesap', () => {
  test.use({ state: { user: { uid: 'u-x', email: 'x@test.com', emailVerified: false } } });
  test('uygulamaya giremez, doğrulama ekranında kalır', async ({ page }) => {
    await page.goto('/#bugun');
    await expect(page.locator('#verify')).toBeVisible();
    await expect(page.locator('#cut')).toBeHidden();
  });
});

test.describe('Verilerim ve sorun bildirme', () => {
  test.use({ state: { user: RECEP } });

  test('verilerimi indir: kayıtlar JSON dosyası olarak iner', async ({ page }) => {
    await page.goto('/#kilo');
    await page.fill('#wIn', '80,2');
    await page.click('#wForm button');
    await expect(page.locator('#stLast')).toHaveText('80,2');
    await page.goto('/#hesap');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#expBtn')]);
    expect(dl.suggestedFilename()).toMatch(/^y-verilerim-\d{4}-\d{2}-\d{2}\.json$/);
    const json = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
    expect(json.eposta).toBe('recep@test.com');
    expect(json.surum).toMatch(/^\d+\.\d+\.\d+$/);
    expect(json.veriler.cutplan.w[0].kg).toBe(80.2);
    await expect(page.locator('#expMsg')).toContainText('indirildi');
  });

  test('sorun bildir: boş gönderilmez, gönderilince otomatik bilgilerle kaydedilir, art arda gönderim engellenir', async ({ page }) => {
    await page.goto('/#kilo');
    await page.goto('/#hesap');
    await page.click('#repGo');
    await expect(page.locator('#repMsg')).toContainText('birkaç kelime');
    await page.fill('#repText', 'Kaydet butonu çalışmadı');
    await page.click('#repGo');
    await expect(page.locator('#repMsg')).toHaveText('Teşekkürler, bildirimin gönderildi.');
    await expect(page.locator('#repText')).toHaveValue('');
    const ents = await page.evaluate(() => Object.entries(window.__fb.docs).filter(([k]) => k.startsWith('reports/')));
    expect(ents).toHaveLength(1);
    const reps = ents.map(([, v]) => v);
    expect(ents[0][0]).toBe('reports/u-recep_' + Math.floor(reps[0].created / 600000));
    expect(reps[0]).toMatchObject({ uid: 'u-recep', email: 'recep@test.com', text: 'Kaydet butonu çalışmadı', view: 'kilo' });
    expect(reps[0].version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(Object.keys(reps[0]).sort()).toEqual(['created', 'email', 'screen', 'text', 'ua', 'uid', 'version', 'view']);
    await page.fill('#repText', 'İkinci bildirim');
    await page.click('#repGo');
    await expect(page.locator('#repMsg')).toContainText('10 dakika sonra');
  });
});

test.describe('Sorun bildirme başarısız olursa', () => {
  test.use({ state: { user: RECEP, failWrites: true } });
  test('hata mesajı gösterilir, yazı silinmez', async ({ page }) => {
    await page.goto('/#hesap');
    await page.fill('#repText', 'Bir sorun var');
    await page.click('#repGo');
    await expect(page.locator('#repMsg')).toHaveText('Gönderilemedi. Birkaç dakika sonra tekrar dene.');
    await expect(page.locator('#repText')).toHaveValue('Bir sorun var');
  });
});

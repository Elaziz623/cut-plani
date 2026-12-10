const { test, expect } = require('./fixtures');

// Güvenlik ve hata denetimi (2026-12): HTML enjeksiyonu, .ics içe aktarma, takvim boyut sınırı,
// kayıttan sonra geri tuşu, reddedilen kayıt uyarısı, başka sitenin içinde açılma.
const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const TDOC = 'users/u-recep/apps/takvim';
const CARSAMBA = new Date(2026, 11, 9, 9, 0, 0);
const events = page => page.evaluate(d => Object.fromEntries(Object.entries((window.__fb.docs[d] || {}).e || {}).map(([k, v]) => [k, JSON.parse(v)])), TDOC);
const P = `<img data-pwn src="x.png">"'&`;

test.afterEach(async ({ page }) => { expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('Denetim', () => {
  test.use({ state: { user: RECEP } });

  test('veritabanındaki metinler hiçbir ekranda HTML olarak çalışmaz', async ({ page }) => {
    await page.clock.setFixedTime(CARSAMBA);
    await page.goto('/#bugun');
    await expect(page.locator('#saveSt')).toHaveText('Kaydedildi');
    await page.evaluate(P => {
      const d = today(), wd = new Date().getDay(), all = {};
      for (let i = 0; i < 7; i++) all[i] = 'A';
      S.cfg = Object.assign({}, DEF, { saved: true, times: { [wd]: P }, days: all,
        workouts: { A: { n: P, s: P, x: [[P, 3, P], ['Squat', 3, '8']] } }, meals: [[P, P, 500, 30]] });
      S.foods = [{ id: 'f1', n: P, d: P, kcal: 300, p: 20, c: 10, f: 5 }];
      S.log = { [d]: [{ id: P, n: P, q: 1, kcal: 300, p: 20, c: 10, f: 5, src: P, t: 1 }] };
      S.kg = { [P]: 50 };
      S.sets = { [d]: { [P]: [true, false, false] } };
      S.w = [{ d, kg: 80 }];
      const m = { o: P, n: P, i: P, kcal: 500, p: 30, c: 50, f: 10 };
      S.hplan = { d, t: 1, n: 1, u: P, og: 3, fav: false, nt: P, o: { mt: P, bz: P, dis: [P], bt: P, sr: 20, sev: P },
        g: Array.from({ length: 7 }, () => [m]), l: [{ n: P, bs: P, m: P, g: P }], not: P };
      save();
      tkPut('ev1', { n: P, d, s: '10:00', yer: P, not: P, r: 'h' });
    }, P);
    for (const v of ['bugun', 'kilo', 'menu', 'plan', 'ayarlar', 'hafta', 'program', 'hedef', 'takvim', 'tkliste', 'tkayar', 'ana', 'hesap']) {
      await page.evaluate(v => { location.hash = v; }, v);
      await expect(page.locator('#v-' + v + ', #home.on, #s-hesap.on').first()).toBeVisible();
      expect(await page.locator('[data-pwn]').count(), v).toBe(0);
    }
    await page.evaluate(() => { location.hash = 'menu'; });
    for (const k of ['fav', 'oner', 'man']) {
      await page.evaluate(k => openPanel(k), k);
      expect(await page.locator('[data-pwn]').count(), k).toBe(0);
    }
    await page.evaluate(() => { location.hash = 'takvim'; });
    await expect(page.locator('#tkList .tkev b')).toHaveText(P);
    await page.click('[data-tke="ev1"]');
    await expect(page.locator('#tkN')).toHaveValue(P);
    expect(await page.locator('[data-pwn]').count()).toBe(0);
  });

  test('.ics: tek günü değiştirilmiş tekrar seriyi silmez; geçersiz tarih alınmaz', async ({ page }) => {
    await page.clock.setFixedTime(CARSAMBA);
    await page.goto('/#tkayar');
    await expect(page.locator('#tkImp')).toBeEnabled();
    const ics = ['BEGIN:VCALENDAR',
      'BEGIN:VEVENT', 'UID:abc@google.com', 'DTSTART:20261201T100000', 'DTEND:20261201T110000', 'RRULE:FREQ=WEEKLY', 'SUMMARY:Ders', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:abc@google.com', 'RECURRENCE-ID:20261208T100000', 'DTSTART:20261208T120000', 'DTEND:20261208T130000', 'SUMMARY:Ders (ertelendi)', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:abc@google.com', 'RECURRENCE-ID:20261215T100000', 'STATUS:CANCELLED', 'DTSTART:20261215T100000', 'SUMMARY:Ders', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:bad', 'DTSTART:20260231', 'SUMMARY:Bozuk', 'END:VEVENT',
      'END:VCALENDAR'].join('\r\n');
    await page.setInputFiles('#tkImp', { name: 'a.ics', mimeType: 'text/calendar', buffer: Buffer.from(ics) });
    await expect(page.locator('#tkIoMsg')).toHaveText('2 etkinlik aktarıldı.');
    const ev = Object.values(await events(page));
    const seri = ev.find(e => e.n === 'Ders'), tek = ev.find(e => e.n === 'Ders (ertelendi)');
    expect(seri).toMatchObject({ d: '2026-12-01', s: '10:00', r: 'h', x: ['2026-12-08', '2026-12-15'] });
    expect(tek).toMatchObject({ d: '2026-12-08', s: '12:00', b: '13:00' });
    expect(tek.r).toBeUndefined();
    expect(ev.some(e => e.n === 'Bozuk')).toBe(false);
    // Aynı dosya tekrar aktarılınca çoğalmaz
    await page.setInputFiles('#tkImp', { name: 'a.ics', mimeType: 'text/calendar', buffer: Buffer.from(ics) });
    await expect(page.locator('#tkIoMsg')).toHaveText('2 etkinlik aktarıldı.');
    expect(Object.keys(await events(page))).toHaveLength(2);
  });

  test('takvim 1 MB belge sınırını aşacak kadar dolunca içe aktarma durur ve söyler', async ({ page }) => {
    await page.clock.setFixedTime(CARSAMBA);
    await page.goto('/#tkayar');
    await expect(page.locator('#tkImp')).toBeEnabled();
    const not = 'ş'.repeat(500), L = ['BEGIN:VCALENDAR'];
    for (let i = 0; i < 1500; i++) L.push('BEGIN:VEVENT', 'UID:u' + i, 'DTSTART:20270101', 'SUMMARY:Etkinlik ' + i, 'DESCRIPTION:' + not, 'END:VEVENT');
    L.push('END:VCALENDAR');
    await page.setInputFiles('#tkImp', { name: 'b.ics', mimeType: 'text/calendar', buffer: Buffer.from(L.join('\r\n')) });
    await expect(page.locator('#tkIoMsg')).toContainText('takvim dolduğu için alınmadı');
    const size = await page.evaluate(d => new TextEncoder().encode(JSON.stringify(window.__fb.docs[d].e)).length, TDOC);
    expect(size).toBeLessThan(1000000);
    // Yeni etkinlik de eklenmez, nedeni yazılır
    await page.evaluate(() => { location.hash = 'etkinlik'; });
    await page.fill('#tkN', 'Bir tane daha');
    await page.fill('#tkNot', 'ş'.repeat(500));
    await page.click('#tkForm button[type=submit]');
    await expect(page.locator('#tkErr')).toContainText('Takvim dolu');
  });

  test('kaydettikten sonra telefonun geri tuşu formu yeniden açmaz', async ({ page }) => {
    await page.clock.setFixedTime(CARSAMBA);
    await page.goto('/#ana');
    await page.click('.tile >> text=Y Takvim');
    await page.click('#tkAdd');
    await page.fill('#tkN', 'Toplantı');
    await page.click('#tkForm button[type=submit]');
    await expect(page).toHaveURL(/#takvim$/);
    await expect(page.locator('#tkList .tkev')).toHaveCount(1);
    await page.goBack();
    await expect(page).toHaveURL(/#ana$/);
    // Listeden açılan etkinlik kaydedilince listeye dönülür
    await page.goForward();
    await page.click('#tkTabs a[data-v="tkliste"]');
    await page.click('#tkLst [data-tke]');
    await page.fill('#tkN', 'Toplantı 2');
    await page.click('#tkForm button[type=submit]');
    await expect(page).toHaveURL(/#tkliste$/);
    await expect(page.locator('#tkLst .tkev b')).toHaveText('Toplantı 2');
    // Y Fit: plan ayarları kaydedilince geri tuşu ayarları değil, öncesini açar
    await page.evaluate(() => { location.hash = 'bugun'; });
    await page.evaluate(() => { location.hash = 'ayarlar'; });
    await page.click('#cfgForm button[type=submit]');
    await expect(page).toHaveURL(/#bugun$/);
    await page.goBack();
    await expect(page).not.toHaveURL(/#ayarlar$/);
  });

  test('sunucu kaydı reddederse "Kaydedilemedi" kalır, sonraki başarılı kayıtta düzelir', async ({ page }) => {
    await page.clock.setFixedTime(CARSAMBA);
    await page.goto('/#takvim');
    await expect(page.locator('#tkSt')).toHaveText('Kaydedildi');
    await page.evaluate(() => { window.__TEST__.failWrites = true; tkPut('a', { n: 'A', d: today() }); });
    await expect(page.locator('#tkSt')).toHaveText('Kaydedilemedi');
    await page.evaluate(() => { tkRender(); tkSt(); });
    await expect(page.locator('#tkSt')).toHaveText('Kaydedilemedi');
    await page.evaluate(() => { window.__TEST__.failWrites = false; tkPut('b', { n: 'B', d: today() }); });
    await expect(page.locator('#tkSt')).toHaveText('Kaydedildi');
    // Y Fit
    await page.evaluate(() => { location.hash = 'kilo'; });
    await expect(page.locator('#saveSt')).toHaveText('Kaydedildi');
    await page.evaluate(() => { window.__TEST__.failWrites = true; S.w = [{ d: today(), kg: 80 }]; save(); });
    await expect(page.locator('#saveSt')).toHaveText('Kaydedilemedi');
    await page.evaluate(() => stNow());
    await expect(page.locator('#saveSt')).toHaveText('Kaydedilemedi');
    await page.evaluate(() => { window.__TEST__.failWrites = false; S.w = [{ d: today(), kg: 81 }]; save(); });
    await expect(page.locator('#saveSt')).toHaveText('Kaydedildi');
  });
});

test('başka bir sitenin içinde (iframe) açılırsa uygulama görünmez ve kendi penceresine geçer', async ({ page }) => {
  await page.route('**/cerceve.html', r => r.fulfill({ contentType: 'text/html', body: '<iframe src="/index.html#ana"></iframe>' }));
  await page.goto('/cerceve.html');
  await expect(page).toHaveURL(/\/index\.html#ana$/);
});

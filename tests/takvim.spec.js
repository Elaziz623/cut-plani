const { test, expect } = require('./fixtures');

// Y Takvim: ay görünümü, liste/arama, etkinlik ekleme/düzenleme/silme, tekrar kuralları ve kapsamlar,
// çok günlü etkinlik, hatırlatma, resmi tatiller, .ics dışa/içe aktarma, Y Fit özeti.
const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const DOC = 'users/u-recep/apps/takvim';
const PERSEMBE = new Date('2026-12-10T09:00:00+01:00'); // 10 Aralık 2026 Perşembe, Saraybosna saati
const events = page => page.evaluate(d => Object.fromEntries(Object.entries((window.__fb.docs[d] || {}).e || {}).map(([k, v]) => [k, JSON.parse(v)])), DOC);
const seed = (page, e, cfg) => page.evaluate(([d, e, cfg]) => window.__fb.put(d, Object.assign({ v: 1, t: 1, e: Object.fromEntries(Object.entries(e).map(([k, v]) => [k, JSON.stringify(v)])) }, cfg ? { cfg: JSON.stringify(cfg) } : {})), [DOC, e, cfg]);
const save = page => page.click('#tkForm button[type=submit]');
// Takvim verisi yüklendi mi (ayarlar ancak o zaman açılır)
const loaded = page => expect(page.locator('#tkSt')).toHaveText('Kaydedildi');
const cell = (page, d) => page.locator(`[data-tkd="${d}"] .ch:not(.hol)`);

test.afterEach(async ({ page }) => { expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('Y Takvim', () => {
  test.use({ state: { user: RECEP } });

  test('ana menüden açılır; ay değişir; ilk gün ayarı', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#ana');
    await page.click('.tile >> text=Y Takvim');
    await expect(page).toHaveURL(/#takvim$/);
    await expect(page.locator('#tkMonth')).toHaveText('Aralık 2026');
    await expect(page.locator('#tkGrid button.now')).toHaveAttribute('data-tkd', '2026-12-10');
    await expect(page.locator('#tkDayH')).toContainText('10 Aralık Perşembe · bugün');
    await expect(page.locator('#tkWd span').first()).toHaveText('Pzt');
    await expect(page.locator('#tkGrid button').first()).toHaveAttribute('data-tkd', '2026-11-30');
    await page.click('#tkNext');
    await expect(page.locator('#tkMonth')).toHaveText('Ocak 2027');
    await expect(page.locator('#tkGrid button.sel')).toHaveAttribute('data-tkd', '2027-01-01');
    await page.click('#tkToday');
    await expect(page.locator('#tkMonth')).toHaveText('Aralık 2026');
    // Ayarlar: hafta Pazar başlar, kaydedilir
    await page.click('#tkSet'); await expect(page.locator('#v-tkayar')).toBeVisible();
    await page.selectOption('#tkIlk', '0');
    await page.click('#tkBack');
    await expect(page.locator('#tkWd span').first()).toHaveText('Paz');
    await expect(page.locator('#tkGrid button').first()).toHaveAttribute('data-tkd', '2026-11-29');
    expect(await page.evaluate(d => JSON.parse(window.__fb.docs[d].cfg).ilk, DOC)).toBe(0);
  });

  test('etkinlik eklenir, doğrulanır, düzenlenir, kopyalanır ve silinir (geri alınabilir)', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await page.click('[data-tkd="2026-12-15"]');
    // Seçili güne tekrar dokununca yeni etkinlik o güne açılır; varsayılan saat bir sonraki tam saat
    await page.click('[data-tkd="2026-12-15"]');
    await expect(page.locator('#tkFormH')).toHaveText('Yeni etkinlik');
    await expect(page.locator('#tkD')).toHaveValue('2026-12-15');
    await expect(page.locator('#tkS')).toHaveValue('10:00');
    await expect(page.locator('#tkB')).toHaveValue('11:00');
    await save(page);
    await expect(page.locator('#tkErr')).toHaveText('Bir başlık yaz.');
    await page.fill('#tkN', 'Diş hekimi');
    await page.fill('#tkS', '14:30');
    await page.fill('#tkB', '14:00');
    await save(page);
    await expect(page.locator('#tkErr')).toHaveText('Bitiş saati başlangıçtan sonra olmalı.');
    await page.fill('#tkB', '15:15');
    await page.fill('#tkYer', 'Ferhadija 12');
    await page.fill('#tkNot', '<b>kart</b> getir');
    await page.click('[data-tkc="3"]');
    await save(page);

    await expect(page).toHaveURL(/#takvim$/);
    await expect(page.locator('#tkList .tkev')).toHaveCount(1);
    await expect(page.locator('#tkList .tkev')).toContainText('Diş hekimi');
    await expect(page.locator('#tkList .tkev')).toContainText('Konum: Ferhadija 12');
    await expect(page.locator('#tkList .tkev')).toContainText('<b>kart</b> getir'); // HTML değil, metin
    await expect(cell(page, '2026-12-15')).toHaveText(['Diş hekimi']);
    expect(Object.values(await events(page))).toEqual([{ n: 'Diş hekimi', d: '2026-12-15', s: '14:30', b: '15:15', c: 3, yer: 'Ferhadija 12', not: '<b>kart</b> getir' }]);

    // Düzenle (geri alınabilir)
    await page.click('#tkList .tkev');
    await expect(page.locator('#tkFormH')).toHaveText('Etkinliği düzenle');
    await page.fill('#tkN', 'Diş kontrolü');
    await save(page);
    await expect(page.locator('#tkList .tkev')).toContainText('Diş kontrolü');
    await page.click('#undoB');
    await expect(page.locator('#tkList .tkev')).toContainText('Diş hekimi');
    expect(Object.keys(await events(page))).toHaveLength(1);

    // Kopyala → yeni etkinlik olarak kaydedilir
    await page.click('#tkList .tkev');
    await page.click('#tkCopy');
    await expect(page.locator('#tkFormH')).toHaveText('Kopya etkinlik');
    await page.fill('#tkD', '2026-12-16');
    await page.dispatchEvent('#tkD', 'change');
    await save(page);
    await expect(cell(page, '2026-12-16')).toHaveText(['Diş hekimi']);
    expect(Object.keys(await events(page))).toHaveLength(2);

    // Sil + geri al
    await page.click('#tkList .tkev');
    await page.click('#tkDel');
    await expect(page.locator('#tkList .tkev')).toHaveCount(0);
    expect(Object.keys(await events(page))).toHaveLength(1);
    await page.click('#undoB');
    await expect(page.locator('#tkList .tkev')).toHaveCount(1);
    expect(Object.keys(await events(page))).toHaveLength(2);
  });

  test('tüm gün ve çok günlü etkinlik her güne yayılır; başlangıç kayınca bitiş de kayar', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await page.click('#tkAdd');
    await page.fill('#tkN', 'Mostar gezisi');
    await page.check('#tkAll');
    await expect(page.locator('#tkS')).toBeHidden();
    await page.fill('#tkDE', '2026-12-13');
    await page.focus('#tkD');
    await page.fill('#tkD', '2026-12-11');
    await page.dispatchEvent('#tkD', 'change');
    await expect(page.locator('#tkDE')).toHaveValue('2026-12-14'); // 3 gün süre korunur
    await save(page);
    for (const d of ['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14']) await expect(cell(page, d), d).toHaveText(['Mostar gezisi']);
    await expect(cell(page, '2026-12-15')).toHaveCount(0);
    await page.click('[data-tkd="2026-12-12"]');
    await expect(page.locator('#tkList .tkev')).toContainText('Tüm gün');
    await expect(page.locator('#tkList .tkev')).toContainText('11 Ara – 14 Ara');
    expect(Object.values(await events(page))).toEqual([{ n: 'Mostar gezisi', d: '2026-12-11', de: '2026-12-14' }]);
  });

  test('tekrar kuralları: her 2 haftada seçili günler, ayın son cuması, 3 kez', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    // Her 2 haftada Pzt + Çar, 1 Aralık Salı'dan başlar (başlangıç günü de dahil edilir)
    await page.click('#tkAdd');
    await page.fill('#tkN', 'Kurs');
    await page.fill('#tkD', '2026-12-01'); await page.dispatchEvent('#tkD', 'change');
    await page.selectOption('#tkR', 'h');
    await page.fill('#tkI', '2');
    await expect(page.locator('#tkIL')).toHaveText('haftada bir');
    await page.click('[data-tkw="1"]'); await page.click('[data-tkw="3"]');
    await save(page);
    for (const d of ['2026-12-01', '2026-12-02', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-28'])
      await expect(cell(page, d), d).toHaveText(['Kurs']);
    for (const d of ['2026-11-30', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-21'])
      await expect(cell(page, d), d).toHaveCount(0);
    await page.click('[data-tkd="2026-12-14"]');
    await expect(page.locator('#tkList .tkev')).toContainText('Her 2 haftada · Pzt, Sal, Çar');

    // Ayın son cuması, 3 kez: 25 Ara, 29 Oca, 26 Şub
    await page.click('#tkAdd');
    await page.fill('#tkN', 'Ay sonu toplantısı');
    await page.fill('#tkD', '2026-12-25'); await page.dispatchEvent('#tkD', 'change');
    await page.selectOption('#tkR', 'a');
    await page.selectOption('#tkM', 's');
    await page.selectOption('#tkUE', 'k');
    await page.fill('#tkK', '3');
    await save(page);
    const all = Object.values(await events(page));
    const ay = all.find(e => e.n === 'Ay sonu toplantısı');
    expect(ay).toMatchObject({ r: 'a', m: 's', k: 3, u: '2027-02-26' });
    await expect(cell(page, '2026-12-25')).toContainText(['Ay sonu toplantısı']);
    await page.click('#tkNext');
    await expect(cell(page, '2027-01-29')).toContainText(['Ay sonu toplantısı']);
    await page.click('#tkNext'); await page.click('#tkNext');
    await expect(page.locator('#tkMonth')).toHaveText('Mart 2027');
    await expect(cell(page, '2027-03-26')).toHaveCount(0);
  });

  test('tekrarlanan etkinlik: sadece bu / bu ve sonrakiler / tümü', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await seed(page, { a: { n: 'Yoga', d: '2026-12-03', s: '18:00', r: 'h' } });
    await expect(cell(page, '2026-12-10')).toHaveText(['Yoga']);

    // Sadece bu: 10 Aralık'ı 19:00'a al
    await page.click('#tkList .tkev');
    await expect(page.locator('#tkD')).toHaveValue('2026-12-10');
    await page.fill('#tkS', '19:00');
    await save(page);
    await expect(page.locator('#tkScope')).toBeVisible();
    await page.click('[data-tksc="bu"]');
    await expect(page.locator('#tkGrid button.sel')).toHaveAttribute('data-tkd', '2026-12-10');
    await expect(page.locator('#tkList .tkev')).toHaveCount(1);
    await expect(page.locator('#tkList .tkev')).toContainText('19:00');
    let ev = await events(page);
    expect(ev.a.x).toEqual(['2026-12-10']);
    expect(Object.values(ev).find(e => e.d === '2026-12-10')).toEqual({ n: 'Yoga', d: '2026-12-10', s: '19:00', b: '20:00' });

    // Bu ve sonrakiler: 17 Aralık'tan itibaren adı değişsin
    await page.click('[data-tkd="2026-12-17"]');
    await page.click('#tkList .tkev');
    await page.fill('#tkN', 'Pilates');
    await save(page);
    await page.click('[data-tksc="sonra"]');
    await expect(cell(page, '2026-12-03')).toHaveText(['Yoga']);
    await expect(cell(page, '2026-12-17')).toHaveText(['Pilates']);
    await expect(cell(page, '2026-12-24')).toHaveText(['Pilates']);
    ev = await events(page);
    expect(ev.a.u).toBe('2026-12-16');

    // Sil → bu ve sonrakiler (24'ten itibaren), geri al çalışır
    await page.click('[data-tkd="2026-12-24"]');
    await page.click('#tkList .tkev');
    await page.click('#tkDel');
    await page.click('[data-tksc="sonra"]');
    await expect(cell(page, '2026-12-17')).toHaveText(['Pilates']);
    await expect(cell(page, '2026-12-24')).toHaveCount(0);
    await expect(cell(page, '2026-12-31')).toHaveCount(0);
    await page.click('#undoB');
    await expect(cell(page, '2026-12-31')).toHaveText(['Pilates']);

    // İlk tekrarda "bu ve sonrakiler" yok (tümü ile aynı)
    await page.click('[data-tkd="2026-12-03"]');
    await page.click('#tkList .tkev');
    await page.click('#tkDel');
    await expect(page.locator('#tkSc2')).toBeHidden();
    await page.click('[data-tksc="tum"]');
    await expect(cell(page, '2026-12-03')).toHaveCount(0);
  });

  test('liste görünümü ve arama', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await seed(page, {
      a: { n: 'Diş hekimi', d: '2026-12-15', s: '14:30', yer: 'Ferhadija' },
      b: { n: 'Doğum günü Ayşe', d: '2020-06-02', r: 'y' },
      c: { n: 'Geçmiş toplantı', d: '2026-11-02', not: 'ferhadija ofisi' }
    }, { tat: '' });
    await page.click('#tkTabs a[data-v="tkliste"]');
    await expect(page).toHaveURL(/#tkliste$/);
    await expect(page.locator('#tkLst .tklh').first()).toContainText('15 Aralık Salı');
    await expect(page.locator('#tkLst')).not.toContainText('Doğum günü'); // 4 aydan sonra
    await expect(page.locator('#tkLst')).not.toContainText('Geçmiş toplantı');
    await page.fill('#tkQ', 'FERHAD');
    await expect(page.locator('#tkLst .tkev')).toHaveCount(2);
    await expect(page.locator('#tkLst .tkev').first()).toContainText('Geçmiş toplantı');
    await page.fill('#tkQ', 'doğum');
    await expect(page.locator('#tkLst .tkev')).toHaveCount(4); // 2025, 2026, 2027, 2028
    await page.fill('#tkQ', 'yok böyle');
    await expect(page.locator('#tkLst')).toContainText('Eşleşen etkinlik yok.');
    await page.fill('#tkQ', 'diş');
    await page.click('#tkLst .tkev');
    await expect(page.locator('#tkN')).toHaveValue('Diş hekimi');
  });

  test('resmi tatiller: Türkiye ve Bosna-Hersek', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-03-01T09:00:00+01:00'));
    await page.goto('/#takvim');
    await seed(page, {}, { tat: 'TR' });
    await expect(page.locator('[data-tkd="2027-03-09"] .ch.hol')).toHaveText('Ramazan Bayramı 1. gün');
    await expect(page.locator('[data-tkd="2027-03-08"] .ch.hol')).toHaveText('Ramazan Bayramı arifesi');
    await expect(page.locator('[data-tkd="2027-03-09"]')).toHaveClass(/red/);
    await page.click('[data-tkd="2027-03-10"]');
    await expect(page.locator('#tkHolD')).toHaveText('Ramazan Bayramı 2. gün');
    await page.click('#tkSet'); await expect(page.locator('#v-tkayar')).toBeVisible();
    await page.selectOption('#tkTat', 'BA');
    await page.click('#tkBack');
    await expect(page.locator('[data-tkd="2027-03-01"] .ch.hol')).toHaveText('Bağımsızlık Günü');
    await expect(page.locator('[data-tkd="2027-03-28"] .ch.hol')).toHaveText('Katolik Paskalyası');
    await page.click('#tkNext'); await page.click('#tkNext');
    await expect(page.locator('[data-tkd="2027-05-02"] .ch.hol')).toHaveText('İşçi Bayramı (2. gün) · Ortodoks Paskalyası');
    await expect(page.locator('[data-tkd="2027-05-16"] .ch.hol')).toHaveText('Kurban Bayramı');
    await page.click('#tkSet'); await expect(page.locator('#v-tkayar')).toBeVisible();
    await page.selectOption('#tkTat', '');
    await page.click('#tkBack');
    await expect(page.locator('.ch.hol')).toHaveCount(0);
  });

  test('hatırlatma: zamanı gelince uygulama içinde ve bildirim olarak çıkar, bir kez', async ({ page, context }) => {
    await context.grantPermissions(['notifications']);
    await page.clock.install({ time: new Date('2026-12-10T13:40:00+01:00') });
    await page.addInitScript(() => { window.__notes = []; window.Notification = class { constructor(t, o) { window.__notes.push([t, o.body]); } static get permission() { return 'granted'; } static requestPermission() { return Promise.resolve('granted'); } }; });
    await page.goto('/#takvim');
    await page.click('#tkAdd');
    await page.fill('#tkN', 'Toplantı');
    await page.fill('#tkS', '14:00'); await page.fill('#tkB', '15:00');
    await page.selectOption('#tkH', '15');
    await expect(page.locator('#tkRemNote')).toBeVisible();
    await save(page);
    await expect(page.locator('#tkToast')).toBeHidden();
    await page.clock.runFor(6 * 60 * 1000); // 13:46 → 13:45'teki hatırlatma
    await expect(page.locator('#tkToast')).toBeVisible();
    await expect(page.locator('#tkToastT')).toHaveText('Toplantı · Bugün 14:00');
    expect(await page.evaluate(() => window.__notes)).toEqual([['Toplantı', 'Bugün 14:00']]);
    await page.click('#tkToastX');
    await page.clock.runFor(2 * 60 * 1000);
    await expect(page.locator('#tkToast')).toBeHidden();
    expect(await page.evaluate(() => window.__notes.length)).toBe(1);
  });

  test('.ics: dışa aktarılan dosya içe aktarılınca aynı etkinlikler gelir, iki kez aktarınca çoğalmaz', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    const src = {
      a: { n: 'Yoga; sabah, park', d: '2026-12-03', s: '07:30', b: '08:30', r: 'h', i: 2, w: [1, 4], u: '2027-03-01', x: ['2026-12-17'], h: 10, yer: 'Vilsonovo', not: 'mat\ngetir' },
      b: { n: 'Tatil', d: '2026-12-24', de: '2026-12-27', h: 1440 },
      c: { n: 'Kira', d: '2026-12-01', r: 'a', m: 'n', k: 6, u: '2027-05-04' }
    };
    await seed(page, src);
    const ics = await page.evaluate(() => tkIcs(TK));
    expect(ics).toContain('RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;UNTIL=20270301T235959');
    expect(ics).toContain('SUMMARY:Yoga\\; sabah\\, park');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261224');
    expect(ics).toContain('DTEND;VALUE=DATE:20261228');
    expect(ics).toContain('RRULE:FREQ=MONTHLY;BYDAY=1TU;COUNT=6');
    expect(ics).toContain('TRIGGER:-PT10M');
    expect(ics.split('\r\n').every(l => l.length <= 75)).toBe(true);
    // Başka bir hesaba aktarılmış gibi: önce sil, sonra iki kez içe aktar
    await seed(page, {});
    await page.goto('/#tkayar');
    for (let i = 0; i < 2; i++) {
      await page.setInputFiles('#tkImp', { name: 'y.ics', mimeType: 'text/calendar', buffer: Buffer.from(ics) });
      await expect(page.locator('#tkIoMsg')).toHaveText('3 etkinlik aktarıldı.');
    }
    const got = Object.values(await events(page)).sort((p, q) => p.n.localeCompare(q.n));
    expect(got).toEqual([src.c, src.b, src.a].map(e => Object.assign({}, e)).sort((p, q) => p.n.localeCompare(q.n)));
  });

  test('Google Takvim biçimindeki .ics (UTC saat, TZID, alarm) içe aktarılır', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#tkayar');
    const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:abc@google.com', 'DTSTART:20261215T130000Z', 'DTEND:20261215T140000Z',
      'SUMMARY:Toplantı', 'LOCATION:Ofis\\, 2. kat', 'DESCRIPTION:Uzun bir açıklama satırı ki katlanmış olarak gel', ' sin', 'BEGIN:VALARM', 'TRIGGER:-P0DT0H30M0S', 'END:VALARM', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:x2', 'DTSTART;TZID=Europe/Sarajevo:20261220T090000', 'DTEND;TZID=Europe/Sarajevo:20261220T100000', 'RRULE:FREQ=DAILY;COUNT=3', 'SUMMARY:Koşu', 'END:VEVENT',
      'BEGIN:VEVENT', 'SUMMARY:Tarihsiz', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    await page.setInputFiles('#tkImp', { name: 'g.ics', mimeType: 'text/calendar', buffer: Buffer.from(ics) });
    await expect(page.locator('#tkIoMsg')).toHaveText('2 etkinlik aktarıldı.');
    const got = Object.values(await events(page)).sort((p, q) => p.d.localeCompare(q.d));
    expect(got).toEqual([
      { n: 'Toplantı', d: '2026-12-15', s: '14:00', b: '15:00', h: 30, yer: 'Ofis, 2. kat', not: 'Uzun bir açıklama satırı ki katlanmış olarak gelsin' },
      { n: 'Koşu', d: '2026-12-20', s: '09:00', b: '10:00', r: 'g', k: 3, u: '2026-12-22' }
    ]);
    await page.setInputFiles('#tkImp', { name: 'bos.txt', mimeType: 'text/plain', buffer: Buffer.from('merhaba') });
    await expect(page.locator('#tkIoMsg')).toHaveText('Dosyada etkinlik bulunamadı. .ics (iCalendar) dosyası seç.');
  });

  test('Y Fit özeti: yapılan antrenman, kilo, beslenme; dokununca o gün açılır; ayardan gizlenir', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await loaded(page);
    await page.evaluate(() => {
      S.sets = { '2026-12-08': { 'Bench press': [true, true, false] } };
      S.w = [{ d: '2026-12-08', kg: 78.4 }];
      S.log = { '2026-12-08': [{ id: 'a', n: 'Tavuk', q: 1, kcal: 650, p: 50, src: 'man', t: 1 }] };
      save();
    });
    await expect(page.locator('[data-tkd="2026-12-08"] b.fit')).toHaveCount(1);
    await page.click('[data-tkd="2026-12-08"]');
    await expect(page.locator('#tkFitL')).toContainText('2 set yapıldı');
    await expect(page.locator('#tkFitL')).toContainText('78,4 kg');
    await expect(page.locator('#tkFitL')).toContainText('650 kcal · 50 g protein');
    await page.click('#tkSet'); await expect(page.locator('#v-tkayar')).toBeVisible();
    await page.uncheck('#tkFitOn');
    await page.click('#tkBack');
    await expect(page.locator('#tkFit')).toBeHidden();
    await expect(page.locator('[data-tkd="2026-12-08"] b.fit')).toHaveCount(0);
    await page.click('#tkSet'); await expect(page.locator('#v-tkayar')).toBeVisible();
    await page.check('#tkFitOn');
    await page.click('#tkBack');
    await expect(page.locator('#tkGrid button.sel')).toHaveAttribute('data-tkd', '2026-12-08');
    await page.click('[data-tkgo="menu"]');
    await expect(page).toHaveURL(/#menu$/);
    await expect(page.locator('#fDay')).not.toHaveText('Bugün');
  });

  test('konum haritadan seçilir: arama, haritaya dokunma, yol tarifi; geri tuşu formu korur', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await page.route('https://tile.openstreetmap.org/**', r => r.fulfill({ contentType: 'image/png', body: png }));
    const asked = [];
    await page.route('https://nominatim.openstreetmap.org/**', r => {
      const u = new URL(r.request().url()); asked.push(u.pathname + ' ' + (u.searchParams.get('q') || u.searchParams.get('lat')));
      if (u.pathname === '/search') return r.fulfill({ json: [
        { lat: '43.8597', lon: '18.4313', name: 'Sebilj', display_name: 'Sebilj, Baščaršija, Stari Grad, Sarajevo, Bosna i Hercegovina', address: { city: 'Sarajevo' } },
        { lat: '43.86', lon: '18.43', name: '<img src=x>', display_name: '<b>kötü</b>', address: {} }] });
      return r.fulfill({ json: { lat: '43.85', lon: '18.41', name: '', display_name: '12, Ferhadija, Sarajevo', address: { road: 'Ferhadija', house_number: '12', city: 'Sarajevo' } } });
    });
    await page.goto('/#takvim');
    await seed(page, {}, { tat: 'BA' });
    await page.click('#tkAdd');
    await page.fill('#tkN', 'Kahve');
    await expect(page.locator('#tkMap')).toBeHidden();
    await page.click('#tkPick');
    await expect(page.locator('#tkMapW')).toBeVisible();
    await expect(page.locator('#tkMapM .leaflet-tile-loaded').first()).toBeVisible();
    await expect(page.locator('#tkMapM')).toContainText('OpenStreetMap');
    // Arama: sonuç listesi (HTML olarak değil metin olarak), seçince iğne ve ad
    await page.fill('#tkMapQ', 'sebilj');
    await page.click('#tkMapGo');
    await expect(page.locator('#tkMapR .tkmapi')).toHaveCount(2);
    await expect(page.locator('#tkMapR .tkmapi').nth(1)).toContainText('<img src=x>');
    await page.click('#tkMapR .tkmapi >> nth=0');
    await expect(page.locator('#tkMapSel')).toHaveText('Seçilen: Sebilj, Sarajevo');
    await expect(page.locator('#tkMapM .tkpin')).toHaveCount(1);
    // Haritaya dokununca adres bulunur
    await page.click('#tkMapM', { position: { x: 120, y: 120 } });
    await expect(page.locator('#tkMapSel')).toHaveText('Seçilen: Ferhadija 12, Sarajevo');
    await page.click('#tkMapOk');
    await expect(page.locator('#tkMapW')).toBeHidden();
    await expect(page).toHaveURL(/#etkinlik$/);
    await expect(page.locator('#tkYer')).toHaveValue('Ferhadija 12, Sarajevo');
    await expect(page.locator('#tkN')).toHaveValue('Kahve'); // form korunur
    await expect(page.locator('#tkMap')).toBeVisible();
    await page.click('#tkForm button[type=submit]');
    const ev = Object.values(await events(page))[0];
    expect(ev.yer).toBe('Ferhadija 12, Sarajevo');
    expect(ev.ll).toHaveLength(2);
    expect(ev.ll.every(Number.isFinite)).toBe(true);
    expect(asked[0]).toBe('/search sebilj');
    expect(await page.evaluate(() => tkIcs(TK))).toContain('GEO:' + ev.ll[0] + ';' + ev.ll[1]);

    // Düzenle: harita kayıtlı noktada açılır; geri tuşu sadece haritayı kapatır
    await page.click('#tkList .tkev');
    await page.click('#tkPick');
    await expect(page.locator('#tkMapSel')).toHaveText('Seçilen: Ferhadija 12, Sarajevo');
    await page.goBack();
    await expect(page.locator('#tkMapW')).toBeHidden();
    await expect(page).toHaveURL(/#etkinlik$/);
    await expect(page.locator('#tkFormH')).toHaveText('Etkinliği düzenle');
    // Yol tarifi kayıtlı noktayı açar
    let maps = '';
    await page.context().route('https://www.google.com/maps/**', r => { maps = r.request().url(); return r.fulfill({ body: 'ok' }); });
    const pop = page.waitForEvent('popup');
    await page.click('#tkMap');
    await (await pop).waitForLoadState();
    expect(maps).toContain('query=' + encodeURIComponent(ev.ll.join(',')));
    // Konum silinince nokta da silinir
    await page.fill('#tkYer', '');
    await expect(page.locator('#tkMap')).toBeHidden();
    await page.click('#tkForm button[type=submit]');
    expect(Object.values(await events(page))[0].ll).toBeUndefined();
  });

  test('başka cihazdan gelen etkinlik görünür; bozuk kayıt yok sayılır', async ({ page }) => {
    await page.clock.setFixedTime(PERSEMBE);
    await page.goto('/#takvim');
    await page.evaluate(d => window.__fb.put(d, { v: 1, t: 1, e: { a1: JSON.stringify({ n: 'Doğum günü', d: '2020-12-10', r: 'y', c: 'constructor', h: 7 }), bozuk: '{x', b2: JSON.stringify({ n: 5 }) } }), DOC);
    await expect(page.locator('#tkList .tkev')).toHaveCount(1);
    await expect(page.locator('#tkList .tkev')).toContainText('Doğum günü');
    await expect(page.locator('#tkList .tkev')).toHaveAttribute('style', '--c:#7c3aed');
    expect(await page.evaluate(() => TK.a1)).toEqual({ n: 'Doğum günü', d: '2020-12-10', r: 'y' });
  });
});

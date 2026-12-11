// Kayıt biçimi v2: ana belge + ay belgeleri, parça bazlı (merge) yazma, eski biçimden geçiş.
const { test, expect, clickReload } = require('./fixtures');

const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const DOC = 'users/u-recep/apps/cutplan';
const docs = page => page.evaluate(() => JSON.parse(JSON.stringify(window.__fb.docs)));
const joined = page => page.evaluate(p => {
  const d = window.__fb.docs, mons = Object.keys(d).filter(k => k.startsWith(p + '/ay/')).map(k => d[k]);
  return cpJoin(d[p] || null, mons);
}, DOC);
const todayOf = page => page.evaluate(() => today());

const LEGACY = {
  t: 5, w: [{ d: '2026-11-30', kg: 81.2 }, { d: '2026-12-07', kg: 80 }],
  sets: { '2026-11-25': { 'Bench press': [true, true, false, false] }, '2026-12-08': { Squat: [true] } },
  kg: { 'Bench press': 60 }, meals: { '2026-12-06': [true, false] },
  cfg: { kcalLo: 2000, kcalHi: 2300, saved: true },
  log: { '2026-11-30': [{ id: 'a1', n: 'Yumurta', q: 1, kcal: 150, p: 12, c: null, f: null, src: 'man', t: 1 }],
         '2026-12-08': [{ id: 'b1', n: 'Tavuk', q: 1, kcal: 300, p: 40, c: null, f: null, src: 'man', t: 2 }] },
  foods: [{ id: 'f1', n: 'Yulaf', d: '', kcal: 380, p: 13, c: null, f: null }]
};

test.afterEach(async ({ page }) => { expect(page.errors, 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('Eski biçimden geçiş', () => {
  test.use({ state: { user: RECEP, docs: { [DOC]: { data: JSON.stringify(LEGACY), t: 5 } } } });

  test('tek belgedeki veri ana belge + ay belgelerine bölünür, hiçbir şey kaybolmaz', async ({ page }) => {
    await page.goto('/#menu');
    await expect.poll(async () => (await docs(page))[DOC].v).toBe(2);
    const d = await docs(page);
    const main = d[DOC];
    expect(JSON.parse(main.eski)).toEqual(LEGACY);
    expect(main.w).toEqual({ '2026-11-30': 81.2, '2026-12-07': 80 });
    expect(JSON.parse(main.cfg)).toEqual(LEGACY.cfg);
    expect(JSON.parse(main.foods)).toEqual(LEGACY.foods);
    expect(JSON.parse(main.kg)).toEqual(LEGACY.kg);
    expect(main.log).toBeUndefined();
    expect(Object.keys(d).filter(k => k.startsWith(DOC + '/ay/')).sort()).toEqual([DOC + '/ay/2026-11', DOC + '/ay/2026-12']);
    expect(JSON.parse(d[DOC + '/ay/2026-11'].log['2026-11-30'])[0].n).toBe('Yumurta');
    expect(JSON.parse(d[DOC + '/ay/2026-12'].meals['2026-12-06'])).toEqual([true, false]);
    // Eski sürümler için ayna: ayarlar ve kilo var, günlük yok
    const mirror = JSON.parse(main.data);
    expect(mirror.cfg).toEqual(LEGACY.cfg);
    expect(mirror.w.length).toBe(2);
    expect(mirror.log).toEqual({});
    // Birleşik okuma eskisiyle aynı
    const j = await joined(page);
    for (const k of ['w', 'sets', 'kg', 'meals', 'cfg', 'log', 'foods']) expect(j[k]).toEqual(LEGACY[k]);
  });
});

test.describe('Parça bazlı kayıt', () => {
  test.use({ state: { user: RECEP } });

  test('yemek eklemek ana belgeyi yazmaz; başka cihazın kilosu silinmez', async ({ page }) => {
    await page.goto('/#kilo');
    await page.fill('#wIn', '80');
    await page.click('#wForm button');
    await expect.poll(async () => (await docs(page))[DOC] && (await docs(page))[DOC].v).toBe(2);
    // Başka bir cihaz geçmiş bir güne kilo yazdı, bu cihaza henüz ulaşmadı
    await page.evaluate(p => window.__fb.put(p, { w: { '2026-01-01': 90 } }, true, false), DOC);
    await page.goto('/#menu');
    await page.click('[data-add="fav"]');
    await page.locator('#favL li', { hasText: 'Kahvaltı' }).locator('[data-fav-add]').click();
    await expect(page.locator('#fList li')).toHaveCount(1);
    const t = await todayOf(page);
    const d = await docs(page);
    expect(d[DOC].w['2026-01-01']).toBe(90);
    expect(JSON.parse(d[DOC + '/ay/' + t.slice(0, 7)].log[t])[0].n).toBe('Kahvaltı');
    // Bu cihaz kilo girince de diğer cihazın kaydı kalır (merge)
    await page.goto('/#kilo');
    await page.fill('#wIn', '79,5');
    await page.click('#wForm button');
    await expect.poll(async () => (await docs(page))[DOC].w[t]).toBe(79.5);
    expect((await docs(page))[DOC].w['2026-01-01']).toBe(90);
  });

  test('başka cihazda aynı ay farklı güne eklenen yemek korunur', async ({ page }) => {
    await page.goto('/#menu');
    const t = await todayOf(page), M = DOC + '/ay/' + t.slice(0, 7);
    const other = t.slice(0, 7) + (t.slice(8) === '01' ? '-02' : '-01');
    await page.evaluate(([m, o]) => window.__fb.put(m, { log: { [o]: JSON.stringify([{ id: 'x', n: 'Elma', q: 1, kcal: 80, p: 0, c: null, f: null, src: 'man', t: 1 }]) } }, true, false), [M, other]);
    await page.click('[data-add="fav"]');
    await page.locator('#favL li', { hasText: 'Öğle' }).locator('[data-fav-add]').click();
    await expect(page.locator('#fList li')).toHaveCount(1);
    const d = await docs(page);
    expect(Object.keys(d[M].log).sort()).toEqual([other, t].sort());
  });

  test('kilo silinince sadece o gün silinir', async ({ page }) => {
    await page.goto('/#kilo');
    await page.fill('#wIn', '80');
    await page.click('#wForm button');
    const t = await todayOf(page);
    await expect.poll(async () => ((await docs(page))[DOC] || { w: {} }).w[t]).toBe(80);
    await page.evaluate(p => window.__fb.put(p, { w: { '2026-01-01': 90 } }, true), DOC);
    await page.locator(`#wList [data-del="${t}"]`).click();
    await expect.poll(async () => t in (await docs(page))[DOC].w).toBe(false);
    expect((await docs(page))[DOC].w['2026-01-01']).toBe(90);
  });
});

test.describe('Eski bir cihaz ana belgeyi baştan yazarsa', () => {
  const t0 = '2026-12-08';
  const V2 = {
    [DOC]: { v: 2, t: 9, cfg: JSON.stringify({ kcalHi: 2300, saved: true }), w: { '2026-12-07': 80 }, data: '{}' },
    [DOC + '/ay/2026-12']: { t: 9, log: { [t0]: JSON.stringify([{ id: 'n1', n: 'Yeni', q: 1, kcal: 100, p: 5, c: null, f: null, src: 'man', t: 5 }]) } }
  };
  test.use({ state: { user: RECEP, docs: V2 } });

  test('ay belgelerindeki kayıtlar korunur, eski cihazın eklediği de alınır, belge tekrar çevrilir', async ({ page }) => {
    await page.goto('/#kilo');
    await expect.poll(async () => (await joined(page)).log[t0].length).toBe(1);
    // Eski sürüm: aynadaki veriyi okuyup üstüne bir yemek ekleyip set() ile tüm belgeyi yazar
    const old = { t: 20, w: [{ d: '2026-12-07', kg: 80 }], sets: {}, kg: {}, meals: {}, cfg: { kcalHi: 2300, saved: true },
      log: { [t0]: [{ id: 'o1', n: 'Eski', q: 1, kcal: 200, p: 10, c: null, f: null, src: 'man', t: 7 }] } };
    await page.evaluate(([p, o]) => window.__fb.put(p, { data: JSON.stringify(o), t: 20 }, false), [DOC, old]);
    await expect.poll(async () => (await docs(page))[DOC].v).toBe(2);
    const j = await joined(page);
    expect(j.log[t0].map(e => e.id)).toEqual(['n1', 'o1']);
    expect(j.cfg.kcalHi).toBe(2300);
    expect(j.w).toEqual([{ d: '2026-12-07', kg: 80 }]);
  });
});

test.describe('Hesap silme ve dışa aktarma', () => {
  test.use({ state: { user: RECEP, docs: { [DOC]: { data: JSON.stringify(LEGACY), t: 5 } } } });

  test('verilerimi indir ay belgelerini de içerir', async ({ page }) => {
    await page.goto('/#kilo');
    await expect.poll(async () => (await docs(page))[DOC].v).toBe(2);
    await page.goto('/#hesap');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#expBtn')]);
    const json = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
    expect(json.veriler.cutplan.log).toEqual(LEGACY.log);
    expect(json.veriler.cutplan.sets).toEqual(LEGACY.sets);
  });

  test('hesap silinince ay belgeleri de silinir', async ({ page }) => {
    await page.goto('/#kilo');
    await expect.poll(async () => (await docs(page))[DOC].v).toBe(2);
    await page.goto('/#hesap');
    await page.click('#delOpen');
    await page.fill('#delPass', 'dogru123');
    await page.fill('#delWord', 'SİL');
    await clickReload(page, '#delGo');
    await expect(page.locator('#auth')).toBeVisible();
    await expect.poll(async () => Object.keys(await docs(page)).filter(k => k.startsWith('users/u-recep'))).toEqual([]);
  });
});

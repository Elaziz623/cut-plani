// Program oluştur: hazır programlar, sorularla kişiye özel program (kural tabanlı), yapay zeka ile düzenleme, geri alma.
const { test, expect } = require('./fixtures');

const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };
const WED = new Date('2026-12-09T10:00:00+01:00'); // Çarşamba

test.afterEach(async ({ page }) => { expect(page.errors || [], 'sayfada JavaScript hatası olmamalı').toEqual([]); });

// Tüm cevap kombinasyonlarında programın geçerli olduğunu doğrular (sayfa içinde, progBuild ile)
test.describe('Program kuralları', () => {
  test.use({ state: { user: RECEP } });

  test('her cevap kombinasyonunda geçerli program çıkar, sakatlık ve ekipmana uyar', async ({ page }) => {
    await page.goto('/#bugun');
    const bad = await page.evaluate(() => {
      const out = [];
      const lib = {}; for (const [g, list] of Object.entries(EXL)) for (const e of list) lib[e[0]] = e;
      for (const goal of ['yag', 'kas', 'guc', 'saglik']) for (const lv of [0, 1, 2]) for (const n of [2, 3, 4, 5, 6])
        for (const eq of ['g', 'd', 'b']) for (const dur of [30, 45, 60, 75]) for (const inj of [[], ['bel'], ['diz'], ['omuz'], ['bel', 'diz', 'omuz']]) {
          const a = { goal, lv, n, eq, dur, inj }, P = progBuild(a), ids = Object.keys(P.workouts);
          const tag = JSON.stringify(a);
          if (ids.length !== n) out.push(tag + ' antrenman sayısı');
          if (Object.values(P.days).filter(Boolean).length !== n) out.push(tag + ' gün sayısı');
          for (const id of ids) {
            const w = P.workouts[id];
            if (w.x.length < 3) out.push(tag + ' ' + w.n + ' az hareket: ' + w.x.length);
            if (new Set(w.x.map(e => e[0])).size !== w.x.length) out.push(tag + ' tekrar eden hareket');
            for (const [name, s, r] of w.x) {
              const e = lib[name];
              if (!e[1].includes(eq)) out.push(tag + ' ekipman ' + name);
              if (e[2] > lv) out.push(tag + ' seviye ' + name);
              if (inj.some(i => e[3].split(' ').includes(i))) out.push(tag + ' sakatlık ' + name);
              if (!(s >= 1 && s <= 10) || !r) out.push(tag + ' set/tekrar ' + name);
            }
          }
        }
      return out.slice(0, 10);
    });
    expect(bad).toEqual([]);
  });
});

test.describe('Program oluştur', () => {
  test.use({ state: { user: RECEP } });

  test('örnek plan uyarısı program oluşturmaya götürür; 6 soruyla program kaydedilir ve geri alınabilir', async ({ page }) => {
    await page.clock.install({ time: WED });
    await page.goto('/#bugun');
    await page.click('#sample');
    await expect(page.locator('#v-program')).toBeVisible();
    await page.click('[data-pstart]');
    await expect(page.locator('#pBody h3')).toHaveText('Hedefin ne?');
    await page.click('[data-pv="yag"]');
    await page.click('[data-pv="0"]');
    await page.locator('[data-pback]').click();          // geri dönülebilir
    await expect(page.locator('[data-pv="0"]')).toHaveClass(/on/);
    await page.click('[data-pv="0"]');
    await page.click('[data-pv="3"]');
    await page.click('[data-pv="b"]');
    await page.click('[data-pv="45"]');
    await page.click('[data-pv="diz"]');
    await expect(page.locator('[data-pv="diz"]')).toHaveAttribute('aria-pressed', 'true');
    await page.click('[data-pnext]');
    await expect(page.locator('#pBody h3').first()).toHaveText('Programın hazır');
    await expect(page.locator('.pw')).toHaveCount(3);
    await expect(page.locator('.pday.on')).toHaveCount(3);
    await expect(page.locator('.pw').first()).toContainText('Kardiyo');
    await expect(page.locator('.pw').first()).not.toContainText('Geri lunge'); // diz
    await page.click('#pUse');
    await expect(page).toHaveURL(/#bugun$/);
    await expect(page.locator('#sample')).toBeHidden();
    await expect(page.locator('#wName')).toHaveText('Tüm vücut B'); // Çarşamba
    await expect(page.locator('#undo')).toBeVisible();
    const cfg = await page.evaluate(() => S.cfg);
    expect(cfg.saved).toBe(true);
    expect(cfg.days).toEqual({ 0: '', 1: 'P1', 2: '', 3: 'P2', 4: '', 5: 'P3', 6: '' });
    expect(cfg.goalHi).toBe(74); // hedefler korunur
    await page.click('#undoB');
    await expect(page.locator('#sample')).toBeVisible();
    await expect(page.locator('#wName')).toHaveText('Lower A');
  });

  test('hazır program tek dokunuşla seçilir; plan ekranından ve ayarlardan açılır', async ({ page }) => {
    await page.goto('/#plan');
    await page.click('#v-plan a[href="#program"]');
    await expect(page.locator('[data-preset]')).toHaveCount(7);
    await page.click('[data-preset="2"]'); // Üst / alt vücut
    await expect(page.locator('.pw h3')).toHaveText(['Üst vücut A', 'Alt vücut A', 'Üst vücut B', 'Alt vücut B']);
    await page.click('[data-prestart]');
    await expect(page.locator('[data-preset]')).toHaveCount(7);
    await page.evaluate(() => { location.hash = 'ayarlar'; });
    await page.click('#v-ayarlar a[href="#program"]');
    await expect(page.locator('#v-program')).toBeVisible();
  });

  test('yapay zeka notla programı düzenler, günler korunur; hata mesajı gösterilir', async ({ page }) => {
    await page.goto('/#program');
    await page.click('[data-preset="0"]');
    await page.click('#pAiGo');
    await expect(page.locator('#pMsg')).toHaveText('Ne değişsin, kısaca yaz.');
    await page.evaluate(() => { window.aiProgram = async () => { throw new Error('[429 ] quota'); }; });
    await page.fill('#pNote', 'karın ekle');
    await page.click('#pAiGo');
    await expect(page.locator('#pMsg')).toContainText('ücretsiz kullanım sınırı');
    await page.evaluate(() => {
      window.aiProgram = async (a, P, note) => {
        window.__arg = { a, note, n: Object.keys(P.workouts).length };
        return { prog: { workouts: { P1: { n: 'Tüm vücut A', s: 'Sağlık', x: [['Plank', 3, '30–45 sn'], ['Crunch', 3, '15']] }, P2: { n: 'Tüm vücut B', s: '', x: [['Leg press', 3, '10–12']] }, P3: { n: 'Tüm vücut C', s: '', x: [['Şınav', 3, '10']] } }, days: P.days }, not: 'Karın hareketi eklendi.' };
      };
    });
    await page.click('#pAiGo');
    await expect(page.locator('.pw').first()).toContainText('Crunch');
    await expect(page.locator('#pMsg')).toHaveText('Karın hareketi eklendi.');
    expect(await page.evaluate(() => window.__arg)).toEqual({ a: { goal: 'saglik', lv: 0, n: 3, eq: 'g', dur: 45, inj: [] }, note: 'karın ekle', n: 3 });
    await page.click('#pUse');
    expect(await page.evaluate(() => S.cfg.workouts.P1.x[1][0])).toBe('Crunch');
  });

  test('ayarlarda antrenmanlar kapalı kart; set +/− ile değişir, hareket önerileri var', async ({ page }) => {
    await page.goto('/#ayarlar');
    const w = page.locator('.wk').first();
    await expect(w.locator('summary')).toContainText('Upper A');
    await expect(w.locator('summary')).toContainText('6 hareket · Sal');
    await expect(w.locator('input[data-wf="n"]')).toBeHidden();
    await w.locator('summary').click();
    const row = w.locator('.erow').first();
    await expect(row.locator('input[data-ef="1"]')).toHaveValue('4');
    await row.locator('[data-sm="1"]').click();
    await row.locator('[data-sm="1"]').click();
    await expect(row.locator('input[data-ef="1"]')).toHaveValue('6');
    expect(await page.locator('#exLib option').count()).toBeGreaterThan(40);
    await expect(row.locator('input[data-ef="0"]')).toHaveAttribute('list', 'exLib');
    await page.click('#cfgForm button[type=submit]');
    expect(await page.evaluate(() => S.cfg.workouts.UA.x[0][1])).toBe(6);
  });
});

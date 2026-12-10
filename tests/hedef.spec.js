// Hedeflerimi hesapla: sorularla kalori/protein/hedef kilo önerisi (kural tabanlı), güvenli sınırlar, kaydetme ve geri alma.
const { test, expect } = require('./fixtures');

const RECEP = { uid: 'u-recep', email: 'recep@test.com', emailVerified: true, password: 'dogru123' };

test.afterEach(async ({ page }) => { expect(page.errors || [], 'sayfada JavaScript hatası olmamalı').toEqual([]); });

test.describe('Hedef hesabı', () => {
  test.use({ state: { user: RECEP } });

  test('formül: bilinen örnek, güvenli alt sınır ve tüm kombinasyonlar', async ({ page }) => {
    await page.goto('/#bugun');
    const r = await page.evaluate(() => hedefCalc({ sex: 'e', age: 30, cm: 180, kg: 85, act: 1.55, goal: 'cut', hiz: 1 }));
    expect(r.bmr).toBe(1830);
    expect(r.v).toEqual({ goalLo: 76.5, goalHi: 78.5, kcalLo: 2200, kcalHi: 2400, protLo: 155, protHi: 185, lossLo: 0.4, lossHi: 0.6 });
    expect(r.weeks).toBe(13);
    expect(r.warn).toEqual([]);

    const low = await page.evaluate(() => hedefCalc({ sex: 'k', age: 30, cm: 160, kg: 55, act: 1.2, goal: 'cut', hiz: 2 }));
    expect(low.v.kcalLo).toBeGreaterThanOrEqual(1200);
    expect(low.warn.join(' ')).toContain('güvenli alt sınır');

    const bad = await page.evaluate(() => {
      const out = [];
      for (const sex of ['e', 'k']) for (const age of [18, 35, 70]) for (const cm of [150, 175, 200]) for (const kg of [45, 70, 100, 160])
        for (const act of [1.2, 1.375, 1.55, 1.725]) for (const goal of ['cut', 'koru', 'bulk']) for (const hiz of [0, 1, 2]) {
          if (goal === 'bulk' && hiz === 2) continue;
          const a = { sex, age, cm, kg, act, goal, hiz }, R = hedefCalc(a), v = R.v, tag = JSON.stringify(a);
          if (Object.values(v).some(x => !Number.isFinite(x) || x < 0)) out.push(tag + ' sayı değil');
          for (const k of ['goal', 'kcal', 'prot', 'loss']) if (v[k + 'Lo'] > v[k + 'Hi']) out.push(tag + ' ' + k + ' sırası');
          if (goal === 'cut' && v.kcalLo < Math.max(sex === 'k' ? 1200 : 1500, R.tdee * 0.75 - 50)) out.push(tag + ' kalori çok düşük ' + v.kcalLo);
          if (goal !== 'cut' && v.kcalLo < R.tdee - 150) out.push(tag + ' koruma/alım altında ' + v.kcalLo);
          if (v.lossHi > kg * 0.0105) out.push(tag + ' kayıp çok hızlı ' + v.lossHi);
          if (goal === 'cut' && v.goalHi >= kg) out.push(tag + ' hedef kilo yüksek');
          if (goal !== 'cut' && v.lossHi !== 0) out.push(tag + ' kayıp 0 olmalı');
          if (v.goalLo < 30 || v.goalHi > 250) out.push(tag + ' hedef kilo sınır');
          if (R.carb < 0 || R.fat <= 0) out.push(tag + ' makro');
        }
      return out;
    });
    expect(bad).toEqual([]);
  });

  test('ayarlardan açılır, sorular cevaplanır, öneri düzenlenip kaydedilir ve geri alınabilir', async ({ page }) => {
    await page.goto('/#ayarlar');
    await page.click('#v-ayarlar a[href="#hedef"]');
    await expect(page.locator('#v-hedef')).toBeVisible();
    await page.click('[data-hnext]');
    await expect(page.locator('#hErr')).toContainText('Cinsiyetini seç');
    await page.click('[data-hsex="e"]');
    await page.fill('#hAge', '30'); await page.fill('#hCm', '180'); await page.fill('#hKg', '85');
    await page.click('[data-hnext]');
    await page.click('[data-hv="1.55"]');
    await page.click('[data-hv="cut"]');
    await expect(page.locator('[data-hv="1"]')).toHaveClass(/on/); // orta önerilir
    await page.click('[data-hv="1"]');
    await expect(page.locator('#hBody h3').first()).toHaveText('Önerilen hedeflerin');
    await expect(page.locator('#hKLo')).toHaveValue('2200');
    await expect(page.locator('#hLLo')).toHaveValue('0,4');
    await page.locator('[data-hback]').click();       // geri dönüp hız değiştirilebilir
    await expect(page.locator('#hBody h3')).toHaveText('Ne kadar hızlı?');
    await page.click('[data-hv="1"]');
    await page.fill('#hKLo', '2300');
    await page.fill('#hKHi', '2100');
    await page.click('#hUse');
    await expect(page.locator('#hErr')).toContainText('büyük olamaz');
    await page.fill('#hKHi', '2450');
    await page.click('#hUse');
    await expect(page).toHaveURL(/#ayarlar$/);
    await expect(page.locator('#cKLo')).toHaveValue('2300');
    await expect(page.locator('#cGHi')).toHaveValue('78.5');
    await expect(page.locator('#undo')).toBeVisible();
    const cfg = await page.evaluate(() => S.cfg);
    expect(cfg).toMatchObject({ kcalLo: 2300, kcalHi: 2450, protLo: 155, lossLo: 0.4, lossHi: 0.6, goalLo: 76.5 });
    expect(cfg.saved).toBeUndefined(); // örnek antrenmanlar dokunulmadan kalır
    await page.click('#undoB');
    expect(await page.evaluate(() => S.cfg)).toBeUndefined();
  });

  test('koruma hedefinde hız sorulmaz, kayıp 0 yazılır; bilgiler cihazda hatırlanır', async ({ page }) => {
    await page.goto('/#hedef');
    await page.click('[data-hsex="k"]');
    await page.fill('#hAge', '40'); await page.fill('#hCm', '165'); await page.fill('#hKg', '62,5');
    await page.click('[data-hnext]');
    await page.click('[data-hv="1.375"]');
    await page.click('[data-hv="koru"]');
    await expect(page.locator('#hBody h3').first()).toHaveText('Önerilen hedeflerin');
    await expect(page.locator('#hLLo')).toHaveCount(0);
    await page.click('#hUse');
    await expect(page).toHaveURL(/#ayarlar$/);
    expect(await page.evaluate(() => [S.cfg.lossLo, S.cfg.lossHi])).toEqual([0, 0]);
    await page.evaluate(() => { location.hash = 'plan'; });
    await expect(page.locator('#planLead')).toHaveText('Hedef: 61,5–63,5 kg.');
    await page.evaluate(() => { location.hash = 'hedef'; });
    await expect(page.locator('[data-hsex="k"]')).toHaveClass(/on/);
    await expect(page.locator('#hCm')).toHaveValue('165');
  });
});

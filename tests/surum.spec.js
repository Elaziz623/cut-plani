// Sürüm ver betiği (scripts/surum.js): tarayıcı gerekmez, geçici klasörde çalışır.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { notuOku, sonrakiSurum, surumVer } = require('../scripts/surum.js');

const kur = notlar => {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'surum-'));
  fs.mkdirSync(path.join(kok, 'js'));
  fs.mkdirSync(path.join(kok, 'degisiklikler'));
  fs.writeFileSync(path.join(kok, 'js/core.js'), "'use strict';\nconst APP_VERSION='1.10.0';\n");
  fs.writeFileSync(path.join(kok, 'CHANGELOG.md'), '# Değişiklik listesi\n\nAçıklama.\n\n## 1.10.0 — 2026-12-09\n- Eski satır.\n');
  fs.writeFileSync(path.join(kok, 'degisiklikler/README.md'), 'okunmaz');
  for (const [ad, metin] of Object.entries(notlar)) fs.writeFileSync(path.join(kok, 'degisiklikler', ad), metin);
  return kok;
};
const oku = (kok, f) => fs.readFileSync(path.join(kok, f), 'utf8');

test('sürüm en büyük türe göre artar', () => {
  expect(sonrakiSurum('1.10.0', ['düzeltme'])).toBe('1.10.1');
  expect(sonrakiSurum('1.10.3', ['düzeltme', 'özellik'])).toBe('1.11.0');
  expect(sonrakiSurum('1.10.3', ['özellik', 'büyük'])).toBe('2.0.0');
});

test('iki paralel PR notu tek sürümde toplanır, notlar silinir', () => {
  const kok = kur({
    'a-kilo.md': 'tür: özellik\n- Kilo tarihi.\n',
    'b-gece.md': 'Tür: düzeltme\n\n- Gece yarısı.\n- İkinci satır.\n'
  });
  expect(surumVer(kok, '2026-12-10')).toBe('1.11.0');
  expect(oku(kok, 'js/core.js')).toContain("const APP_VERSION='1.11.0';");
  expect(oku(kok, 'CHANGELOG.md')).toBe('# Değişiklik listesi\n\nAçıklama.\n\n## 1.11.0 — 2026-12-10\n- Kilo tarihi.\n- Gece yarısı.\n- İkinci satır.\n\n## 1.10.0 — 2026-12-09\n- Eski satır.\n');
  expect(fs.readdirSync(path.join(kok, 'degisiklikler'))).toEqual(['README.md']);
});

test('not yoksa hiçbir şey değişmez', () => {
  const kok = kur({});
  expect(surumVer(kok)).toBeNull();
  expect(oku(kok, 'js/core.js')).toContain("'1.10.0'");
});

test('bozuk not açık bir hatayla durur, dosyalara dokunulmaz', () => {
  expect(() => notuOku('x.md', 'tür: yeni\n- a')).toThrow('x.md');
  expect(() => notuOku('x.md', 'tür: düzeltme\nsatır')).toThrow('x.md');
  const kok = kur({ 'x.md': 'düzeltme\n- a' });
  expect(() => surumVer(kok)).toThrow();
  expect(oku(kok, 'js/core.js')).toContain("'1.10.0'");
});

test('depodaki gerçek notlar geçerli biçimde', () => {
  const k = path.join(__dirname, '..', 'degisiklikler');
  for (const f of fs.readdirSync(k).filter(f => f.endsWith('.md') && f !== 'README.md'))
    expect(() => notuOku(f, fs.readFileSync(path.join(k, f), 'utf8'))).not.toThrow();
});

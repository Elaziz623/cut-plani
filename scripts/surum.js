'use strict';
/* Sürüm ver: degisiklikler/*.md notlarını toplar, APP_VERSION'ı artırır, CHANGELOG.md'ye yazar, notları siler.
   main'e her birleştirmeden sonra .github/workflows/surum.yml çalıştırır. Elle: node scripts/surum.js
   Not dosyası biçimi (ilk satır tür, sonra "- " ile başlayan satırlar):
     tür: düzeltme        (büyük | özellik | düzeltme)
     - Kullanıcının göreceği değişiklik, Türkçe, tek satır. */
const fs = require('fs');
const path = require('path');

const TURLER = { 'büyük': 0, 'özellik': 1, 'düzeltme': 2 };

function notuOku(ad, metin) {
  const satirlar = metin.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const m = /^tür\s*:\s*(\S+)/i.exec(satirlar[0] || '');
  const tur = m && m[1].toLocaleLowerCase('tr-TR');
  if (!tur || !(tur in TURLER)) throw new Error(`${ad}: ilk satır "tür: büyük|özellik|düzeltme" olmalı`);
  const maddeler = satirlar.slice(1).filter(s => s.startsWith('- '));
  if (!maddeler.length) throw new Error(`${ad}: en az bir "- " ile başlayan satır olmalı`);
  return { tur, maddeler };
}

function sonrakiSurum(surum, turler) {
  const [b, o, k] = surum.split('.').map(Number);
  const en = Math.min(...turler.map(t => TURLER[t]));
  if (en === 0) return `${b + 1}.0.0`;
  if (en === 1) return `${b}.${o + 1}.0`;
  return `${b}.${o}.${k + 1}`;
}

function bugun() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
}

/* kok: depo klasörü. Not yoksa null döner, hiçbir şeye dokunmaz. */
function surumVer(kok, tarih = bugun()) {
  const klasor = path.join(kok, 'degisiklikler');
  const dosyalar = fs.existsSync(klasor)
    ? fs.readdirSync(klasor).filter(f => f.endsWith('.md') && f !== 'README.md').sort()
    : [];
  if (!dosyalar.length) return null;
  const notlar = dosyalar.map(f => notuOku(f, fs.readFileSync(path.join(klasor, f), 'utf8')));

  const coreYol = path.join(kok, 'js/core.js');
  const core = fs.readFileSync(coreYol, 'utf8');
  const m = /const APP_VERSION='(\d+\.\d+\.\d+)';/.exec(core);
  if (!m) throw new Error('js/core.js içinde APP_VERSION bulunamadı');
  const yeni = sonrakiSurum(m[1], notlar.map(n => n.tur));
  fs.writeFileSync(coreYol, core.replace(m[0], `const APP_VERSION='${yeni}';`));

  const logYol = path.join(kok, 'CHANGELOG.md');
  const log = fs.readFileSync(logYol, 'utf8');
  const bolum = `## ${yeni} — ${tarih}\n` + notlar.flatMap(n => n.maddeler).join('\n') + '\n\n';
  const i = log.indexOf('\n## ');
  fs.writeFileSync(logYol, i < 0 ? log.trimEnd() + '\n\n' + bolum : log.slice(0, i + 1) + bolum + log.slice(i + 1));

  dosyalar.forEach(f => fs.unlinkSync(path.join(klasor, f)));
  return yeni;
}

module.exports = { notuOku, sonrakiSurum, surumVer };

if (require.main === module) {
  const yeni = surumVer(path.join(__dirname, '..'));
  console.log(yeni ? `Yeni sürüm: ${yeni}` : 'Not yok, sürüm değişmedi.');
  if (yeni && process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `surum=${yeni}\n`);
}

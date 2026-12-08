# Değişiklik listesi

Her yayında `js/core.js` içindeki `APP_VERSION` artırılır ve buraya bir satır eklenir.
Sürüm numarası: `büyük.orta.küçük` — büyük: veriyi ya da girişi etkileyen köklü değişiklik, orta: yeni özellik, küçük: düzeltme.

## 1.5.0 — 2026-12-08
- Kod parçalara ayrıldı: `css/app.css`, `js/core.js`, `js/cut.js`, `js/main.js`. Görünüm değişmedi.
- Otomatik testler (Playwright) ve her değişiklikte çalışan GitHub Actions kontrolü eklendi.
- Hesap sayfasında sürüm numarası gösteriliyor.
- Düzeltme: kilo ve hedef alanları virgüllü sayıyı (79,4) kabul ediyor.
- Düzeltme: bir ekran adresiyle (#kilo gibi) açılınca sayfa ortadan başlamıyor.
- `CLAUDE.md` (çalışma kuralları) ve `firestore.rules` (veritabanı kurallarının kopyası) eklendi.

## 1.4.0 — 2026-12-07
- Plan ayarlarında antrenmanlar ve hareketler düzenlenebiliyor; yeni antrenman eklenebiliyor.

## 1.3.0 — 2026-12-07
- Cut Planı kişiselleştirildi: hedefler, haftalık program, saatler ve menü ayarlanabiliyor.

## 1.2.0 — 2026-12-07
- E-posta doğrulama zorunlu; hesap ve tüm verileri silme; Türkçe e-postalar.

## 1.1.0 — 2026-12-07
- Uygulama "Y" oldu: e-posta/şifre ile hesap (Firebase), ana menü, Cut Planı ilk uygulama.

## 1.0.0 — 2026-12-07
- Cut Planı: telefona kurulabilen uygulama (PWA), veriler GitHub'daki özel depoda.
  Bu sürüm `yedek-v1-cut-plani` dalında saklı.

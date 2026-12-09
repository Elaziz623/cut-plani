# Y

Kişisel uygulama rafı (PWA). E-posta ve şifreyle giriş yapılır (Firebase Authentication); her kullanıcının verisi Firestore'da `users/{uid}/apps/{uygulama}` altında durur.

- Adres: https://elaziz623.github.io/y/
- Alt uygulamalar (`apps/`): **Y Fit** (eski adı Cut Planı) (`apps/cut-plani/`): antrenman, kilo, beslenme günlüğü, barkod, yapay zeka ile yemek tahmini.
- Uygulama rafı: `js/core.js` içindeki `APPS` listesi.
- Yapı, veri modeli ve çalışma kuralları: [`CLAUDE.md`](CLAUDE.md)
- Değişiklikler: [`CHANGELOG.md`](CHANGELOG.md)
- Testler: `npm install && npx playwright install chromium && npm test`
- Özel veri deposu (köprü, şifreli yedekler, sorun bildirimleri): `Elaziz623/y-data`
- Eski sürüm (hesapsız Cut Planı): `yedek-v1-cut-plani` dalı.

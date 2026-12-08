# Y

Kişisel uygulama rafı (PWA). E-posta ve şifreyle giriş yapılır (Firebase Authentication); her kullanıcının verisi Firestore'da `users/{uid}/apps/{uygulama}` altında durur.

- Adres: https://elaziz623.github.io/cut-plani/
- Uygulamalar: `js/core.js` içindeki `APPS` listesi. Şu an: Cut Planı.
- Yapı, veri modeli ve çalışma kuralları: [`CLAUDE.md`](CLAUDE.md)
- Değişiklikler: [`CHANGELOG.md`](CHANGELOG.md)
- Testler: `npm install && npx playwright install chromium && npm test`
- Eski sürüm (hesapsız Cut Planı): `yedek-v1-cut-plani` dalı.

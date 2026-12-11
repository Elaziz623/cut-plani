# Y — çalışma kuralları

Bu dosya, bu depoda çalışan Claude (ve insanlar) için. Değişiklik yapmadan önce baştan sona oku.

## Proje
- **Y**: Recep'in (GitHub: Elaziz623) kişisel uygulama rafı. Telefona kurulan bir PWA. E-posta + şifreyle giriş, her kullanıcının kendi verisi. Projenin adı Y'dir; alt uygulamaları: **Y Fit** (eski adı Cut Planı) ve **Y Takvim**.
- Depolar: `Elaziz623/y` (bu depo, herkese açık) ve `Elaziz623/y-data` (özel: köprü, yedekler, bildirimler). Eski adları `cut-plani` / `cut-plani-data`.
- Yayın adresi: https://elaziz623.github.io/y/ (GitHub Pages, `main` dalının kökünden; eski adres /cut-plani/ artık çalışmaz). `main`'e giren her şey birkaç dakika içinde herkesin telefonuna gider.
- Kullanıcı Türkçe konuşur. Arayüzdeki tüm metinler Türkçe, sade ve kısa.

## Dosyalar
| Dosya | Ne yapar |
| --- | --- |
| `index.html` | Tüm ekranların HTML'i. Ekranlar: `#splash`, `#auth`, `#verify`, `#home`, `#s-hesap`, `#cut` (içinde görünümler `#v-bugun`, `#v-kilo` (sekme adı Vücut), `#v-menu`, `#v-plan`, `#v-ayarlar`, `#v-program`), `#tk` (Y Takvim: `#v-takvim`, `#v-tkliste`, `#v-etkinlik`, `#v-tkayar`). |
| `css/app.css` | Y çekirdeğinin stilleri (giriş, ana menü, hesap, ortak bileşenler). Renkler `:root` değişkenlerinde (`--acc` mor vurgu). Açık ve koyu tema birlikte çalışmalı. |
| `js/core.js` | `APP_VERSION`, Firebase ayarı, yardımcılar (`$`, `esc`), `APPS` uygulama rafı, `SUBS` alt uygulama ekran kaydı, yönlendirme (`route`), giriş/kayıt, e-posta doğrulama, hesap silme. |
| `apps/cut-plani/cut.js` | Alt uygulama Y Fit: veri (`S`), varsayılan plan (`DEF`, `W`), antrenman, kilo, plan ve plan ayarları. |
| `apps/cut-plani/food.js` | Y Fit › Beslenme sekmesi (`#v-menu`): günlük, Yemeklerim, elle giriş, barkod (Open Food Facts), yapay zeka arayüzü. |
| `apps/cut-plani/hafta.js` | Y Fit › Beslenme › Haftalık plan (`#v-hafta`): yapay zekâ (`aiHafta`) ile 7 günlük menü ve market listesi; `S.hplan`'da 7 gün saklanır, dönemde 1 kez yeniden hazırlanabilir. Bugünkü öğünler "Bugün ne yesem?"de de çıkar. |
| `apps/cut-plani/vucut.js` | Y Fit › su (Beslenme'de, seçili gün), uyku, vücut ölçüleri ve ilerleme fotoğrafları (Vücut sekmesi, `#v-kilo`). Fotoğraflar sadece cihazda (IndexedDB). |
| `apps/cut-plani/program.js` | Y Fit › Program oluştur (`#v-program`): hareket kütüphanesi (`EXL`), hazır programlar, sorular, kural tabanlı `progBuild()` (internetsiz), yapay zeka ile düzenleme (`aiProgram`). Çıktı mevcut `workouts`/`days` biçimindedir. |
| `js/ai.js` | Yapay zeka: Firebase AI Logic modüler SDK'sını (13.4.0) ilk kullanımda yükler; `AI_MODELS` (sırayla denenir), `aiEstimate()` (yemek), `aiProgram()` (antrenman programı), `aiErrMsg()`. |
| `apps/cut-plani/cut-plani.css` | Y Fit stilleri. |
| `apps/takvim/takvim.js`, `takvim.css` | Alt uygulama Y Takvim: ay/liste/arama, etkinlikler (çok günlü, gelişmiş tekrar, "sadece bu/sonrakiler/tümü", hatırlatma, konum), resmi tatiller (TR, BA), `.ics` dışa/içe aktarma, ayarlar (`#v-tkayar`), haritadan konum seçme (Leaflet `apps/takvim/leaflet/`, OpenStreetMap döşemeleri, Nominatim arama; ücretsiz, arama sadece düğmeyle ve en fazla saniyede 1), o günün Y Fit özeti (sadece okur). |
| `js/main.js` | Başlatma: oturum dinleyicisi, service worker. |
| `sw.js` | Çevrimdışı önbellek. Dosya eklersen/çıkarırsan `SHELL` listesini ve `C` sürümünü güncelle. |
| `firestore.rules` | Firestore kurallarının kopyası. Konsola elle yüklenir. Sadece bilinen yollara yazılabilir. Testleri: `npm run test:kurallar` (`tests/kurallar/`, emülatör, Java gerekir; `npm test`'e dahil değil). |
| `tests/` | Playwright testleri ve sahte Firebase (`firebase-stub.js`). |
| `.github/workflows/kopru-zamanlayici.yml` | y-data'daki köprüyü saatte bir başlatır (GitHub cron'u özel depoda atladığı için). `kopru-bekle` ortamının 60 dk bekleme süresiyle kendini zincirler; token `Y_DATA_TOKEN` o ortamın secret'ı (sadece main). |
| `degisiklikler/` | Yayınlanmamış değişiklik notları (PR başına bir dosya). Birleştirmeden sonra `npm run surum` (`scripts/surum.js`) toplayıp sürüm verir. |

Klasör düzeni: Y çekirdeği `js/` ve `css/` altında; her alt uygulama `apps/<ad>/` altında (kod + stil). Ekranların HTML'i `index.html`'de, her alt uygulamanınki kendi yorum başlığıyla. Script'ler klasik `<script>` olarak sırayla yüklenir (core → ai → apps/cut-plani/* → apps/takvim/takvim → main); üst düzey `const/let` değişkenleri dosyalar arasında ortaktır. Modül sistemi yok, derleme adımı yok.

## Veri modeli (Firestore, proje `y623-1a1c9`)
- `users/{uid}`: `{email, created}`
- `reports/{uid}_{created/600000}`: `{uid, email, text, version, view, ua, screen, created}` — Sorun bildir formu. İstemci sadece oluşturur, okuyamaz; belge adı yüzünden kullanıcı başına 10 dakikada 1 bildirim; köprü saatlik olarak `y-data/reports/` klasörüne aktarır.
- Yedekler: `y-data` deposunda `backups/daily` (30 gün) ve `backups/monthly` (süresiz), AES-256-GCM ile şifreli; anahtar yalnızca `BACKUP_KEY` secret'ında. Geri yükleme: o depodaki **Geri yükle** workflow'u.
- Y Fit (Cut Planı) verisi (1.9.0+, biçim v2) bölünmüş durur; uygulama içinde hepsi tek `S` nesnesinde birleşir: `{t, w:[{d,kg}], sets:{tarih:{hareket:[bool]}}, kg:{hareket:sayı}, meals:{tarih:[bool]}, cfg:{...}, log, foods}`.
  - Ana belge `users/{uid}/apps/cutplan`: `{v:2, t, cfg:"<JSON>", foods:"<JSON>", kg:"<JSON>", w:{tarih:kg}, data:"<ayna>", eski?:"<geçiş öncesi JSON>", hplan?:"<JSON>"}`.
  - `hplan` (1.21+ isteğe bağlı): haftalık plan `{d:başlangıç tarihi, t, n:1|2, u?:ülke, og, fav, nt, o?:{mt,bz,dis,bt,sr,sev}, g:[[{o,n,i,kcal,p,c,f,x?}]×7], l:[{n,bs,m,g,a?}], not}`. Köprü bu alanı okumaz ve değiştirmez (merge yazar).
  - Ay belgeleri `users/{uid}/apps/cutplan/ay/{YYYY-AA}`: `{t, log:{tarih:"<JSON>"}, sets:{tarih:"<JSON>"}, meals:{tarih:"<JSON>"}, body?:{tarih:"<JSON>"}}`.
  - `body` (1.28+ isteğe bağlı): o günün su/uyku/ölçüleri `{su?:ml, uy?:saat, uk?:1–5 uyku kalitesi, bel?, gog?, kol?:cm}` (`apps/cut-plani/vucut.js`). Su hedefi `cfg.su` (ml, yoksa 2500). Köprü okumaz, merge yazdığı için silmez. Kural: ayda en fazla 31 gün.
  - İlerleme fotoğrafları Firestore'a **gitmez** (Spark'ta Storage yok): sadece cihazın IndexedDB'sinde (`y-foto`, kullanıcıya göre), yedeklenmez; hesap silinince o cihazdakiler silinir.
  - Kaydederken `cpFlat` ile parçalar çıkarılır, `cpWrites` sadece değişen parçaları `set(..., {merge:true})` ile yazar (silinen parça `FieldValue.delete()`). Böylece iki cihaz farklı günleri/parçaları değiştirirse ikisi de kalır ve hiçbir belge 1 MB sınırına yaklaşmaz.
  - `data`: 1.8.x ve öncesi uygulamalar için ayna (ayarlar, yemeklerim, kilo; günlük yok). Yeni sürüm okumaz. `v:2` yoksa belge eski biçimdedir (`data` = tüm veri): `cpJoin` ay belgeleriyle birleştirerek okur, `cpFull` ile yeniden çevrilir.
  - `eski`: ilk geçişte eski JSON'un kopyası. Bir sonraki sürümde silinebilir.
  - Hesap silme ve "Verilerimi indir" `APPS` içindeki `subs`/`read` alanlarını kullanır.
- Y Takvim: `users/{uid}/apps/takvim`: `{v:1, t, e:{<id>:"<JSON>"}, cfg?:"<JSON>"}`. Etkinlik `{n, d:"YYYY-AA-GG", s?/b?:"SS:DD" (yoksa tüm gün), de?:bitiş günü (çok günlü), yer?, ll?:[enlem, boylam] (haritadan seçilen), not?, c?:0–5 renk, h?:hatırlatma dk, r?:"g"|"h"|"a"|"y", i?:her kaç, w?:[haftanın günleri 0–6], m?:"n"|"s" (ayın N./son X günü), u?:son gün, k?:kaç kez (u ondan hesaplanır), x?:[çıkarılan günler]}`; açıklaması `apps/takvim/takvim.js` başında. `cfg`: `{ilk:0|1, tat:"TR"|"BA"|"", fit:bool}`. Her etkinlik `e` içinde ayrı alan, `merge` ile yazılır/silinir; kural en fazla 2000 etkinlik ve 5 alan. Köprü okumaz; yedekler tüm `apps/*` belgelerini zaten alır. Hatırlatmalar sadece uygulama açıkken gelir (sunucu yok); kapalıyken için `.ics` ile telefon takvimine aktarılır.
- `log`: `{tarih: [{id, n, q, kcal, p, c, f, src, t}]}` — yemek günlüğü; değerler kaydın toplamı (porsiyon çarpılmış), `c`/`f` boş olabilir, `src`: fav|man|bar|ai|menu|plan.
- `foods`: `[{id, n, d, kcal, p, c, f}]` — Yemeklerim (1 porsiyon). Yoksa `cfg.meals`'ten türetilir.
- `meals` (eski): `{tarih:[bool]}` işaretleri; okunurken günlüğe çevrilir, o güne yeni kayıt yazılınca silinir.
- `cfg`: `mode?, goalLo/goalHi, kcalLo/kcalHi, protLo/protHi, fatLo/fatHi?, carbLo/carbHi?, lossLo/lossHi, gainLo/gainHi?, days{0–6 (0=Pazar): antrenman id | ""}, times{0–6: metin}, meals[[ad, açıklama, kcal, protein]], workouts{id:{n, s, x:[[hareket, set, tekrar]]}}, saved`
  - 1.18.0+ isteğe bağlı alanlar: `mode` = `cut` (yağ verme; alan yoksa bu) | `koru` | `bulk` (kas kazanma). `fatLo/fatHi`, `carbLo/carbHi` (g/gün; yoksa hedef yok). `gainLo/gainHi` (kg/hafta, sadece `bulk`). `koru`/`bulk`'ta `lossLo/lossHi` = 0. Ayarlar formu bilinmeyen alanları korur.
- **Veri biçimini değiştirirsen** eski kayıtlar da okunabilmeli (yeni alanlar isteğe bağlı olsun). Ayrıca `Elaziz623/y-data` deposundaki köprüyü (`bridge/bridge.js`, `bridge/cutplan.js`, yedek/geri yükleme, `README.md`) ve "Haftalık Cut Planı özeti" zamanlanmış görevini güncellemek gerekebilir.

## Yeni alt uygulama eklemek
0. Klasör aç: `apps/<ad>/` (ör. `apps/okuma-listesi/`); kodu `apps/<ad>/<ad>.js`, stilleri `apps/<ad>/<ad>.css`.
1. `js/core.js` → `APPS` listesine `{id, doc, name, desc, open, color, icon}` ekle (`doc`: Firestore'daki `apps/{doc}` adı; hesap silme bunu kullanır. Alt koleksiyonlar varsa `subs:[ad]` (hesap silinirken silinir) ve `read:ref=>…` (Verilerimi indir için birleşik veri) ekle).
2. `firestore.rules`'a yeni belgelerin yazma kuralını ekle (yoksa yazma reddedilir), `tests/kurallar/`'a test ekle; Recep konsola yükler.
3. Dosyaları `index.html`'e (core ile main arasına) ve `sw.js` `SHELL` listesine ekle, `C`'yi artır.
4. Görünümlerini `#cut`/`#tk` gibi kendi `.screen`'i altında tut (görünümler `#v-<ad>`) ve kendi dosyanda `SUBS.push({screen, views, open(h), start(uid), stop(), day?(önceki, yeni)})` ile kaydol; `route()` ve oturum açma/kapama bunu kullanır.
5. Testlerini `tests/` altına yaz.

## Güvenlik — kesin kurallar
- Gizli bilgi (servis hesabı JSON'u, token, şifre) **asla** bu depoya girmez. Bu depo herkese açık.
- App Check: yapay zeka (Firebase AI Logic) için zorunlu. `js/ai.js` içindeki `APPCHECK_SITE_KEY` Fraud Defense (reCAPTCHA Enterprise) site anahtarıdır, gizli değildir; Google Cloud'da yalnızca `elaziz623.github.io` alan adına bağlı. Ücretsiz Essentials katmanı: ayda 10.000 değerlendirme, aşılınca ücret değil 429 hatası. App Check şimdilik sadece `y-ai` uygulamasında; Firestore/Auth için App Check zorunluluğu açılırsa compat SDK'ya da eklenmeli.
- `FIREBASE_CONFIG` ve içindeki `apiKey` gizli değildir; anahtar Google Cloud'da `elaziz623.github.io` ve `y623-1a1c9.firebaseapp.com` sitelerine ve Firebase API'lerine kısıtlı. Bu kısıtlamaları gevşetmeyi önerme.
- Kullanıcıdan gelen ya da veritabanından okunan her değer HTML'e `esc()` ile ya da `textContent` ile girer.
- Firebase compat SDK'sı (`index.html`) ve yapay zekâ SDK'sı (`js/ai.js` `AI_SDK`) aynı sürümde tutulur (şu an 13.4.0).
- `index.html`'deki CSP (`<meta http-equiv="Content-Security-Policy">`) sadece bu site, Firebase/Google, Open Food Facts ve OpenStreetMap (`tile.openstreetmap.org`, `nominatim.openstreetmap.org`) adreslerine izin verir. Yeni bir dış adres (kütüphane, API) eklersen CSP'ye de ekle; satır içi `<script>` ve `onclick=` kullanma (CSP engeller).
- Erişim kontrolü sunucuda, `firestore.rules`'tadır; arayüzdeki kontroller (ör. doğrulama ekranı) tek başına güvenlik sayılmaz.
- Google Cloud / Firebase konsolundaki ayarları buradan değiştiremezsin; kullanıcıya adım adım yaptır ve ekran görüntüsüyle doğrulat. Emin olmadığın konsol ayarını tahmin etme.

## Çalışma şekli
1. Her değişiklik ayrı bir dalda yapılır ve pull request ile `main`'e girer. `main`'e doğrudan push yapma.
2. Değişiklikten sonra `npm test` çalıştır; hepsi geçmeden PR açma. Yeni davranışa test ekle.
3. Arayüzü değiştirdiysen telefon boyutunda (390 px) ekran görüntüsü alıp kendin bak. `tests/smoke.spec.js` her PR'da ana ekranları 390 px'te açık/koyu temada gezer (eksik dosya, JS hatası, taşan öğe arar) ve görüntüleri CI'da `ekran-goruntuleri` olarak yükler.
4. `APP_VERSION`'a ve `CHANGELOG.md`'ye **dokunma**. Bunun yerine `degisiklikler/<dal-adı>.md` not dosyası ekle (ilk satır `tür: büyük|özellik|düzeltme`, sonra `- ` ile Türkçe satırlar; bkz. `degisiklikler/README.md`). Böylece paralel PR'lar sürüm numarasında çakışmaz. Dosya listesi değiştiyse `sw.js`'teki `C`'yi yine elle artır.
   **Sürüm verme:** PR'ın birleştiğini görünce (ve `degisiklikler/` içinde not varsa) güncel `main`'den yeni bir dal aç, `npm run surum` çalıştır (sürümü artırır, CHANGELOG'a yazar, notları siler), "Sürüm x.y.z" başlıklı PR aç. Recep onu da birleştirir. Başka bir sürüm PR'ı zaten açıksa yenisini açma; o birleşince kalan notlar için aç. (main koruması GitHub Actions'ın main'e yazmasına izin vermiyor; bu yüzden otomatik değil.)
5. PR açıklamasında: ne değişti, neden, nasıl test edildi, kullanıcının yapması gereken bir şey var mı.
6. Büyük ya da geri dönüşü zor değişikliklerden önce (veri biçimi, giriş sistemi) kullanıcıya sor ve yedek dal aç.

## Komutlar
```
npm install                       # ilk kez
npx playwright install chromium   # ilk kez, test tarayıcısı
npm test                          # tüm testler
python3 -m http.server 4173       # elle denemek için: http://127.0.0.1:4173
```
Not: API anahtarı sadece yayın sitelerine kısıtlı olduğu için yerelde (127.0.0.1) gerçek Firebase'e giriş çalışmaz. Yerelde davranışı testlerle (sahte Firebase) doğrula; gerçek ortamda son kontrolü kullanıcı telefonda yapar.

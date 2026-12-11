# Değişiklik listesi

Bu dosyayı elle düzenleme: PR'lar `degisiklikler/` klasörüne not ekler; birleştirmeden sonra `npm run surum` ile açılan "Sürüm x.y.z" PR'ı `APP_VERSION`'ı artırıp buraya yazar.
Sürüm numarası: `büyük.orta.küçük` — büyük: veriyi ya da girişi etkileyen köklü değişiklik, orta: yeni özellik, küçük: düzeltme.

## 1.28.0 — 2026-12-11
- Y Fit › Beslenme: günlük su takibi (bardak bardak, hedef seçilebilir).
- Y Fit › Kilo sekmesinin adı artık "Vücut": uyku (saat ve kalite, 7 günlük özet), vücut ölçüleri (bel, göğüs, kol; ilk ölçüme göre değişim) ve haftalık ilerleme fotoğrafı (önden/yandan, ilk ve son haftayı karşılaştırma).
- İlerleme fotoğrafları sadece telefonda saklanır; yedeklenmez, başka cihazda görünmez. Fotoğrafa dokunup indirebilirsin.

## 1.27.1 — 2026-12-11
- Y Takvim'den Y Fit'e geçip eski bir günün kilosuna/yemeğine bakınca, Y Fit sonra bugüne döner; ertesi gün girilen kilo ya da yemek artık yanlışlıkla o eski güne yazılmaz.
- Daha hızlı: set işaretlemek ya da yemek eklemek ekranı 4–5 kez yerine 1 kez çiziyor; takvim sadece açıkken çiziliyor. Yazılan kg değeri arkadan gelen kayıt onayıyla silinmiyor.
- Takvim hatırlatma bildirimine dokununca Y takvimde açılıyor (önceden hiçbir şey olmuyordu).
- Y Fit'teyken çıkan takvim hatırlatması artık alt menüyü kapatmıyor, ekranın üstünde çıkıyor.
- Hesap silme yarıda kalırsa (internet koptu) uygulamalar boş kalmıyor, verini yeniden gösteriyor.

## 1.27.0 — 2026-12-11
- Y Takvim: konum artık haritadan seçilebiliyor (OpenStreetMap): yer/adres arama, haritaya dokunarak seçme, "Konumum". Seçilen nokta etkinliğe kaydedilir; "Yol tarifi" tam o noktayı açar ve telefon takvimine aktarırken de gider.
- Tekrardaki "Bitiş" seçeneğinin adı "Tekrar ne zaman bitsin?" oldu (üstteki etkinlik bitişiyle karışmasın diye).
- Haftalık tekrarda başlangıç günü işaretli görünüyor.

## 1.26.2 — 2026-12-11
- Güvenlik (Firestore kuralları): Y Fit ay belgeleri artık sadece 2020'den gelecek yıla kadar yazılabiliyor ve bir ay belgesinde en fazla 31 gün olabiliyor. Önceden tek bir hesap 2099'a kadar yüzlerce boş ay belgesiyle ücretsiz depolama kotasını doldurabiliyordu.

## 1.26.1 — 2026-12-11
- Y Takvim: Google/Apple takviminden aktarılan .ics dosyasında tekrarın tek bir günü değiştirilmişse tüm seri siliniyordu; artık seri kalır, değişen gün ayrı etkinlik olur, iptal edilen gün atlanır.
- Y Takvim: .ics'teki geçersiz tarihler (ör. 31 Şubat) artık alınmıyor.
- Y Takvim: takvim 1 MB veri sınırına yaklaşınca içe aktarma ve yeni etkinlik durur ve nedenini söyler (önceden "aktarıldı" deyip sessizce kaydetmiyordu).
- Kaydettikten sonra telefonun geri tuşu formu (etkinlik, plan ayarları, hedef) yeniden açmıyor; listeden açılan etkinlik kaydedilince listeye dönülüyor.
- Sunucu bir kaydı reddederse "Kaydedilemedi" uyarısı hemen kaybolmuyor, bir sonraki başarılı kayda kadar kalıyor (Y Fit ve Y Takvim).
- Güvenlik: Y başka bir sitenin içinde (iframe) açılırsa gösterilmiyor (tıklama tuzağına karşı).

## 1.26.0 — 2026-12-11
- Y Takvim: ay hücrelerinde etkinlik başlıkları, kaydırarak ay değiştirme, seçili güne tekrar dokununca yeni etkinlik.
- Liste görünümü (önümüzdeki 4 ay) ve arama (başlık, konum, not).
- Etkinliklerde tüm gün / saatli, çok günlü etkinlik, konum (haritada aç), kopyalama.
- Gelişmiş tekrar: her N gün/hafta/ay/yıl, haftanın seçili günleri, ayın N. ya da son X günü, belli bir tarihte ya da belli sayıda bitiş.
- Tekrarlanan etkinliği düzenlerken ve silerken "Sadece bu / Bu ve sonrakiler / Tümü" seçimi.
- Hatırlatma (Y açıkken bildirim) ve "Telefon takvimine ekle" (.ics, hatırlatma dahil).
- Takvim ayarları: haftanın ilk günü, resmi tatiller (Türkiye, Bosna-Hersek), Y Fit bilgilerini gizleme, tüm etkinlikleri .ics olarak dışa/içe aktarma.

## 1.25.0 — 2026-12-10
- Yeni alt uygulama: Y Takvim. Ay görünümü, etkinlik ekleme/düzenleme/silme (saat, tekrar, renk, not), tekrarlanan etkinlikte tek günü silme.
- Takvimde o günün Y Fit özeti: yapılan antrenman, planlı antrenman, kilo ve beslenme; dokununca Y Fit'te o gün açılır.

## 1.24.0 — 2026-12-10
- Haftalık plan: yaşam koşulları soruluyor: mutfak (tam / sadece mikrodalga-su ısıtıcısı / yok), buzdolabı, dışarıda yenen öğünler (yemekhane, kantin), bütçe, hazırlık süresi, yenmeyenler ve alerjiler. Plan ve market listesi bunlara uyuyor; mutfak yoksa pişirme gerektiren ürün önerilmiyor, dışarıda yenen öğünlerin malzemeleri listeye girmiyor. Cevaplar saklanıyor, bir dahaki sefere hazır geliyor.
- Haftalık plan: "Ekle / Bugüne ekle" karışıklığı giderildi. Öğünler yalnızca kendi gününde "Günlüğe ekle" ile günlüğe yazılıyor.

## 1.23.0 — 2026-12-10
- Antrenman: bugünün bir setini işaretleyince ekranın altında dinlenme sayacı başlıyor. "+30 sn" ile uzatılıyor, "Geç" ile kapanıyor; süre bitince telefon titriyor.
- Süre Planımı ayarla › Antrenmanlar'dan seçiliyor (1–3 dk) ya da sayaç kapatılabiliyor. Varsayılan 1,5 dk.

## 1.22.1 — 2026-12-10
- Haftalık plan: "Yemeklerimden de kullan" seçeneğinin adı daha açık oldu ("Yemeklerimden uygun olanları plana kat").

## 1.22.0 — 2026-12-10
- Haftalık plan: alışveriş yapılan ülke seçilebiliyor (Bosna-Hersek, Türkiye, Almanya, Avusturya, Hollanda, Fransa, Birleşik Krallık, ABD ya da başka bir ülke yazılabilir). Varsayılan, telefonun saat diliminden tahmin ediliyor.
- Ürünler ve market listesi seçilen ülkenin marketlerine göre hazırlanıyor; listede ürünlerin o ülkenin dilindeki adı yazıyor.

## 1.21.1 — 2026-12-10
- Kilo grafiği: kas kazanma hedefinde hedef bandı artık görünüyor (hedef, tartıların üstünde kaldığında grafiğin dışına çıkıyordu).
- Kilomu koru hedefinde, hedefin altındaysan "Hedefe" kutusu alt sınırı yazıyor.
- Beslenme › Seçim kuralları ve antrenman notu hedef türüne göre değişiyor: kas kazanırken "yarım porsiyon" gibi yağ vermeye özgü öğütler çıkmıyor.
- "Bugün ne yesem?" karbonhidrat ve yağ için üst sınıra kalanı açıkça "en çok" diye yazıyor.
- Başka bir günün dinlenme kartında "Bugün dinlen" yerine "Dinlenme günü" yazıyor; gün kutularındaki uzun antrenman adları taşmıyor.
- "Haftalık plan" ve "Beslenmeye dön" bağlantıları mavi değil, uygulamanın renginde.
- Çıkışta hedef yardımcısının bu cihazda hatırladığı yaş, boy ve kilo da siliniyor.

## 1.21.0 — 2026-12-10
- Beslenme › Haftalık plan: yapay zekâ hedeflerine (kalori, protein, varsa yağ/karbonhidrat, hedef türü) göre 7 günlük menü ve market listesi hazırlıyor. Ürünler Bosna marketlerinde bulunanlardan seçiliyor, listede Boşnakça adları da yazıyor.
- Plan 7 gün saklanıyor ve tekrar gösteriliyor (ücretsiz kota için); bu sürede 1 kez yeniden hazırlanabiliyor. Misafirler kullanamıyor.
- Plandaki öğün tek dokunuşla günlüğe ekleniyor; "Bugün ne yesem?" de planın bugünkü öğünlerini gösteriyor. Market listesi işaretlenip paylaşılabiliyor.

## 1.20.0 — 2026-12-10
- Beslenme: "Bugün ne yesem?" butonu. Günün kalan kalori, protein (ve varsa yağ/karbonhidrat) hedefine göre Yemeklerim'den uygun yemeği ve porsiyonu önerir; tek dokunuşla eklenir. Yapay zekâ kullanmaz, internetsiz çalışır.

## 1.19.0 — 2026-12-10
- Beslenme: yağ ve karbonhidrat hedefi varsa kalori ve protein gibi ilerleme çubuğu gösterilir (kalan, hedef aralığında ya da hedefin üstünde).
- Hedef yoksa "Yağ ve karbonhidrat hedefi ekle" bağlantısı Hedeflerimi hesapla'yı açar. Yağ/karbonhidrat bilgisi olmayan kayıt sayısı belirtilir.

## 1.18.0 — 2026-12-10
- Hedef türü: yağ vermek, kilomu korumak ya da kas kazanmak. Planımı ayarla'dan ve Hedeflerimi hesapla'dan seçilir.
- Kas kazanmada haftalık kilo artışı hedefi; Plan ekranı, ayarlama kuralları ve "Hedefe kalan" kas kazanmaya ya da korumaya göre değişir.
- Yağ ve karbonhidrat hedefleri (isteğe bağlı): Hedeflerimi hesapla önerir, Planımı ayarla'dan değiştirilir, Beslenme ekranında "yenen / hedef" görünür.

## 1.17.0 — 2026-12-10
- Planımı ayarla › Hedefler: "Hedeflerimi hesapla" yardımcısı. Cinsiyet, yaş, boy, kilo, hareket düzeyi, hedef (yağ verme, koruma, kas kazanma) ve hızı sorar; kalori, protein, hedef kilo ve haftalık kayıp önerir. Öneriler düzenlenip kaydedilir, geri alınabilir.
- Hesap internetsiz çalışır (Mifflin-St Jeor), yapay zekâ kullanmaz. Çok düşük kalori ve aşırı hızlı kilo kaybına karşı güvenli sınır ve uyarılar var.
- Yaş, boy ve cinsiyet buluta yazılmaz; sadece cihazda hatırlanır.
- Koruma ya da kas kazanma hedefinde Plan ekranı "kilo kaybı" göstermez.

## 1.16.0 — 2026-12-10
- "Uygulamayı yükle" düğmesi: Android/Chrome'da tek dokunuşla kurulum, iPhone'da "Paylaş → Ana Ekrana Ekle" adımları. Uygulama zaten kuruluysa görünmez.
- Hesap ekranında "Paylaş" kartı: siteyi açan QR kod ve bağlantıyı paylaş düğmesi.

## 1.15.0 — 2026-12-10
- Hesap açmadan kullanmak için giriş ekranına "Hesapsız devam et" eklendi (misafir girişi).
- Misafir, Hesap ekranından e-posta ve şifreyle hesap oluşturabilir; kayıtları korunur.
- Misafir oturumu kapatılırsa veriler silinir; kapatmadan önce uyarı gösterilir.
- Yapay zeka ve Sorun bildir yalnızca hesabı olanlara açık.

## 1.14.1 — 2026-12-09
- Cut Planı uygulamasının adı "Y Fit" oldu (veriler aynen duruyor).

## 1.14.0 — 2026-12-09
- Barkod: ürün hesaplandıktan sonra "Yemeklerime kaydet" butonu; günlüğe eklemeden Yemeklerim'e kaydeder, barkod bir dahakine tanınır.

## 1.13.3 — 2026-12-09
- Güvenlik: yeni hesaplarda şifre en az 8 karakter (eski hesaplar aynı şifreyle girmeye devam eder).

## 1.13.2 — 2026-12-09
- Güvenlik: çıkış yapınca telefondaki veri kopyası siliniyor; internet yokken gönderilmemiş değişiklik varsa önce uyarıyor.
- Güvenlik: içerik güvenlik politikası (CSP) eklendi; uygulama sadece kendi sitesinden ve Firebase/Google, Open Food Facts adreslerinden kod çalıştırıp bağlanabiliyor.
- Zayıf internette uygulama telefondaki kopyadan daha hızlı açılıyor.
- Güvenlik: Firebase kütüphanesi 10.12.2 sürümünden 13.4.0 sürümüne güncellendi.
- Güvenlik: Firestore kuralları sadece uygulamanın kullandığı belgelere yazmaya izin veriyor; sorun bildir kullanıcı başına 10 dakikada bir.

## 1.13.1 — 2026-12-09
- Yapay zeka ve etiket fotoğrafında iki düğme: "Fotoğraf çek" kamerayı açar, "Galeriden seç" kayıtlı fotoğrafı seçtirir.

## 1.13.0 — 2026-12-09
- Barkod: ürün veritabanında yoksa paketin besin tablosunun fotoğrafı çekilir, yapay zeka 100 g/ml değerlerini okur (Boşnakça, İngilizce, Almanca vb. etiketler). Değerler eklemeden önce düzeltilebilir.
- Barkod: etiketten ya da elle girilen ürün barkoduyla Yemeklerim'e kaydedilir; aynı barkod bir dahakine veritabanına sorulmadan, internetsiz de tanınır.
- Veritabanına ulaşılamazsa da etiket fotoğrafı ve elle giriş seçenekleri çıkar.

## 1.12.0 — 2026-12-09
- Yeni "Program oluştur" ekranı: 7 hazır program ya da 6 kısa soruyla (hedef, seviye, gün sayısı, ekipman, süre, ağrı/sakatlık) sana özel antrenman programı. İnternetsiz hazırlanır; istersen yapay zekaya not yazıp düzenletebilirsin. Kaydedince "Geri al" çıkar.
- Plan sekmesinden, Planımı ayarla ekranından ve örnek plan uyarısından açılır.
- Planımı ayarla sadeleşti: antrenmanlar kapalı kart (ad, hareket sayısı, günler), dokununca açılır; set sayısı için −/+ düğmeleri; hareket adı ve tekrar yazarken hazır öneriler.

## 1.11.0 — 2026-12-09
- Zayıf internette (ör. spor salonu) uygulama 3 saniye içinde telefondaki kopyadan açılıyor.
- İnternet gidince başlıkta kırmızı "Çevrimdışı" yazıyor; bağlantı gelince kalkıyor.
- Günlükteki bir yemeğe dokununca porsiyonu değiştirilebiliyor, kalori ve protein buna göre hesaplanıyor.
- Kilo listesinde "Tüm tartıları göster" ile bütün geçmiş görülebiliyor.
- Ayarlarda hareketin adı değişince eski kg ve set geçmişi yeni ada taşınıyor.

## 1.10.2 — 2026-12-09
- Uygulama gece açık kalırsa sabah girilen kilo artık dünün değil bugünün tarihine kaydediliyor.
- Antrenmanda kg yazıp hemen set butonuna basınca set artık işaretleniyor.
- kg yazarken kayıt tamamlanınca ya da başka cihazdan veri gelince yazılan değer silinmiyor.
- Kilo 40–200 kg dışında ya da sayı değilse mesaj gösteriliyor.
- Günlükten yemek ya da tartı silince birkaç saniye "Geri al" çıkıyor.
- Ayarlarda bütün antrenmanlar silinirse örnek antrenmanlar geri gelmiyor.
- Çok uzun antrenman ve hareket adları ekranı taşırmıyor.
- Veri yüklenirken ekran dokunuşa kapalı; yüklenmeden yapılan değişiklik kaybolmuyor.
- Yapay zekâya fotoğraf eklerken galeriden de seçilebiliyor.

## 1.10.1 — 2026-12-09
- Geliştirme: değişiklik notları ayrı dosyalarda tutuluyor, sürüm numarası birleştirmeden sonra veriliyor; aynı anda açılan değişiklikler birbirini bozmaz. Görünüm değişmedi.
- Geliştirme: her değişiklikte uygulama telefonda açık ve koyu temada otomatik geziliyor; eksik dosya ve taşan öğeler yakalanıyor. Görünüm değişmedi.

## 1.10.0 — 2026-12-09
- Kilo sekmesinde tarih seçici: geçmiş bir güne de tartı girilebiliyor (ileri tarih seçilemez, o günde kayıt varsa üzerine yazılır).

## 1.9.0 — 2026-12-09
- Cut Planı verisi bölündü: ayarlar, yemeklerim ve kilo ana belgede; yemek günlüğü ve setler her ay için ayrı belgede. Tek belgenin 1 MB sınırına dolması engellendi.
- Kaydederken sadece değişen parça yazılıyor: iki cihazdan (ya da köprüden) aynı anda farklı şeyler kaydedilirse ikisi de kalıyor.
- Eski veriler ilk açılışta kendiliğinden yeni biçime çevrilir; eski kopya bir sürüm boyunca saklanır. Hesap silme ve "Verilerimi indir" ay belgelerini de kapsar.

## 1.8.1 — 2026-12-09
- Düzeltme: Uygulama gece yarısını geçerek açık kalınca Bugün sekmesindeki gün ve Beslenme'deki tarih artık yeni güne geçiyor (elle seçilen gün korunur).

## 1.8.0 — 2026-12-08
- Proje adı **Y**: Cut Planı artık Y'nin alt uygulaması olarak `apps/cut-plani/` klasöründe (kod + stil); Y çekirdeği `js/` ve `css/` altında. Görünüm ve veriler değişmedi.
- Depolar `y` ve `y-data` olarak yeniden adlandırıldı; yeni adres https://elaziz623.github.io/y/ (eski /cut-plani/ adresinden kurulmuş uygulama kaldırılıp yeniden kurulmalı).

## 1.7.2 — 2026-12-08
- Yapay zeka istekleri Firebase App Check (Fraud Defense / reCAPTCHA Enterprise) ile doğrulanıyor; "App Check token is invalid" hatası giderildi.

## 1.7.1 — 2026-12-08
- Yapay zeka hata mesajları netleşti ve teknik ayrıntı gösteriliyor; model bulunamazsa sıradaki model deneniyor.

## 1.7.0 — 2026-12-08
- Menü sekmesi **Beslenme** oldu: gün gün yemek günlüğü, kalan kalori ve protein, karbonhidrat/yağ, son 7 gün grafiği, önceki günlere kayıt.
- Ekleme yolları: **Yemeklerim** (kayıtlı yemekler, porsiyon seçerek), **Elle gir**, **Barkod** (kamera ya da numara, Open Food Facts), **Yapay zeka** (yazı ya da fotoğraftan tahmin, Firebase AI Logic + Gemini).
- Eski menü öğünleri "Yemeklerim" listesine, eski işaretler günlüğe otomatik taşınır.
- Plan ayarlarındaki menü düzenleme kaldırıldı (yerine Beslenme sekmesi).

## 1.6.0 — 2026-12-08
- Hesap sayfası: **Verilerimi indir** (tüm kayıtlar tek JSON dosyası).
- Hesap sayfası: **Sorun bildir** (sürüm, telefon, son ekran ve e-posta otomatik eklenir). Firestore kuralları güncellenmeli (`firestore.rules`).
- Sunucu tarafı (cut-plani-data): şifreli günlük yedek (30 gün) + her ayın son yedeği süresiz; bildirimler `reports/` klasörüne aktarılıyor.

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

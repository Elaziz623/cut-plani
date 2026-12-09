# Yayınlanmamış değişiklikler

Her PR, `APP_VERSION`'a ve `CHANGELOG.md`'ye **dokunmaz**; bunun yerine bu klasöre kendi not dosyasını ekler.
Dosya adı dalın adından türesin (ör. `kilo-tarih-secici.md`), böylece paralel PR'lar aynı dosyaya yazmaz.

```
tür: özellik
- Kilo sekmesinde tarih seçici: geçmiş bir güne de tartı girilebiliyor.
```

`tür`: `büyük` (veriyi ya da girişi etkileyen köklü değişiklik), `özellik` (yeni özellik) ya da `düzeltme`.

PR `main`'e birleşince, onu açan Claude güncel `main`'den yeni bir dal açıp `npm run surum` çalıştırır: bekleyen notlar toplanır,
sürüm en büyük türe göre artar (büyük → 2.0.0, özellik → 1.11.0, düzeltme → 1.10.1), `CHANGELOG.md`'ye yazılır, notlar silinir.
Bu değişiklik "Sürüm x.y.z" PR'ı olarak açılır ve Recep birleştirir. Aynı anda tek sürüm PR'ı açık olur.

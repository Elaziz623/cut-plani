# Yayınlanmamış değişiklikler

Her PR, `APP_VERSION`'a ve `CHANGELOG.md`'ye **dokunmaz**; bunun yerine bu klasöre kendi not dosyasını ekler.
Dosya adı dalın adından türesin (ör. `kilo-tarih-secici.md`), böylece paralel PR'lar aynı dosyaya yazmaz.

```
tür: özellik
- Kilo sekmesinde tarih seçici: geçmiş bir güne de tartı girilebiliyor.
```

`tür`: `büyük` (veriyi ya da girişi etkileyen köklü değişiklik), `özellik` (yeni özellik) ya da `düzeltme`.

PR `main`'e birleşince **Sürüm ver** işi (`.github/workflows/surum.yml`) bekleyen notları toplar, sürümü en büyük türe göre artırır
(büyük → 2.0.0, özellik → 1.11.0, düzeltme → 1.10.1), `CHANGELOG.md`'ye yazar, notları siler, bu commit'i `surum/x.y.z` dalında testten geçirir ve sonra `main`'e alır.

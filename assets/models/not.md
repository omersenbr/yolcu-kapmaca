# İsteğe bağlı 3D modeller (.glb)

3D görünüm (Profil → Görünüm → “3D (Deneme)”) bu klasörde şu adları arar. Dosya yoksa (şu anki durum) 2.5D çizimden kurulan model kullanılır; kural, modelin o çizime bire bire yakın olmasıdır.

| Dosya | Yerine geçtiği | Oyundaki boy (uzun kenar) |
|---|---|---|
| `kiz_kulesi.glb` | Kız Kulesi (adacığıyla) | 3,4 kare |
| `apartman_1.glb` | bütün apartmanlar | 0,92 arsa |
| `kiremit_1.glb` | bütün kiremit çatılı evler | 0,92 arsa |
| `taxi1.glb` | oyuncu ve diğer taksiler | 1,12 kare |

- Yön: yukarı **+Y**, ön yüz **+Z** (glTF kuralı). Konum ve ölçek önemsiz: taban yere, uzun kenar tablodaki boya getirilir.
- Doku `map` (base color) olarak gömülü olsun; metal, parlaklık ve normal haritaları yok sayılır, yüzeyler üç bantlı karikatür gölgesi ve mürekkep dış hat alır.
- Sıkıştırma (Draco, Meshopt, KTX2) kullanma: yükleyici açmaz, çizimden kurulan model kalır.
- Üçgen sayısı: apartman ve ev en çok ~1.500 (ekranda yüzlercesi olur), taksi ~3.000, Kız Kulesi ~15.000. Doku en çok 1024 piksel.
- Yeni dosyadan sonra geliştirme sunucusunu yeniden başlat ya da `npm run build` çalıştır.

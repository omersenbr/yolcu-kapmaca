# Mimari

Vite + TypeScript, render düz canvas (prototipteki gibi). Davranışlar `prototip/yolcu-kapmaca.html` ile birebir; kod modüllere bölündü.

## Çalıştırma
```
npm install
npm run dev        # http://localhost:5173 (yerel ağdan telefonla da açılır)
npm run build      # dist/ (tip denetimi + paket)
npm test           # dev sunucusu açıkken: duman testi + sahne testi (Playwright)
npm run test:derinlik  # günün kararı, trafik, yetenek, mikro olay, bakım, itibar (npm test içinde de koşar)
npm run test:yasayan   # müdavim hikâyesi, yorum yanıtı, kilitler, geri tuşu, reklam, taşınabilir kayıt (npm test içinde de koşar)
npm run test:parity  # prototiple kare kare eşitlik (tohumlu rastgelelik + sanal saat)
npm run test:perf    # kare süresi ölçümü; --proto ile prototip, --cpu 4 ile telefon benzetimi, --profile ile sıcak noktalar
python3 scripts/build_atlas.py  # araç atlası (assets/atlas/cars.webp) ve manifest’teki atlas koordinatları
```

## Yükleme sırası (`src/main.ts`)
1. `data/harita.json`, `data/dialoglar.json`, `assets/manifest.json` çalışma anında `fetch` edilir.
2. `initGrid` (yol ağı, semtler, duraklar, radarlar), `initPathfinding` (A* dizileri).
3. Manifest’teki bütün görseller önceden yüklenir (yükleme çubuğu).
4. `initPainter`, `initHud`, `initMenu`, `initInput`, sonra oyun döngüsü.

Base64 gömme yok; görseller Vite ile ayrı dosya olarak paketlenir (`import.meta.glob`).

## Modüller (`src/`)
| Klasör | İçerik |
| --- | --- |
| `sim/` | **Saf oyun mantığı, ekrana hiç dokunmaz** (DOM tipleri olmadan derlenir; Node’da `npm run sim` ile koşar). `grid` (ızgara, yol ağı, semt, durak bölgeleri, radarlar), `state` (G, zorluk, Tag seviyesi, saat/talep), `game` (yeni gün, alma/indirme, ücret, kontrol noktası, nitro, sinematik), `movement`, `pathfinding` (A*), `ai`, `passengers`, `events`, `update`, `entities`, `content` (DLG, harita, manifest), `bus` (simülasyon → dış dünya olayları), `util`, `types`, `storage` Faz 3: `karar` (günün kararı), `trafik` (kilit trafik), `yetenek` (rol yeteneği), `mikro` (teslim sonrası olaylar), `bakim` (kir, hasar), `itibar` (semt itibarı). |
| `core/` | tarayıcıya özgü: `assets` (görsel kaydı), `dom` |
| `map/` | `painter`: parçalı harita önbelleği, sprite yerleşimi, simge yapılar, mini harita tabanı |
| `dialog/` | `comic` (panel, balon, süreli cevaplar), `engine` (sorgu motoru), `portraits`, `tagScenes`, `taxiScenes`, `ads` |
| `fight/` | VUR mini oyunu + çark |
| `render/` | `view` (canvas, TS, kamera), `render`, `cars`, `people`, `yolfx` (kilit trafik, tarama, gizli mod, kir ve duman) |
| `ui/` | `bindings` (sim olaylarını arayüze bağlar), `hud`, `menu`, `endscreen`, `leaderboard`, `pageflip` |
| `input/` | dokunma ve klavye |
| `audio/` | ses için iskelet |

`tools/headless.ts`: simülasyonu tarayıcısız koşturan betik (ileride oyun sunucusunun çekirdeği).

### Simülasyon ile arayüz arasındaki sınır
- `sim/`, `sim/` dışından hiçbir şey import etmez. Kullanıcıya bir şey gösterilecekse `bus` üzerinden söyler: `toast`, `hud`, `frame`, `flash`, `radio`, `scene`, `end`.
- Sahneler (sorgu, dövüş) simülasyonda yalnızca ad ve argümanla anılır (`cinematic(x, y, süre, 'pickupDialog', yolcu)`). Arayüz bu adı diyalog fonksiyonuna bağlar. Sunucuda bu ad oyuncuya gönderilecek bir etkileşim olacak.
- Sinematik odağı (`G.focus`) kare koordinatında tutulur; piksele çizim tarafı çevirir.
- Diyaloglar hâlâ simülasyon durumunu doğrudan değiştiriyor (para, yolcu bindirme). Çok oyunculu aşamada bunlar sunucuya “cevap” olarak gidecek.

## Prototipten bilinçli farklar
- Görseller oyun başlamadan önce yüklendiği için prototipteki “görsel yüklenene kadar” yedek çizimler (düz çatı, basit stadyum/cami/köprü) kaldırıldı.
- Stil kuralı gereği emojiler kaldırıldı (telsiz etiketi `ui/i_radio` simgesiyle, sıralama başlıkları düz yazı).
- Yolcu cinsiyet tablosu koddan `assets/manifest.json`’a taşındı (zaten oradaydı).
- Yükleme ekranı eklendi.

## Performans (3. adım)
- **Harita:** 8×8 karelik parçalar halinde önbelleğe çizilir. Bir karede ~6 ms’lik parça çizim bütçesi var; boş kalan karelerde görüş alanının bir halka dışındaki parça önceden çizilir. Önbellek sınırı görüş alanına göre hesaplanır. Eskiden sabit 28 adet 16×16 parça tutuluyordu, bu DPR 2’de ~170 MB ediyordu; şimdi ~40 MB.
- **Görünmeyen nesneler çizilmez:** araçlar, yolcular, radarlar ve sivil çevirmeler görüş alanı dışında atlanır.
- **Güncelleme:** “bu Tag’i kim kovalıyor” sorusu karede bir kez kurulan eşlemeyle cevaplanır. Eskiden her Tag için bütün araç listesi taranıyordu (~130 bin karşılaştırma/kare).
- **Donmuş kare:** JPEG kodlaması `toBlob` ile arka planda yapılır, panel açılırken ana iş parçacığı kilitlenmez.
- **Görseller:** zaten kayıplı WebP; yeniden sıkıştırmak yalnızca ~%1 kazandırıyor. Her karede çizilen araçlar tek kayıpsız atlasta (`assets/atlas/cars.webp`, 251 KB; tekil dosyalarla piksel eşitliği için kayıpsız), yolcu figürleri ve ev/ağaç parçaları zaten 4×4 atlas.

Ölçüm (`tests/perf.mjs`, GPU’suz Chromium, 450 kare, taksici, aynı tohum):

| | ortalama | p95 | en kötü |
| --- | --- | --- | --- |
| Prototip | 13,1 ms | 19,6 ms | 55,4 ms |
| Yeni | 11,0 ms | 18,0 ms | 27,2 ms |

Bu sürelerin çoğu piksel boyama (raster); GPU’lu telefonda çok daha ucuzdur. JavaScript tarafı (güncelleme + çizim komutları) kare başına 1–2 ms.

## Telefonda test (4. adım)
- **Yerel ağ:** bilgisayarda `npm run dev`, telefonda terminalde yazan `Network:` adresi (aynı Wi-Fi).
- **GitHub Pages:** `.github/workflows/pages.yml`, `main`’e her gönderimde derleyip yayınlar. Bir kez Settings → Pages → Source: “GitHub Actions” seçilmeli. Adres: `https://<kullanıcı>.github.io/yolcu-kapmaca/`. Derleme göreli yollarla (`base: './'`) yapıldığı için alt dizinde çalışır.

Eşitlik notu: performans değişikliklerinden sonra oyun durumu prototiple her karede hâlâ birebir aynı. Görüntüde ekranın ~%0,2’si kadar, gözle görülmeyen fark kalıyor: araç kenarlarında atlas örneklemesi ve 8 karelik parça birleşim çizgilerinde ≤8/255 yoğunluk farkı.

## 3D görünüm (varsayılan)

`main.ts` → `ucHazir()` görünüm `3d` ise `src/render/three.ts`’i indirir, tuvalleri değiştirir ve `renderThree(t, dt)` çağırır. Kare sırası: kamera → zemin parçaları (kare başına ~6 ms sınırıyla dokuya çevrilir, ana bellekteki tuval bırakılır) → yapılar (görünen parçalar ya da saydamlaşan bina değişince kümeler yeniden dizilir) → araçlar, gölgeler, farlar → yolcular (`THREE.Sprite`, bina arkasında pembe siluet) → rota şeridi → yer çıkartması (kilit trafik, dalga, dönüş oku gibi yere yapışan 2D çizimler tek dokuda) → WebGL çizimi → üst tuval (yazılar, balonlar, hava).

Dünya ölçüsü: 1 kare = 1 birim, X = sütun, Z = satır, kare ortası tam sayı. Örtme: önemli noktadan (oyuncu, varış, yakın yolcu, yolun başı) kameraya giden doğru binanın kutusunu keserse bina 0,3 opaklığa iner (noktalı eleme, sıralama gerektirmez). `window.__yk.uc()` çizim çağrısı, üçgen, doku ve kare başına işlemci süresini verir.

Kamera sabit ve paraleldir (`OrthographicCamera`, 45°, 35,26°: çizimlerin gerçek izometrik açısı); dönmez, açı ayarı yoktur. Modeller çizimden kurulur (`uc/resim.ts` → `Yapici.cephe`): çizim ince bir ağa bölünür, ağın her köşesi ekranda çizimdeki pikselinin tam yerindedir, ölçülen kütlelerden (`EV`, `SIMGELER`, `KASA`) yalnız **derinlik** alınır (`onde`: en öndeki yüz, `kenarda`: en yakın kütle kenarı). Bu yüzden model çizimden sapamaz; kütleler yalnız neyin önde neyin arkada kaldığını ve gölgeyi belirler. `camlar` gece yanan pencereleri ekler. Denetimi `npm run test:model3d`: 188 modeli oyunun kamerasıyla çizip kaynağıyla karşılaştırır (sınır %3; `node tests/model3d.mjs <süzgeç> <resim.png>` farkı resim olarak yazar). Yeni çizim ya da ölçü değişince çalıştırılır.

Akıcılık (`three.ts`): görseller `createImageBitmap` ile ana iş parçacığı dışında açılır (`malzeme.ts` → `cozuldu`), model kurma kare bütçesine (`butce`, 4 ms; karede en az bir model) ve doku yükleme karede bire bağlıdır, araç ve evler oyunun başında, simge yapılar yaklaşırken ısıtılır (`isit`). Yer çıkartması (768 px doku) her karede değil saniyede 10–20 kez yenilenir. Çizim dokuları `NoColorSpace` ile yüklenir, renk gölgelendiricide açılır: yoksa küçülünce ince mürekkep çizgileri solar.

Dokular: `scripts/buyut_hd.py` çizimleri iki kat (evleri 1,5, eski küçük binaları 2,4 kat) büyütüp `assets/hd/` altına yazar, `scripts/ayir_arsa.py` ardından bahçe ve tezgâhın ayakta duran nesnelerini zeminden ayırır (`_nesne`, `_yer`; yerler `data/arsa3d.json`). Maske ve ölçüler hep küçük çizimdedir, yalnız doku büyüktür. Büyüğü inmemiş model küçük çizimle kurulur, inince `buyukleriTak()` değiştirir ve küçük dokuyu ekran kartından bırakır.

Hacim (`uc/hacim.ts` → `kabart`): dış hatta uzaklıktan yuvarlak kesit çıkar, kalınlık çizimin bakış doğrultusunda eklenir; bu yüzden varsayılan açıda görüntü değişmez. Ön yüz çizimin kendi saydamlığıyla kesilir, arkası ve kenar boşluğu iç kabukla kapanır. Köşe yönü (`normal`) olan parçalar `resimMal` içinde iki kademeli gölge alır. Gölge `golgeMal` + `golgeIz` ile modelin seyrek ağının yere yatırılmış hâlidir. `dizinle` aynı köşeleri birleştirir. Yolcular `insan.ts` → `insanModel`; karede en çok iki figür kurulur, uzun süre görünmeyen bırakılır.

Çözünürlük: `olcekAyar()` 60 karelik ortanca süreye bakar; 24 ms’yi aşarsa `uc.enAzOlcek`’e kadar iner, inmek işe yaramıyorsa (ekran 30 kare/sn ile sınırlıysa) geri çıkar.

## Gece ışıkları ve akıcı çizim

- `src/render/uc/isik.ts`: neon ışıklar tek çizim çağrısında, "screen" karışımıyla eklenen dörtgenler (çekirdek, hale, yer ışığı). Tam ekran bloom geçişi yoktur; telefonda her karede ekranı birkaç kez yeniden çizmek pahalıdır.
- `src/render/akis.ts`: araçların çizim konumuna yay gibi sönen sapma eklenir, kare bitince gerçek konum geri konur. `src/sim/` bundan habersizdir; eşitlik testi etkilenmez.
- `scripts/canlandir.py` bina mürekkebini koyulaştırır, `scripts/pencere_bul.py` camların yerini manifest’e yazar. Yeni bina çizimi gelince ikisi de bir kez çalıştırılır.

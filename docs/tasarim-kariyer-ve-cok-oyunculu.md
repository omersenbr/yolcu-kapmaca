# Kariyer, ekonomi ve çok oyunculu mod — tasarım

Durum: taslak. Kullanıcının kararları **kalın** yazıldı; geri kalanı öneridir ve oynanarak ayarlanacaktır.
Sayıların hepsi ilk tahmindir. Kodda değil, `data/ekonomi.json` dosyasında duracak.

## 1. Temel fikir

Sıfır sermayeyle, başkasının aracında başlarsın. Her gün kazandığının bir kısmını başkasına bırakırsın. Merdiveni tırmandıkça sen başkalarından pay alan taraf olursun. Bu “alttan başlayıp patron olma” döngüsü (tycoon oyunları, *Taxi Life*, *Drug Wars*, *Cash Inc.* benzeri) oyuncuyu her gün geri getirir. Bir sonraki basamak her zaman görünür ve ulaşılabilir olmalı.

## 2. Para birimleri

| | Nasıl kazanılır | Nerede harcanır |
| --- | --- | --- |
| **TL** | **Yolculardan.** Taksimetre, pazarlık, bahşiş | Plaka kirası, plaka, araç, durak, benzin, cezalar, bakım |
| **Dolar** | **Gerçek parayla; bazı turistleri dolandırarak; TL’yi döviz bürosunda çevirerek** | Süsler, boya, durak tabelası, mahalle bayrağı, avukat/torpil, hızlandırmalar |

**Döviz bürosu (öneri):**
- Kur her oyun günü biraz oynar (örnek: 1 $ = ₺34–38), alış ve satış arasında %5 makas var. Ucuzken dolar biriktirmek küçük bir “borsa” zevki verir.
- Gazete manşeti olayları kuru sallar (“Kur uçtu!”). Gazete başlığı görseli zaten var.
- Makas, TL’nin oyundan çıkıp gittiği bir yer. Enflasyonu frenler.

**Turistten dolar:** Fahiş fiyat dolandırıcılığı başarılı olursa bazı turistler dolarla öder. Risk de büyük: şikayet, vlogcu turistin canlı yayını. Bu, dolar kazanmanın oyun içi ve riskli yolu olur.

**Kazanmak için ödeme (pay-to-win) sınırı (öneri):** Plaka, durak ve araç **yalnızca TL ile** alınsın. Gerçek parayla alınan dolar görünüşe, kolaylığa ve “son şans”a gitsin. Aksi hâlde durak savaşları cüzdan savaşına döner ve çok oyunculu mod bozulur. Dolar dolaylı yoldan TL’ye çevrilebilir, ama günlük sınırla.

## 3. Taksici kariyeri

**Gerçek rakamlar** (sayılar `data/ekonomi.json` içinde):
- Vardiya: şoför 12 saat için **₺3 000** öder, kalanı şoförün. **Plakayı kendi aracınla kiralayan da hep ₺3 000 öder**; aylık karşılığı ~**₺80 000**.
- Taksi plakası satın alma: **₺11,6–12,2 milyon** (Kasım 2026 bayi fiyatları; kullanıcının ilk tahmini 7–8 milyondu, piyasa yükselmiş). Aylık kira piyasada ₺67–80 bin.
- Günlük brüt kazanç: hafta içi **₺10 000’e kadar**, cuma, cumartesi ve pazar **₺10 000’in üstü**.

| Basamak | Durum | Para akışı |
| --- | --- | --- |
| 1. **Şoför** | **Araç ve plaka patronun** | **₺3 000/vardiya, kalanı senin.** İlk 3 gün çırak indirimi: ₺1 500. |
| 2. **Kendi aracı + kiralık plaka** | Önce eski bir taksi alırsın | **Kira yine ₺3 000.** Fark araçta: **eski araçta yolcular homurdanır, şikayet ihtimali artar** (×1,5). Yeni araç şikayeti azaltır, bahşişi artırır. |
| 3. **Plaka sahibi** | **Plaka satın alırsın** (~₺12 M) | Öneri: hisseli plaka (1/8, 1/4, 1/2). İstanbul’da gerçekten var, ara hedef olur. Plaka değeri piyasayla oynar. |
| 4. Filo | Birden çok plaka | Plakaları NPC şoförlere ya da **arkadaşlarına** verirsin; artık ₺3 000’ü alan sensin. |
| 5. **Durak sahibi / Plaka Ağası** | Durak satın alırsın | Duraktaki herkesten aidat, bölge kontrolü, sezon sıralaması. |

**Hafta:** oyun günleri haftanın günlerini takip eder (Pazartesi → Pazar). **Cuma, cumartesi ve pazar en yoğun günler**: daha çok yolcu, daha uzun yolculuk, gece hayatı. Ücretler ve yolcu yoğunluğu, ortalama bir şoför bu hedeflere ulaşacak şekilde ayarlanacak (bugünkü taksimetre bir oyun gününde ₺3 000’ü zor çıkarıyor).

### Tempo: gerçekçi fiyat, ulaşılabilir hedef

**Kullanıcının kuralı:** rakamlar gerçekçi olacak, ama kimse bir plaka için haftalarını vermez; günlük giriş ve çeşitli ödüller kazancı katlayabilir.

Çözüm üç kaldıraçla:
1. **Ortak ve sürekli dünya saati:** oyun günü 8 dakika; çok oyunculuda zaten zorunlu. Oyuncunun aracı başkasının vardiyasında da çalışır. NPC ya da arkadaş şoför sana ₺3 000 öder, sen plaka kirası ve bakım ödersin. Oyunda değilken de birikir, ama en fazla 12 saatlik; sonra durur, “kasayı topla” gerekir. Rakamlar oyun günü başına gerçek; servet, gerçek plaka ağalarındaki gibi araçlardan büyür.
2. **Ödüller:** ilk gün bonusu ₺200 bin; 7 günlük giriş serisi (₺25 bin → ₺150 bin); görev, bahşiş, etkinlik ve turist dolarından vardiya başına ortalama ₺2 500.
3. **Gerçekçi sınır ve kaldıraç:**
   - Piyasada kiralık plaka az: kiralık plakayla en fazla 2 araç çalıştırılır. Fazlası için kendi plakan gerekir, bu yüzden plaka almak zorunlu bir hedef olur.
   - **Hisseli plaka** (1/8 = ₺1,5 M) ilk “plaka sahibi” basamağı; payı kadar kira getirir.
   - **Plaka kredisi:** %20 peşinat (hisseler dahil), %15 faiz, 20 günde ödenir.

`npm run ekonomi` (tools/ekonomi-sim.mjs) ile hesaplanan tempo, gerçek gün olarak:

| Günde aktif oyun | İlk kendi taksin | Plaka hissesi (“plaka sahibi”) | İlk tam plaka (kredili) | Kredi biter | 5 plaka (Plaka Ağası) |
| --- | --- | --- | --- | --- | --- |
| 20 dk | 4. gün | 9. gün | 10. gün | 31. gün | 54. gün |
| 45 dk | 2. gün | 6. gün | 8. gün | 28. gün | 50. gün |
| 90 dk | 2. gün | 5. gün | 7. gün | 28. gün | 45. gün |

Yani bir plaka sahibi olmak ~1 hafta, Plaka Ağası olmak 1,5–2 ay sürer. Bütün sayılar `data/ekonomi.json` içinde; oynanış testiyle ayarlanacak.

## 4. Tag’ci kariyeri

Tag seviyeleri (emektar hatchback → siyah lüks sedan) zaten var. Kariyerde seviye artık **sahip olunan araçla** belirlenir.

| Basamak | Durum | Para akışı (ilk tahmin) |
| --- | --- | --- |
| 1. **Arkadaşının aracı** | **Arkadaşa ve Tag sistemine pay** | Öneri: %25 arkadaşa, **daha cüzi** %10 Tag’e. |
| 2. **İlk kendi araban** | **Eski, çok yakar** | Yalnızca %10 Tag payı, ama benzin ×1,6 ve ara sıra arıza. |
| 3. **Daha yeni ve pahalı arabalar** | Seviye 3–5 | Bugünkü kurallar: ücret ×1,0 → ×1,5, sabır ve bahşiş artar. Benzin azalır. |
| 4. **Arkadaşlarını çalıştırmak** | Filo | Araçlarını mahalledeki oyunculara ya da NPC’lere verirsin, pay alırsın. |

## 5. Eğlenceyi artıran öneriler (benzer oyunlardan)

- **Vardiya kararı:** her gün başında küçük bir seçim yapılır, sonucunu gün belirler. Örnek: yüzde mi, sabit kira mı? Hangi araç? Avukat sigortası alınsın mı?
- **Çevrimdışı kazanç:** plaka ve araç kiraları oyuncu yokken de birikir; geri gelince “Yokken ₺8 400 birikti” ekranı.
- **Gazete manşeti:** gün sonu ekranı (zaten var) kur, durak el değiştirmesi ve sezon liderini de yazar.
- **Sezon (haftalık):** semt kontrolü puanı sıfırlanır, mülkler kalır. Sezon sonunda süs ve rozet ödülleri.
- **Sert ceza ama kalıcı kayıp yok:** tek oyunculu modda “araç bağlandı → her şey sıfır” kalsın. Kariyerde araç otoparka çekilir; ceza ödenir ya da birkaç gün o araç kullanılamaz. Haftalar süren ilerleme tek bir sivil çevirmede silinirse oyuncu küser.
- **Kademeli açılan özellikler:** döviz bürosu, plaka piyasası, durak satın alma, telsizle ekip yardımı. Hepsi ilk günden açık olmaz, basamaklar ilerledikçe açılır. Yeni oyuncu boğulmaz.

## 6. Durak ve mahalle (çok oyunculu)

- **Taksi durağı:** **aynı duraktan birden çok arkadaş bağlanır.** Kapasite durağın plaka sayısıyla artar. Kazanç bireysel; durak sahibi aidat alır. Durak kasası, bakım ve savunma için ayrı tutulur.
- **Tag mahallesi:** **aynı mantık.** CLAUDE.md’ye göre bir mahallede en fazla 3 kişi olur, ekip komşu mahallelere yayılır.
- **Bölge bakım maliyeti:** her durak ve mahalle günlük bakım ister. Ödenmezse önce itibar düşer, sonra durak **açık artırmaya** düşer. Bu, büyüyen ekibi frenler ve yeni ekiplere kapı açar.

### Durak el değiştirmesi

**Kural: durak her zaman parayla alınır. Savaş ve diplomasi yalnızca fiyatı değiştirir; sadece savaşarak durak alınamaz.**

| Yol | Fiyata etkisi (öneri) |
| --- | --- |
| Para | Liste fiyatı: durağın günlük gelirinin ~60 katı. |
| **Savaş** | Rakip bölgede kazanılan her durakçı kavgası durağın itibarını düşürür. Fiyat en fazla %40 iner. İtibar zamanla toparlanır; savaş sürekli sürdürülmeli. |
| **Diplomasi** | Teklif ve karşı teklif. İyi ilişki ya da ittifak %20’ye kadar indirim veya taksitle ödeme sağlar. NPC sahiplerin bir ruh hâli olur (ödenmemiş borç, eski kavgalar). |
| Açık artırma | Bakımı ödenmeyen durak en yüksek teklife gider. |

Oyuncunun durağı onun rızası olmadan satılmaz. Tek istisna, bakım ödenmezse düşülen açık artırmadır.

## 7. Oyuncular arası sorgu ve kavga

- **Sorgudaki oyuncular haritada donar.** Araçlarının üstünde bir sorgu simgesi görünür.
- **Kavgadakilerin üstünde duman bulutu ve “PAT! KÜT!” yazıları çıkar.** Bu çizim tek oyunculuda NPC kavgaları için zaten var.
- **Bu sırada ikisi de dokunulmazdır. Tek istisna: aynı duraktan ya da mahalleden biri sorguya katılıp arkadaşına yardım edebilir.** Öneri: yardım ilk birkaç saniye içinde, 6 karelik mesafeden katılabilir. Dövüşte “yardıma gelen meslektaş” bonusu zaten var. Yardım iki taraf için de geçerli: herkes kendi ekibinden yardım alabilir.
- **Akış:** taksici oyuncu Tag’ci oyuncuyu yakaladığında taksiciye `taxiCatchTag` soruları, Tag’ciye `tagVsTaxi` cevapları açılır. Süreli sırayla ilerler, sunucu hakemdir. Kavgada iki taraf da VUR’a basar, şans iki hızın oranından hesaplanır.

## 8. Tek oyunculu profil çok oyunculuya taşınmalı mı? (görüşüm)

**Kısmen.** Taşınsın:
- Kullanıcı adı ve görünüş.
- Süsler ve kavga eşyaları (zaten bedava ve kozmetik).
- Tek oyunculu rekorlara göre küçük ve sınırlı bir “hoş geldin” rozeti.

**Taşınmasın:** TL, dolar, Tag seviyesi ya da araçlar.
- Tek oyunculu ilerleme telefonda (yerel kayıtta) tutuluyor, kolayca değiştirilebilir. Taşınırsa çok oyunculu ekonomi ilk günden hileye açık olur.
- Ekonomiler de farklı. Tek oyunculuda para her gün sıfırdan başlıyor; kariyerde birikiyor.

Herkesin şoför olarak aynı çizgiden başlaması çok oyunculu modun adaletini korur.

## 9. Teknik çerçeve

- **Simülasyon ayrıldı** (`src/sim/`, ekrana bağımlılığı yok). Aynı kod Node’da koşuyor: `npm run sim`.
- **Ölçüm** (`tools/headless.ts`, tek çekirdek, kare başına): 511 araç 0,39 ms, 2 500 araç 1,2 ms, 5 500 araç 2,8 ms, 10 500 araç 4,7 ms. Saniyede 30 güncellemeyle 10 000 araçlık şehir tek çekirdeğin ~%14’ü.
- **Sunucu:** yetkili sunucu (Node + WebSocket, ör. Colyseus). Hareket, yolcular, para ve satın almalar sunucuda hesaplanır. Telefon yalnızca çevresindeki 30–40 kareyi alır. Izgara hareketi sayesinde yalnızca “kare değişti / yön değişti” olayları gönderilir; oyuncu başına saniyede birkaç KB.
- **Kalıcı veri:** Supabase ya da Firestore. Kasa, plakalar, duraklar, ekipler, sezon burada tutulur. Anlık araç senkronu için kullanılmaz.
- **İlk hedef:** şehir başına 1 000–1 500 NPC araç + 50–100 gerçek oyuncu.

## Uygulama durumu (tek oyunculu kariyer: taksici + Tag’ci)

**Tek kasa, iki garaj.** Kariyerde dolar ve takvim ortaktır. Her vardiya başında “Taksi vardiyası” ya da “Tag vardiyası” seçilir; **taksici Tag’e, Tag’ci taksiye geçebilir**. Sarı taksi Tag’de, Tag aracı taksi olarak kullanılamaz.

Ortak:
- Kasa, dolar, kur.
- Takvim: 2 vardiya = 1 gün; cuma, cumartesi ve pazar yoğun.
- Günlük giriş ödülü.
- **Kasayı topla:** taksi ve Tag filosunun birikimi, en fazla 12 saat; kredi taksiti de buradan düşer.
- Döviz bürosu. Kariyerde kalıcı sıfırlama yok, yalnızca ceza.

Taksici:
- **Vardiya:** gündüz 05–17 ya da gece 17–05, ~4 dakika. Patron aracında ₺3 000, çırakken ₺1 500 (ilk 6 vardiya); kendi aracınla plaka kirası ve bakım; kendi plakanla yalnızca bakım. Ücretler ×1,3, yoğun günlerde ek çarpan; eski araçta şikayet ×1,5.
- **Garaj:** eski ₺450 bin, yeni ₺1,8 milyon; kiralık plakayla en fazla 2 araç. İkinci el satış alış fiyatının %70’i.
- **Plaka:** 1/8 hisse; %20 peşinatla kredili tam plaka.
- **Ceza:** hapiste ₺5 000 kefalet, viral videoda ₺25 000.

Tag’ci:
- **Arkadaşının aracı** (kompakt sedan): kazancın %25’i arkadaşa, %10’u Tag sistemine. Zarar edilen vardiyada pay alınmaz.
- **Kendi araçları:** bugünkü 5 Tag seviyesi.

  | Araç | Fiyat | Benzin |
  | --- | --- | --- |
  | emektar hatchback | ₺350 bin | ×1,6, çok yakar |
  | kompakt sedan | ₺800 bin | ×1,3 |
  | yeni hatchback | ₺1,3 milyon | ×1,0 |
  | kompakt SUV | ₺2,2 milyon | ×1,05 |
  | siyah lüks sedan | ₺4,5 milyon | ×1,15 |

  Ücret, sabır ve bahşiş seviyeden gelir. Kendi aracında yalnızca %10 Tag payı. Kariyerde Tag seviyesi teslimat sayısından değil, sürülen araçtan gelir; hızlı gündeki kalıcı Tag seviyesi değişmez.
- **Mahalle** ilk Tag vardiyasında seçilir, sabit kalır.
- **Filo:** sen ve mahalleden en fazla 3 arkadaş, yani 4 araç. En iyi aracı sen sürersin, diğerlerini arkadaşların. Araç başına 12 saatte ~₺265 bin getirir, ama araç başına ~%24 ihtimalle bağlanır: ₺90 bin ceza ve 24 saat otopark. Taksi filosu (~₺210 bin) daha az getirir ama risksizdir ve plakayla büyür. Tag kârlı ama riskli, taksi güvenli ve kalıcı.
- **Araç bağlanırsa** (vardiyada): kazanç gider, ₺90 bin ceza, kendi aracınsa 24 saat otoparkta; o sırada arkadaşının aracına dönülür.

**Son yolcu kuralı:** vardiya süresi dolduğunda arabada yolcu varsa vardiya o yolcu teslim edilince biter. Saat durur, bilgi şeridinde “Son yolcu” yazar ve yeni yolcu alınmaz (`npm run sim -- --career --bot` ile doğrulandı).

**Testler:**
- `npm run test:kariyer`: kariyer hesapları, Node’da.
- `tests/career.mjs`: tarayıcıda taksi vardiyası, rol değiştirip Tag vardiyası, araç alma, kalıcı kayıt.

**Sırada:** turistten dolar; plaka değerinin piyasayla oynaması; Tag tarafının tempo simülasyonu.

## Uygulama durumu: kariyer eklemeleri

- **Turist doları:** kariyerde kazıklanan turistlerin yarısı dolarla öder (ücret / kur); hapis, ruhsat iptali ya da bağlanmada gider.
- **Plaka piyasası:**
  - Plaka fiyatı her gün ±%1,2 oynar, başlangıç fiyatının %80–135’i arasında kalır.
  - Günde %25 ihtimalle gazete manşeti çıkar: yeni plaka (−%8), taksiye zam (+%6), Tag’e ceza (+%4), Tag yasallaşıyor (−%6), dolar rekor (kur +%6)…
  - Hisse bayi alış fiyatından (~%3,5 aşağı) satılır.
- **Sıralama sayfasında “Kariyer”:** servet (kasa + dolar + araçlar + plaka payı − borç), en iyi vardiya, kilometre taşları (hangi gün).
- **Hava** (her gün): açık, yağmur (yolcu ×1,4, hız ×0,9, ücret ×1,1), kar (×1,6, ×0,75, ×1,2), sis (×1,1, ×0,85). Haritada yağmur, kar ve sis çizilir.
- **Günlük görevler:** her gerçek gün 3 görev (5/12 teslim, Boğaz’ı 2 kez geç, turist, havalimanı, şikayetsiz 4, 3’lü kombo, 3 kez 5 yıldız, ₺15 bin vardiya, Tag’de 4 teslim). Ödül vardiya sonunda kasaya.
- **Yolcu puanı:**
  - Her teslimde 1–5 yıldız. Takside yol uzatma oranına, Tag’de süreye göre; şikayet 1 yıldız; eski araç −0,5; olay kartı ±.
  - Son 30 teslimin ortalaması ücreti etkiler: 4’ün üstü/altı her puan için ±%4, en fazla +%6 / −%8.
- **Sürüş kombosu:** şikayetsiz teslimler arası en fazla 1 oyun saati geçerse kombo büyür; her adım +%5, en fazla +%25. Şikayet komboyu bozar.
- **Yolculuk içi olaylar:** yol gidildikçe %22 ihtimalle bir kart açılır (müzik, simitçi, kestirme, telefon, klima, uygulama, IBAN). Seçim bahşişi ve yıldızı etkiler.
- **Müdavimler:**
  - 6 tekrar eden karakter: Nuri Bey (Fatih), Sevgül Hanım (Beşiktaş), Kaan (Sarıyer), Melek Abla (Bağcılar), Tarık Bey (Levent), Hans (Sultanahmet).
  - Kendi semtlerinde arada bir çıkarlar, yeşil “Müdavim” etiketiyle görünürler. İlişkiye göre selam verirler (iyi/orta/kötü).
  - İlişki şikayetsiz teslimde +1, şikayette −2; bahşiş ilişki × ₺300.
- Hepsi yalnızca kariyerde; hızlı gün modu prototiple birebir aynı kalıyor (eşitlik testi).

## Uygulama durumu: çok oyunculu ilk adım (ortak oturum)

- **Sunucu:** `server/index.mjs` (Node + WebSocket, `npm run server`, port 8787).
  - Gerçek oyuncuları taşır: konum, yön, rol, ekip, durum (sürüş/sorgu/kavga) ve yardım çağrısı.
  - Ekip sınırı 3 (aynı durak ya da mahalle). Yardım yalnızca aynı ekipten, 6 kare içinden ve sorgu/kavgadaki arkadaşa.
- **İstemci:** `src/net/mp.ts`, `src/render/remotes.ts`.
  - **Ayar:** Profil → “Çevrimiçi (deneme)” ve sunucu adresi. Kariyer vardiyasında bağlanır; ekip kariyerdeki durak ya da mahalle, kariyer sayfasından seçilir.
  - **Görüntü:** uzak oyuncular kendi araçlarıyla ve ad etiketiyle çizilir. Arkadaş yeşil, rakip rol kırmızı, başka ekip gri halka.
  - **Sorgu ve kavga:** sorgudaki oyuncunun aracı donar, üstünde “?” balonu çıkar; kavgadakinin üstünde duman ve “PAT! KÜT!”.
  - **Yardım:** yakında sıkışan ekip arkadaşı için “Yardıma git” düğmesi. Basılınca arkadaşın kavgasına müttefik olarak katılırsın (+%20 şans).
- **Sınırlar:**
  - Trafik (NPC’ler) her telefonda ayrı simüle edilir; oyuncular arası doğrudan sorgu/kavga (oyuncu oyuncuyu yakalar) henüz yok.
  - Sunucu yetkili değil, hile korumasız; para ve kariyer hâlâ telefonda.
  - GitHub Pages https olduğu için `ws://` adresine bağlanamaz. Şimdilik yerel ağda `npm run dev` + `npm run server` ile denenir; yayın için sunucunun wss (TLS) ile bir barındırmada (ör. Fly.io, Render) çalışması gerekir.
- **Test:** `npm run test:mp`: sunucu + 4 oyuncu; görme, sorgu durumu, yardım, ekip dolu.

## Uygulama durumu: oda (çok oyunculu altyapı, sunucusuz)

Amaç: sunucuya geçmeden önce oyunu çok oyunculu oynanabilir hâle getirmek. Bir oda 30 kişilik bir şehir; oyuncu girerken rolünü seçer, boş yerleri botlar doldurur. Sunucu gelince aynı kod sunucuda koşacak, botların yerine gerçek oyuncular oturacak.

- **Düzenler** (`data/ekonomi.json` → `oda.duzenler`): 15 taksici + 15 Tag’ci; 10 + 10 + 10 polis; 12 + 12 + 6 polis.
- **Koltuk** (`src/sim/room.ts` → `Seat`): rol, araç, kasa, teslim ve yakalama sayısı, durum (sürüş, sorgu, kavga, hapis, bağlı), denetleyici (`human`, `bot`, `remote`).
- **Komutlar:** yön, nitro, dur, çevirme. İnsanın girdisi, botun kararı ve ileride ağdan gelen hamle aynı kuyruktan (`issue`) geçer, her karede uygulanır. Sunucuya gönderilecek şey tam olarak bu komutlardır.
- **Durmayan dünya:** sorgu ve kavga yalnız o oyuncunun aracını dondurur; şehir, saat ve botlar akmaya devam eder.
- **Yakalanma maçı bitirmez:** nezaret (25 sn, ₺600) ya da otopark (30 sn, kasanın yarısı, en az ₺500), sonra şehre dönüş. Seni yakalayan polis ödül alır.
- **Botlar arası temas:** taksici yolcu taşıyan Tag’i döver (Tag yolcusunu ve ₺150 kaybeder, taksici ₺60 prim alır ama 20 sn “kavgacı” kalır); polis Tag’i bağlar ya da ceza yazar, kavgacı taksiciyi gözaltına alır; radara nitroyla giren ceza yer.
- **Polis rolü:** yolcu taşıyan Tag aracına değince sorgu (şüphe göstergesi, sonra bağla / ceza yaz / bırak; masumu bağlamak şikayet getirir), kavgacı taksiciye değince gözaltı ya da uyarı, yakındaki radardan pay, yola çevirme bariyeri (40 sn, 25 sn bekleme).
- **Belirlenimcilik:** odanın kararları tohumlu üreteçle; Node testinde aynı tohumla iki oda birebir aynı çıkıyor.
- **Ölçüm:** 30 koltuk + ~360 NPC araç, 150 sn oyun Node’da 1,3 sn (tek çekirdek).
- **Denge:** botlar biraz yavaş ve teslimden sonra kısa mola verir; 150 sn’de bot ortalaması ₺3–4 bin, kusursuz oynayan bir oyuncu ₺6–7 bin.
- **Sınırlar ve sıradaki adım:** NPC trafiği yalnız insan oyuncuya tepki verir (botlar NPC’lerle kısmen etkileşir); `room.ts` henüz yalnız telefonda koşuyor. Sıradaki adım odanın sunucuda koşması, `remote` koltukların ağdan komut alması ve telefona yalnız çevresinin gönderilmesi.
- **Test:** `npm run test:oda` (Node), `tests/room.mjs` (tarayıcı, `npm test` içinde).

## 10. Yol haritası

1. ~~Simülasyonu ekrandan ayır~~ (yapıldı; davranış eşitlik testiyle doğrulandı).
2. **Tek oyunculu kariyer:**
   - `data/ekonomi.json`; şoför → kiracı → plaka sahibi ve Tag merdiveni.
   - Döviz bürosu, kalıcı kasa.
   - Rakip duraklar ve mahalleler botların elinde.
   - Denge oynanarak ayarlanır.
3. **Sunucu ve kooperatif:** 3 arkadaş aynı duraktan ya da mahalleden; donma, simge ve ekip yardımı.
4. **Oyuncuya karşı oyuncu:** sorgu ve kavga, durak satın alma, savaş ve diplomasi indirimi, bakım ve açık artırma.
5. **Sezonlar, çevrimdışı kazanç, dolar mağazası.**

## Açık sorular

1. Şoför payı (%50), kira (₺2 500/gün), plaka (₺150 000) ve durak fiyatı oranları uygun mu? İlk oynanışta ayarlanacak.
2. Kariyer modu tek oyunculu “günlük” modun yerine mi geçecek, yanında mı duracak? Önerim: yanında; ana ekranda “Hızlı gün” ve “Kariyer”.
3. Kariyerde günler birbirine bağlı mı (her gün 8 dakika), yoksa oyuncu istediği kadar mı oynar? Önerim: gün yapısı kalsın, çünkü vardiya ve kira kararları gün başında verilir.

# Yandan dövüş: görsel listesi ve Gemini istemleri

Dövüş (`src/fight/side.ts`) parça çizimleriyle çalışıyor: her karakter için tek bir parça sayfası
(kafa, gövde, pelvis, üst kol, ön kol, yumruk, uyluk, baldır, ayakkabı) `src/fight/rig.ts` içindeki iskeletin
kemiklerine giydirilir (kesme parça / “cutout” animasyon). Animasyon kodda olduğu için poz poz çizim gerekmez.
Çizimi olmayan karakter düz renkli geçici çizime ve portre kafaya düşer.

**Hazır olanlar** (Nano Banana, 2K; kaynaklar `kaynak/dovus/`): taksici, durakçı, Tag’ci, polis parça sayfaları ve
yandan dövüş sahnesi (`assets/ui/fight_bg.webp`, akşamüstü İstanbul sokağı; zemin oranı `ekonomi.json` →
`dovus.sahneZemin`). Kesme: `python3 scripts/cut_fighter_parts.py <karakter> kaynak/dovus/<karakter>_parca.webp`
→ `assets/fighters/<karakter>/`, eklem noktaları manifest → `fighters`. Sırada: gizli taksici (şimdi taksici
gövdesi + portre kafa), büyük abi.

## İskelet ve parçalar

Bütün parçalar **yandan**, **sağa bakan** karakter için çizilir (sola bakan aynalanır). Her parça ayrı,
aralarında boşluk, düz krem arka plan. Eklem noktaları (omuz, dirsek, bilek, kalça, diz, bilek) parçanın
iki ucunda yuvarlak biter ki dönünce kopukluk görünmesin.

| Parça | Uç noktaları | Oran (boy 1,0 kabul) |
|---|---|---|
| kafa (yandan, profil) | boyun | 0,30 |
| gövde (göğüs+göbek, kemer dahil) | boyun → kalça | 0,26 |
| pelvis (pantolon üst) | kalça | 0,10 |
| üst kol ×2 (ön/arka aynı çizim) | omuz → dirsek | 0,14 |
| ön kol ×2 | dirsek → bilek | 0,14 |
| yumruk (kapalı el) | bilek | 0,05 |
| uyluk ×2 | kalça → diz | 0,20 |
| baldır ×2 | diz → ayak bileği | 0,20 |
| ayakkabı ×2 | ayak bileği | 0,08 |

Arka kol ve bacak oyunda bir ton koyulaştırılır; ayrı çizim gerekmez.

## Karakterler

- **taksici**: bıyıklı, kasketli, orta yaş, göbekli; açık sarı gömlek, koyu kahve kumaş pantolon.
- **durakçı**: iri yarı, kalın kaşlı, kasketli; mor tişört, koyu pantolon.
- **Tag’ci**: genç, ince, sakallı; lacivert mont, kot.
- **polis**: lacivert üniforma, kemer, siyah bot.
- (sonra) **gizli taksici**, **büyük abi** (patron), müdavim yolcular.

## Ortak istem (her karakter için başına ekle)

```
Turkish humor magazine cartoon style (Uykusuz / LeMan tradition), thick black ink outlines, flat colors,
limited palette, subtle halftone dots for shading, slight print misregistration. NO text, NO logos, NO emoji.
A "cutout puppet" body-part sheet for a 2D side-view fighting game. The character faces RIGHT, strict side
profile. Draw each body part SEPARATELY with generous empty space between parts, on a plain flat cream
background (#efe0b9), no shadows on the background. Each limb segment has rounded ends at the joints so it can
rotate. Parts: 1 head in side profile (neck stub at bottom), 1 torso (shoulders to belt, side view),
1 pelvis/hip piece, 1 upper arm, 1 forearm, 1 closed fist, 1 thigh, 1 shin, 1 shoe. Lay them out in a grid,
same scale for all parts, total character height about 6 heads (slightly cartoonish, big head).
```

## Karakter istemleri

**Taksici**
```
Character: middle-aged Istanbul taxi driver, thick black mustache, flat cap, unshaven, angry fighting face,
round belly, pale yellow short-sleeve shirt with open collar, dark brown cloth trousers, worn black shoes.
```

**Durakçı**
```
Character: big burly taxi rank boss, heavy eyebrows, stubble, flat cap, scowling, broad shoulders, purple
t-shirt stretched over a big chest, dark trousers, black shoes, hairy forearms.
```

**Tag’ci**
```
Character: young ride-app driver, slim, short beard, messy hair, nervous but determined face, navy blue zip
jacket, blue jeans, white sneakers.
```

**Polis**
```
Character: Turkish traffic police officer, stern face, navy blue uniform shirt with dark belt, navy trousers,
black boots, no badge text.
```

## Kesme ve bağlama

1. Sayfayı `kaynak/dovus/<karakter>.png` olarak koy.
2. Arka planı köşelerden bul, parçaları bağlı bileşen olarak ayır (proje kesme betikleri gibi; iç boşluklar
   saydam). Parça sırası soldan sağa, yukarıdan aşağıya tablodaki sırayla.
3. `assets/fighters/<karakter>/` altına `head.webp`, `torso.webp`, `pelvis.webp`, `uarm.webp`, `farm.webp`,
   `fist.webp`, `thigh.webp`, `shin.webp`, `shoe.webp`; her parçanın iki eklem noktası manifest’e
   (`fighters.<karakter>.<parça>.uc = [[x1,y1],[x2,y2]]`, piksel) yazılır.
4. `rig.ts` → `drawSkinned` her kemik için parça görselini iki uç noktası kemiğin iki ucuna gelecek şekilde
   döndürüp ölçekleyerek çizer; arka kol ve bacak koyulaştırılmış kopyadan çizilir.

Gemini sayfayı 3×3 ızgara çizer; Nano Banana bazen ince ızgara çizgisi ekler, betik hücreyi içeriden keser.
Gövdede omuz yerinde ten renkli leke kalırsa gömlek rengine boyanır (taksicide yapıldı).

Eklemler: kol (üst kol + ön kol + yumruk), bacak (uyluk + baldır + ayakkabı) ve ön bacak + pelvis zincir
olarak çizilir. Yüklemede parçaların dış konturu aşındırılarak silinir (`erode`), zincir ekran dışı tuvalde
birleştirilip siluetin çevresine tek kontur çekilir (`chain`); diz ve dirsekte konturlu olmayan yuvarlak kapak,
eklem genişliği iki parçanın ortalamasına çekilir (`match`). Pelvis görseli şort gibi paçalı geldiği için
kasıktan elips biçiminde kesilir. Ayakkabı tabanı yere basar (bilek tabanın 0,06 s üstü); ayakkabı görselinde
paça ya da ten lekesi varsa kırpılır (polis botu ve taksici ayakkabısında yapıldı).

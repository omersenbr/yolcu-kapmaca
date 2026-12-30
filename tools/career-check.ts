/* Kariyer hesaplarının testi (Node, tarayıcısız): npm run test:kariyer */
import fs from 'node:fs';
import { setContent } from '../src/sim/content';
import * as K from '../src/sim/career';
import { kararOde } from '../src/sim/karar';

const json = (p: string) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const ECO = json('data/ekonomi.json');
setContent(null, null, null, ECO);
let fail = 0;
const eq = (a: number, b: number, msg: string) => {
  const ok = Math.abs(a - b) < 1e-6;
  if (!ok) fail++;
  console.log(`${ok ? '✓' : '✗'} ${msg}${ok ? '' : ` (beklenen ${b}, çıkan ${a})`}`);
};
const t0 = Date.UTC(2026, 10, 2, 9, 0, 0);
Math.random = () => 0.5;

// taksi: çırak vardiyası
let c = K.newCareer(t0);
let r = K.endShift(c, 10000, 'time', 'taxi', t0);
eq(r.ucret, 1500, 'taksi çırak vardiya ücreti ₺1 500');
eq(c.kasa, 8500, 'kasa: 10 000 − 1 500');
for (let i = 0; i < 5; i++) K.endShift(c, 0, 'time', 'taxi', t0);
eq(K.shiftFee(c), 3000, 'çıraklık 6 vardiyada biter, ücret ₺3 000');
eq(c.gun, 3, '6 vardiya = 3 takvim günü');
eq(K.isBusyDay(c) ? 1 : 0, 0, '4. gün Perşembe: yoğun değil');
c.gun = 4;
eq(K.isBusyDay(c) ? 1 : 0, 1, '5. gün Cuma: yoğun');

// turist doları kasaya, hapiste gider
c = K.newCareer(t0);
r = K.endShift(c, 5000, 'time', 'taxi', t0, 40);
eq(c.dolar, 40, 'turist doları kariyer kasasına');
r = K.endShift(c, 5000, 'hapis', 'taxi', t0, 40);
eq(r.dolar, 0, 'hapiste turist doları da gider');

// hapis: kazanç gider, kefalet
c = K.newCareer(t0);
r = K.endShift(c, 9000, 'hapis', 'taxi', t0);
eq(r.net, -1500 - ECO.kariyer.hapisCezasi, 'hapis: kazanç yok, vardiya ücreti + kefalet');

// Tag: arkadaşının aracı
c = K.newCareer(t0);
r = K.endShift(c, 10000, 'time', 'tag', t0);
eq(r.arkadas, 2500, 'Tag arkadaş payı %25');
eq(r.komisyon, 1000, 'Tag komisyonu %10');
eq(r.net, 6500, 'Tag net: 10 000 − 2 500 − 1 000');
r = K.endShift(c, -400, 'time', 'tag', t0);
eq(r.ucret, 0, 'Tag zarar ettiyse pay alınmaz');
eq(K.tagLevelFor(c, t0), ECO.tag.arkadasAracSeviye, 'arkadaşın aracı kompakt sedan');

// Tag: kendi aracı, bağlanma
c.kasa = 1e6;
K.buyTagCar(c, 0);
eq(c.kasa, 1e6 - ECO.tag.araclar[0].fiyat, 'emektar hatchback kasadan ödendi');
eq(K.shiftMods(c, 'tag', t0).fuelMul, 1.6, 'emektar çok yakar: benzin ×1,6');
r = K.endShift(c, 10000, 'time', 'tag', t0);
eq(r.arkadas, 0, 'kendi aracında arkadaş payı yok');
eq(r.komisyon, 1000, 'kendi aracında yalnızca Tag komisyonu');
r = K.endShift(c, 8000, 'baglandi', 'tag', t0);
eq(r.net, -ECO.tag.baglanmaCezasi, 'bağlandı: kazanç yok, ₺90 bin ceza');
eq(K.tagCarIndex(c, t0 + 3600e3), -1, 'araç 24 saat otoparkta, arkadaşın aracına dönülür');
eq(K.tagCarIndex(c, t0 + 25 * 3600e3), 0, '24 saat sonra araç geri');

// Tag filosu geliri: 2 araç → biri sende, biri arkadaşta
c = K.newCareer(t0);
c.kasa = 2e6;
K.buyTagCar(c, 1);
K.buyTagCar(c, 0);
const a = K.accrued(c, t0 + 12 * 3600e3);
const per = ECO.tag.ortalamaVardiyaBrut * ECO.tag.arkadasSoforPayi - ECO.tag.aracBakimVardiya;
eq(a.tagAraci, 1, 'en iyi aracı sen sürersin, diğerini arkadaşın');
eq(a.gelir, Math.floor(((12 * 60) / ECO.tempo.vardiyaDakika) * per), '12 saatlik filo geliri');
eq(K.accrued(c, t0 + 48 * 3600e3).gelir, a.gelir, 'birikim 12 saatte durur');

// taksi filosu, plaka hissesi, kredi
c = K.newCareer(t0);
c.kasa = 5e6;
K.buyCar(c, 'eski');
eq(K.shiftFee(c), ECO.filo.plakaKiraVardiya + ECO.filo.aracBakimVardiya, 'kendi taksin: plaka kirası + bakım');
K.buyShare(c);
eq(c.plakaPay, 0.125, '1/8 hisse');
const k = K.creditInfo(c);
eq(k.pesinat, 0.2 * ECO.taksi.plakaSatis - 0.125 * ECO.taksi.plakaSatis, 'peşinata hisse sayılır');
K.buyPlateWithCredit(c);
eq(c.plakaPay, 1, 'kredili tam plaka');
eq(K.shiftFee(c), ECO.filo.aracBakimVardiya, 'kendi plakanla yalnızca bakım');
eq(K.carSlots(c), ECO.filo.kiralikPlakaLimiti + 1, 'tam plaka 1 araç hakkı ekler');

// plaka piyasası ve hisse satışı
c = K.newCareer(t0);
for (let i = 0; i < 400; i++) K.newDay(c);
eq(
  +(
    c.plakaFiyat >= ECO.taksi.plakaSatis * ECO.piyasa.plakaAlt &&
    c.plakaFiyat <= ECO.taksi.plakaSatis * ECO.piyasa.plakaUst
  ),
  1,
  'plaka fiyatı sınırlar içinde kalır',
);
c.kasa = 2e6;
K.buyShare(c);
eq(K.sharePrice(c), c.plakaFiyat / 8, 'hisse fiyatı piyasadan');
const kasaOnce = c.kasa;
K.sellShare(c);
eq(
  c.kasa - kasaOnce,
  Math.round((c.plakaFiyat / 8) * (1 - ECO.piyasa.satisMakasi)),
  'hisse alış fiyatından satılır (makas)',
);
c.kasa = 2e6;
K.buyShare(c);
K.buyCar(c, 'eski');
K.buyCar(c, 'eski');
eq(+K.canSellShare(c), 1, '2 araç kiralık plakayla çalışabilir: hisse satılabilir');

// günlük giriş serisi
c = K.newCareer(t0);
eq(K.claimDaily(c, t0)!.odul, ECO.gelir.gunlukGiris[0], 'ilk giriş: nakit yalnız seri ödülü');
eq(c.kasa, ECO.gelir.gunlukGiris[0], 'ilk gün hediyesi kasaya girmez');
eq(c.aracBakiye, ECO.gelir.ilkGunBonus, 'ilk gün hediyesi araç bakiyesi');
eq(K.claimDaily(c, t0) ? 1 : 0, 0, 'aynı gün ikinci ödül yok');
eq(K.claimDaily(c, t0 + 86400e3).seri, 2, 'ertesi gün seri 2');
eq(K.claimDaily(c, t0 + 4 * 86400e3).seri, 1, 'gün atlanırsa seri başa döner');
eq(c.aracBakiye, ECO.gelir.ilkGunBonus, 'araç bakiyesi yalnız bir kez verilir');

// araç bakiyesi: araç alırken düşer, sat-al ile nakde dönmez
const BON = ECO.gelir.ilkGunBonus,
  F0 = ECO.tag.araclar[0].fiyat,
  F1 = ECO.tag.araclar[1].fiyat,
  SAT = ECO.kariyer.ikinciElOrani;
c = K.newCareer(t0);
c.aracBakiye = BON;
c.kasa = ECO.filo.eskiTaksi - BON - 1;
eq(+K.canBuyCar(c, 'eski'), 0, 'bakiye + kasa yetmiyorsa araç alınamaz');
c.kasa++;
eq(+K.buyCar(c, 'eski'), 1, 'bakiye taksi alırken geçer');
eq(c.kasa + c.aracBakiye, 0, 'önce bakiye, kalanı kasadan');
K.sellCar(c, 0);
eq(c.aracBakiye, BON, 'satınca bakiyeyle ödenen kısım bakiyeye döner');
eq(c.kasa, ECO.filo.eskiTaksi * SAT - BON, 'kalan satış parası kasaya');
c = K.newCareer(t0);
c.aracBakiye = BON;
c.kasa = 1e6;
K.buyTagCar(c, 0);
eq(c.kasa, 1e6 - (F0 - BON), 'bakiye Tag aracında da geçer');
// takas: sürdüğün aracı ver, bir üstünü al
eq(K.takasBilgi(c, t0)!.fiyat, F1 - F0 * ECO.tag.takasOrani, 'takas farkı: eski araç %90 değerinden');
const k0 = c.kasa;
K.takasEt(c, t0);
eq(k0 - c.kasa, F1 - F0 * ECO.tag.takasOrani, 'takasta yalnız fark ödenir');
eq(c.tag.araclar.length * 10 + c.tag.araclar[0].seviye, 11, 'tek araç, bir üst seviye');
K.sellTagCar(c, 0, t0);
eq(c.aracBakiye, BON, 'takastan sonra satışta da bakiye nakde dönmez');
const eskiB = K.newCareer(t0) as any;
delete eskiB.aracBakiye;
eq(K.migrate(eskiB).aracBakiye, 0, 'eski kayda bakiye alanı eklenir');
// Tag en üst seviyede bile aynı yolda taksiyi geçmez (tagLevels: en çok ×1,5)
eq(+(ECO.tag.ucretCarpani * 1.5 < ECO.vardiya.ucretCarpani && ECO.tag.hizliUcret * 1.5 < 1), 1, 'Tag taksiden ucuz');

// servet ve kilometre taşları
c = K.newCareer(t0);
c.kasa = 1e6;
eq(K.wealth(c), 1e6, 'servet = kasa');
K.buyCar(c, 'eski');
eq(K.wealth(c), 1e6 - ECO.filo.eskiTaksi * (1 - ECO.kariyer.ikinciElOrani), 'araç ikinci el değeriyle sayılır');
const taslar = K.checkMilestones(c);
eq(+(taslar.includes('ilkTaksi') && !taslar.includes('ilkVardiya')), 1, 'ilk taksi taşı, vardiya taşı yok');
eq(K.checkMilestones(c).length, 0, 'aynı taş iki kez verilmez');

// günlük görevler, yolcu puanı, hava
c = K.newCareer(t0);
eq(+K.refreshTasks(c, t0), 1, 'günlük görevler çekildi');
eq(c.gorevler.liste.length, ECO.gorevler.gunluk, '3 günlük görev');
eq(+K.refreshTasks(c, t0 + 3600e3), 0, 'aynı gün görev yenilenmez');
c.gorevler.liste = [
  { id: 'teslim5', ilerleme: 3, tamam: false },
  { id: 'brut15', ilerleme: 0, tamam: false },
];
const st = {
  teslim: 2,
  temiz: 2,
  turist: 0,
  kopru: 0,
  havalimani: 0,
  kombo: 2,
  besYildiz: 1,
  puanlar: [5, 3],
  yorumlar: [
    { y: 5, ad: 'Ayşe', metin: 'a' },
    { y: 3, ad: 'Cem', metin: 'b' },
  ],
  mudavim: { nuri: 1 },
};
const kasa0 = c.kasa;
r = K.endShift(c, 9000, 'time', 'taxi', t0, 0, st);
eq(r.gorevOdul, 15000, 'teslim5 tamam (3+2), brut15 değil (₺9 000)');
eq(c.kasa - kasa0, 9000 - 1500 + 15000, 'görev ödülü kasaya');
eq(K.ratingAvg(c), 4, 'puan ortalaması 4');
eq(K.ratingMul(c), 1, 'ortalama 4: ücret etkisi yok');
c.puanlar = [5, 5, 5];
eq(K.ratingMul(c), 1 + ECO.puan.ucretEtkisi, '5 yıldız ortalaması: ücret +%4');
eq(c.mudavim.nuri, 1, 'müdavim ilişkisi kaydedildi');
eq(c.yorumlar.taxi.length, 2, 'yolcu yorumları taksici sekmesine yazıldı');
eq(c.yorumlar.tag.length, 0, 'Tag’ci yorumları ayrı');
eq(c.yorumlar.taxi[1].gun ? 1 : 0, 1, 'yoruma gün yazıldı');
c.hava = 'kar';
eq(K.shiftMods(c, 'taxi', t0).speedMul, 0.75, 'karda araçlar yavaşlar');
eq(
  Math.round(K.shiftMods(c, 'taxi', t0).fareMul * 1000),
  Math.round(ECO.vardiya.ucretCarpani * 1.2 * (1 + ECO.puan.ucretEtkisi) * 1000),
  'kar ücreti ve puan çarpanı',
);

// bakım, itibar ve günün kararı
const eskiKayit = K.newCareer(t0) as any;
delete eskiKayit.itibar;
delete eskiKayit.emanet;
c = K.migrate(eskiKayit);
eq(Object.keys(c.itibar).length + c.emanet.taxi.kir, 0, 'eski kayda itibar ve bakım alanları eklenir');
const bos = (ek: object) => ({ ...st, tamam: undefined, puanlar: [], yorumlar: [], mudavim: {}, ...ek }) as any;
c.hava = 'yagmur';
K.endShift(c, 5000, 'time', 'taxi', t0, 0, bos({ itibar: { Şişli: 12, Kadıköy: -15 }, hasar: 30 }));
eq(c.emanet.taxi.kir, ECO.bakim.kirHava, 'yağmurda kir +35');
eq(c.emanet.taxi.hasar, 30, 'vardiyanın hasarı araca yazıldı');
eq(c.itibar['Şişli'], 12, 'semt itibarı arttı');
eq(c.itibar['Kadıköy'], -15, 'semt itibarı düştü');
c.hava = 'acik';
K.endShift(c, 5000, 'time', 'tag', t0, 0, bos({ itibar: { Şişli: 95 } }));
eq(c.emanet.tag.kir, 20, 'açık havada kir 15–25');
eq(c.itibar['Şişli'], 100, 'itibar en fazla 100');
c.araclar.push({ tip: 'eski' });
eq(K.aktifArac(c, 'taxi', t0).kir, 0, 'kendi aracının kiri ayrı tutulur');
c.araclar.pop();
const kasa1 = c.kasa;
eq(K.yika(c, 'taxi', t0), ECO.bakim.yikama, 'oto yıkama ücreti');
eq(K.sanayi(c, 'taxi', t0), ECO.bakim.sanayiTaban + 30 * ECO.bakim.sanayiPuan, 'sanayi ücreti hasara göre');
eq(kasa1 - c.kasa, ECO.bakim.yikama + ECO.bakim.sanayiTaban + 30 * ECO.bakim.sanayiPuan, 'bakım parası kasadan çıktı');
eq(c.emanet.taxi.kir + c.emanet.taxi.hasar, 0, 'araç tertemiz');
eq(K.yika(c, 'taxi', t0), 0, 'temiz araçtan para alınmaz');
const kasa2 = c.kasa;
eq(kararOde(c, 'tag', 'avukat') ? kasa2 - c.kasa : -1, 2500, 'avukat sigortası peşin');
c.kasa = 100;
eq(kararOde(c, 'taxi', 'cay') ? 1 : 0, 0, 'kasa yetmezse karar alınmaz');

// müdavim hikâyesi ve yorum yanıtı
const eski2 = K.newCareer(t0) as any;
delete eski2.mudavimBolum;
c = K.migrate(eski2);
eq(Object.keys(c.mudavimBolum).length, 0, 'eski kayda hikâye alanı eklenir');
K.endShift(c, 5000, 'time', 'tag', t0, 0, bos({ bolum: { nuri: 4, kaan: 2 } }));
eq(c.mudavimBolum.nuri * 10 + c.mudavimBolum.kaan, 42, 'hikâye bölümleri kaydedildi');
K.endShift(c, 5000, 'baglandi', 'tag', t0, 0, bos({ bolum: { hans: 4 } }));
eq(c.mudavimBolum.hans, 3, 'ikramiyesi yanan son bölüm yeniden oynanır');
c.yorumlar.taxi = [
  { y: 2, ad: 'A', metin: 'm', semt: 'Şişli' },
  { y: 5, ad: 'B', metin: 'm' },
  { y: 5, ad: 'C', metin: 'm', etiket: 'kopru' },
  { y: 1, ad: 'D', metin: 'm' },
];
eq(
  K.yorumYanitla(c, 'taxi', 0, 'yapici', 'x')!.semt === 'Şişli' ? c.itibar['Şişli'] : -1,
  ECO.puan.yanitItibar,
  'yapıcı yanıt semt itibarı verir',
);
eq(K.yorumYanitla(c, 'taxi', 0, 'espri', 'x') === null ? 1 : 0, 1, 'aynı yoruma ikinci yanıt yok');
eq(K.yorumYanitla(c, 'taxi', 1, 'espri', 'x') === null ? 1 : 0, 1, 'etiketsiz 5 yıldıza yanıt yok');
eq(K.yorumYanitla(c, 'taxi', 2, 'espri', 'x')!.xp ? 1 : 0, 1, 'özel etiketli yoruma yanıt, XP');
eq(K.yorumYanitla(c, 'taxi', 3, 'yapici', 'x')!.xp ? 1 : 0, 1, 'semti yazılmamış eski yorumda XP');

console.log(fail ? `\n${fail} test başarısız` : '\nKariyer hesapları doğru');
process.exit(fail ? 1 : 0);

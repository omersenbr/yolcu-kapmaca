/* ================= ÇİZİMDEN 3D MODEL: 2.5D çizimler bire bir, sade kütlelerin üstüne yansıtılır =================
   Her çizim tek bir açıdan yapılmış (45°, 2:1). Çizimdeki binanın ölçüleri (KUTLELER, görsel pikseli) 3D kutu, çatı ve
   silindirlere çevrilir; her köşenin doku koordinatı o köşenin çizimdeki yeridir. Böylece varsayılan kamerada görünen
   şey çizimin kendisidir, kamera ve araç kıpırdadıkça gerçek derinlik oluşur.
   Kütlelerin dışında kalan ayrıntı (çanak anten, çamaşır, ağaç, minare ucu) çizimin düzleminde duran ince karta,
   arsa yere serilir. Kameraya bakmayan yüzler (dönen kamera) görünen yüzün aynasını alır. */
import * as T from 'three';
import { assetUrl, img, ready } from '../../core/assets';
import ARSA from '../../../data/arsa3d.json';
import { MANIFEST } from '../../sim/content';
import { BAK_C, BAK_S, type Kabart, dizinle, kabart } from './hacim';
import { type Parca, cozuldu, golgeMal, okunur, resimMal } from './malzeme';
import { evIsik } from './isik';

/** kutu: ön alt köşe (u, v), sol ve sağ uçların u’su, ön üst köşenin v’si; çatı isteğe bağlı */
interface Kutu {
  k: number[];
  /** kırma çatı: saçağın ön köşesi (u, v), sol u, sağ u, tepe v */
  kirma?: number[];
  /** eğik çatı: ön, sol ve sağ saçak köşelerinin v’leri */
  egik?: number[];
  /** beşik çatı: mahya x boyunca, sol yüzdeki üçgenin tepe v’si */
  besik?: number;
}
/** dönel kütle: eksenin u’su, sonra [yarı genişlik, v] halkaları (ilki yerde) */
interface Doner {
  d: number;
  p: number[][];
}
/** stadyum çanağı: çatı halkası, boşluk ve saha; her biri [orta u, orta v, x yarı boyu, z yarı boyu] (piksel) */
interface Canak {
  ust: number[];
  ic: number[];
  saha: number[];
  /** duvar yüksekliği (piksel) */
  h: number;
  /** yarım çanak (amfi): açı aralığı, derece */
  yay?: number[];
  /** köşelilik: 2 oval, 4 yuvarlatılmış, 8+ dikdörtgen */
  n: number;
}
/** arsa kenarında duvar ya da çit: [yükseklik, hangi kenarlar] */
interface Duvar {
  duvar: [number, 'dort' | 'on' | 'arka'];
}
/** direklerin üstünde yatay örtü: Kutu.k ile aynı ölçü, yalnız üst yüz */
interface Tavan {
  tavan: number[];
}
type Kutle = Kutu | Doner | Canak | Duvar | Tavan;
const kt = (...k: number[]): Kutu => ({ k }),
  dn = (d: number, ...p: number[][]): Doner => ({ d, p });

/* ---- ölçüler: çizimlerin üstünden alındı (piksel) ---- */
const EV: Record<string, Kutle[][]> = {
  apartman: [
    [kt(125, 221, 53, 201, 88)],
    [kt(127, 226, 55, 206, 86)],
    [kt(127, 227, 59, 196, 92)],
    [kt(128, 229, 55, 202, 95)],
  ],
  mahalle: [
    [{ k: [138, 183, 60, 212, 125], egik: [125, 55, 77] }],
    [{ k: [120, 191, 45, 206, 133], egik: [133, 72, 80] }],
    [{ k: [127, 187, 53, 203, 127], egik: [127, 60, 75] }],
    [{ k: [131, 185, 53, 210, 130], egik: [130, 63, 80] }],
  ],
  kiremit: [
    [{ k: [126, 226, 47, 211, 111], kirma: [126, 111, 41, 206, 5] }],
    [{ k: [131, 226, 57, 209, 98], kirma: [131, 98, 52, 213, 2] }],
    [{ k: [129, 226, 54, 205, 111], kirma: [124, 111, 47, 202, 18] }],
    [{ k: [130, 228, 56, 211, 102], kirma: [130, 102, 54, 208, 16] }],
  ],
  yali: [
    [{ k: [127, 202, 50, 208, 117], kirma: [125, 117, 30, 227, 4] }],
    [{ k: [130, 188, 58, 206, 114], kirma: [131, 114, 40, 225, 4] }],
    [{ k: [126, 200, 56, 200, 111], kirma: [125, 111, 48, 206, 15] }],
    [{ k: [130, 195, 58, 205, 108], kirma: [130, 108, 52, 208, 14] }],
  ],
  blok: [
    [kt(125, 232, 47, 207, 97)],
    [kt(129, 232, 41, 217, 106)],
    [kt(122, 222, 68, 149, 155), kt(187, 182, 125, 227, 108), kt(68, 185, 30, 165, 100)],
    [kt(130, 224, 42, 218, 112)],
  ],
};
/** eski yalıların çatı tepesi (v) */
const YALI_TEPE = [139, 147, 149, 146, 151, 149, 148, 145, 141, 143, 147, 139, 142, 146, 145, 145];
/* eski (küçük) çizimler: yeni çizimlerin ardından gelir, 2.5D’deki gibi arada bir görünür */
const tekrar = (n: number, f: (i: number) => Kutle[]) => Array.from({ length: n }, (_, i) => f(i + 4)),
  bahceDuvari: Duvar = { duvar: [17, 'dort'] };
EV.apartman.push(...tekrar(16, () => [kt(129, 248, 90, 168, 181)]));
EV.kiremit.push(...tekrar(16, () => [{ k: [131, 257, 77, 184, 189], kirma: [131, 189, 73, 187, 133] }]));
// ön köşe, sol ve sağ uç
EV.yali.push(
  ...[
    [138, 78, 183],
    [142, 87, 183],
    [138, 84, 184],
    [133, 80, 185],
    [133, 79, 187],
    [142, 82, 184],
    [142, 83, 187],
    [127, 81, 184],
    [135, 82, 184],
    [132, 79, 183],
    [135, 77, 184],
    [133, 80, 186],
    [133, 78, 186],
    [142, 82, 184],
    [142, 82, 184],
    [142, 78, 185],
  ].map(([f, l, r], i): Kutle[] => [{ k: [f, 258, l, r, 193], kirma: [f, 193, l - 3, r + 4, YALI_TEPE[i]] }]),
);
EV.mahalle.push(
  ...tekrar(16, (i): Kutle[] => {
    if (i === 7) return [{ k: [131, 217, 88, 175, 188], kirma: [131, 188, 85, 177, 146] }, bahceDuvari];
    if (i === 15) return [{ k: [120, 216, 88, 163, 184], besik: 160 }, bahceDuvari];
    if (i === 17) return [kt(130, 212, 92, 163, 182), bahceDuvari];
    if (i === 18) return [kt(125, 218, 93, 163, 170), bahceDuvari];
    if (i === 19) return [{ k: [128, 217, 93, 165, 167], besik: 143 }, bahceDuvari];
    return [kt(118, 215, 89, 158, 187), kt(150, 212, 118, 174, 187), bahceDuvari];
  }),
  ...tekrar(16, (j): Kutle[] => {
    const i = j + 16;
    if ([25, 30, 31, 33].includes(i)) return [kt(131, 231, 86, 175, 168), ...(i === 25 ? [] : [bahceDuvari])];
    return [{ k: [130, 232, 84, 175, 174], besik: 149 }];
  }),
);
EV.blok.push(
  [kt(129, 258, 73, 185, 167)],
  [kt(131, 258, 73, 189, 184), kt(152, 247, 98, 184, 142), kt(141, 238, 109, 159, 115)],
  [kt(105, 258, 47, 210, 223), kt(170, 251, 74, 208, 216)],
  [kt(86, 259, 62, 190, 202), kt(158, 254, 68, 180, 197)],
  [kt(131, 258, 88, 171, 151)],
  [dn(110, [43, 223], [43, 140], [35, 140], [35, 121], [1, 121]), kt(155, 258, 117, 192, 207)],
  [kt(130, 258, 75, 185, 160)],
  [kt(147, 258, 76, 182, 161)],
  [kt(86, 233, 57, 145, 150), kt(170, 242, 130, 197, 162), kt(138, 258, 111, 165, 181)],
);
/** arsanın çizimdeki köşeleri: sol, alt, sağ */
const TABAN: Record<string, number[]> = {
  apartman: [0, 184, 128, 257, 256, 184],
  mahalle: [2, 175, 131, 247, 259, 175],
  kiremit: [2, 184, 130, 257, 258, 184],
  yali: [2, 184, 130, 257, 258, 184],
  blok: [1, 184, 128, 257, 256, 184],
};
const SIMGELER: Record<string, Kutle[]> = {
  'Galata Kulesi': [
    dn(168, [49, 361], [49, 203], [54, 200], [54, 145], [48, 132], [47, 120], [1, 24]),
    kt(38, 362, 2, 62, 290),
    kt(62, 345, 32, 92, 255),
    kt(285, 366, 250, 330, 292),
    kt(242, 338, 218, 272, 248),
  ],
  'Kız Kulesi': [
    dn(206, [29, 222], [29, 150], [30, 140], [24, 134], [24, 116], [20, 100], [12, 88], [12, 80], [3, 74], [1, 12]),
    { k: [235, 278, 160, 298, 240], egik: [240, 205, 206] },
  ],
  'Çamlıca Kulesi': [
    dn(
      190,
      [30, 342],
      [20, 295],
      [21, 262],
      [14, 215],
      [16, 188],
      [26, 168],
      [26, 148],
      [18, 132],
      [12, 120],
      [5, 112],
      [3, 50],
      [1, 0],
    ),
  ],
  'Rumeli Hisarı': [
    dn(95, [32, 178], [32, 110], [30, 100], [1, 62]),
    dn(311, [29, 105], [29, 50], [27, 40], [1, 0]),
    dn(320, [25, 272], [25, 215], [18, 210], [18, 197]),
    dn(219, [14, 342], [14, 293], [13, 285], [1, 268]),
  ],
  Ayasofya: [
    kt(243, 390, 60, 430, 335),
    kt(248, 345, 138, 362, 215),
    dn(250, [57, 262], [57, 172], [54, 155], [40, 134], [20, 122], [1, 117]),
    dn(75, [9, 262], [8, 135], [6, 112], [1, 70]),
    dn(245, [8, 230], [8, 62], [6, 40], [1, 2]),
    dn(418, [9, 262], [8, 155], [6, 130], [1, 90]),
    dn(267, [10, 352], [8, 240], [6, 222], [1, 185]),
  ],
  'Sultanahmet Camii': [
    kt(160, 336, 62, 318, 282),
    kt(268, 398, 160, 435, 352),
    dn(190, [48, 262], [48, 182], [44, 163], [34, 142], [18, 129], [1, 122]),
    dn(68, [9, 283], [6, 230], [6, 110], [1, 70]),
    dn(215, [8, 215], [7, 45], [1, 0]),
    dn(316, [8, 225], [7, 90], [1, 46]),
    dn(427, [8, 306], [6, 240], [6, 175], [1, 138]),
    dn(268, [10, 398], [7, 345], [6, 280], [1, 240]),
  ],
  'Topkapı Sarayı': [
    dn(335, [25, 182], [25, 118], [23, 78], [1, 5]),
    dn(308, [13, 316], [13, 256], [1, 202]),
    dn(363, [15, 283], [15, 226], [1, 180]),
    kt(222, 328, 52, 285, 292),
    kt(205, 240, 163, 248, 202),
    dn(205, [27, 215], [27, 185], [18, 168], [1, 158]),
  ],
  'Dolmabahçe Sarayı': [kt(225, 182, 140, 300, 96), kt(150, 225, 98, 192, 165), kt(340, 118, 282, 381, 60)],
  'Rams Park': [{ ust: [264, 126, 120, 120], ic: [268, 114, 62, 57], saha: [278, 157, 38, 30], h: 70, n: 4 }],
  'Tüpraş Stadyumu': [
    { ust: [251, 123, 128, 128], ic: [251, 118, 76, 76], saha: [245, 153, 45, 34], h: 64, n: 2 },
    kt(330, 303, 318, 345, 235),
    kt(405, 243, 390, 420, 178),
  ],
  'Şükrü Saracoğlu Stadyumu': [
    { ust: [260, 128, 109, 109], ic: [259, 125, 71, 54], saha: [270, 168, 48, 26], h: 67, n: 6 },
  ],
  'Başakşehir Fatih Terim Stadyumu': [
    { ust: [245, 115, 106, 106], ic: [243, 107, 60, 53], saha: [247, 152, 35, 22], h: 65, n: 4 },
  ],
  'Atatürk Olimpiyat Stadı': [
    { ust: [250, 263, 148, 148], ic: [250, 263, 141, 141], saha: [252, 287, 101, 101], h: 22, n: 2 },
  ],
  'Harbiye Açıkhava': [
    { ust: [276, 151, 105, 105], ic: [276, 151, 100, 100], saha: [291, 186, 42, 42], h: 24, n: 2, yay: [78, 296] },
    kt(413, 190, 283, 425, 136),
  ],
  'KüçükÇiftlik Park': [kt(385, 186, 275, 415, 172)],
  'Volkswagen Arena': [kt(278, 308, 100, 446, 208)],
  'Zorlu PSM': [
    kt(222, 380, 24, 460, 350),
    kt(78, 268, 40, 115, 165),
    kt(162, 207, 132, 202, 93),
    kt(290, 146, 253, 327, 36),
    kt(406, 222, 369, 442, 120),
  ],
  'Taksim Meydanı': [
    kt(106, 210, 27, 250, 142),
    kt(412, 182, 328, 470, 148),
    kt(262, 235, 248, 277, 178),
    dn(402, [26, 145], [26, 98], [18, 78], [1, 64]),
    dn(343, [5, 118], [4, 30], [1, 8]),
    dn(463, [6, 148], [4, 40], [1, 10]),
    dn(409, [7, 180], [4, 70], [1, 46]),
  ],
  'Esenler Otogarı': [kt(275, 374, 45, 497, 312)],
  'Maslak gökdelenleri': [
    kt(193, 418, 148, 233, 288),
    kt(190, 395, 160, 227, 232),
    kt(97, 360, 30, 143, 322),
    kt(82, 322, 42, 117, 155),
    kt(188, 282, 155, 222, 50),
    kt(265, 366, 232, 293, 220),
    kt(345, 330, 303, 370, 118),
    dn(120, [24, 262], [25, 108]),
  ],
  'Havalimanı terminali': [
    kt(425, 398, 155, 560, 355),
    dn(605, [30, 268], [24, 200], [26, 130], [34, 62], [34, 30], [20, 8], [1, 0]),
  ],
};
SIMGELER['Ataşehir finans merkezi'] = SIMGELER['Maslak gökdelenleri'];
export const simgeVar = (ad: string) => !!SIMGELER[ad];
/** çizimi olmayan alan, çizimi olan benzerini kullanır */
const simgeResim = (ad: string) =>
  MANIFEST.landmarks_iso.yapilar[ad === 'Ataşehir finans merkezi' ? 'Maslak gökdelenleri' : ad];

/* ---- izdüşüm: arsa kareleri + yükseklik → çizim pikseli ---- */
export class Iz {
  /** px: 1 kare X, 1 kare Z, 1 kare yükseklik */
  constructor(
    public ox: number,
    public oy: number,
    public ex: number[],
    public ez: number[],
    public ky: number,
  ) {}
  /** taban köşelerinden: sol (−w/2, −h/2), alt (−w/2, +h/2), sağ (+w/2, +h/2) */
  static taban([xl, yl, xb, yb, xr, yr]: number[], w = 1, h = 1) {
    const ez = [(xb - xl) / h, (yb - yl) / h],
      ex = [(xr - xb) / w, (yr - yb) / w];
    return new Iz((xl + xr) / 2, (yl + yr) / 2, ex, ez, ((ex[0] + ez[0]) / 2) * 1.2247);
  }
  uv(x: number, y: number, z: number): number[] {
    return [this.ox + x * this.ex[0] + z * this.ez[0], this.oy + x * this.ex[1] + z * this.ez[1] - y * this.ky];
  }
  /** oyunun kamerasıyla birebir örtüşen izdüşüm: (u, v) noktası zeminin (x, z) noktasına oturur; g: bir karenin
      çizimdeki yatay pikseli, s: çizimin ekranda dikey ölçeği (1: olduğu gibi) */
  static tam(u: number, v: number, x: number, z: number, g: number, s = 1) {
    const e = (g * BAK_S) / s;
    return new Iz(u - (x + z) * g, v + (x - z) * e, [g, -e], [g, e], (g * Math.SQRT2 * BAK_C) / s);
  }
  /** yerdeki nokta */
  yer(u: number, v: number): number[] {
    const a = u - this.ox,
      b = v - this.oy,
      D = this.ex[0] * this.ez[1] - this.ez[0] * this.ex[1];
    return [(a * this.ez[1] - b * this.ez[0]) / D, (b * this.ex[0] - a * this.ex[1]) / D];
  }
}
export interface Plan {
  /** örtme ve gölge kutuları: x0, z0, x1, z1, yükseklik (model karesi) */
  kutular: number[][];
}
type V = number[];
/** model kurucu: köşeler + doku pikseli; mask: kütlelerin çizimde kapladığı yer */
/** kameraya doğru birim yön ve bir noktanın kameraya yakınlığı */
const BAKIS: V = [-BAK_C * Math.SQRT1_2, BAK_S, BAK_C * Math.SQRT1_2],
  yakinlik = (a: V) => a[0] * BAKIS[0] + a[1] * BAKIS[1] + a[2] * BAKIS[2],
  /** yere serili çizimin zemine uzaklığı */
  YERDE = 0.028;
class Yapici {
  p: number[] = [];
  uv: number[] = [];
  tip: number[] = [];
  /** yalnız kabartılmış parçalarda: yüzey yönü (ışık bandı buna göre) */
  nor: number[] = [];
  on: V[][] = []; // önden görünen yüzlerin izdüşümü (maske)
  /** aynı yüzlerin köşelerinde kameraya yakınlık */
  der: number[][] = [];
  constructor(
    /** kütlelerin ölçüldüğü izdüşüm */
    public iz: Iz,
    /** kameranın izdüşümü: çizimin ekrandaki yeri */
    public tam: Iz,
    private sx: number,
    private sy: number,
    private W: number,
    private H: number,
  ) {}
  /** aynı çizimden boş kurucu */
  ayni() {
    return new Yapici(this.iz, this.tam, this.sx, this.sy, this.W, this.H);
  }
  kose(q: V, px: V, tip: number) {
    this.p.push(q[0], q[1], q[2]);
    this.uv.push((this.sx + px[0]) / this.W, 1 - (this.sy + px[1]) / this.H);
    this.tip.push(tip);
  }
  /** kütlenin dışbükey yüzü: yalnız derinliği kullanılır (cephe) */
  yuz(q: V[]) {
    this.on.push(q.map((a) => this.iz.uv(a[0], a[1], a[2])));
    this.der.push(q.map(yakinlik));
  }
  /** çizim noktasındaki en öndeki yüzün derinliği; yüz yoksa −∞ */
  onde(u: number, v: number) {
    let en = -Infinity;
    this.on.forEach((q, k) => {
      // nokta çokgenin içinde mi (iki yönde de olabilir)
      let art = 0,
        eks = 0;
      q.forEach((a, i) => {
        const b = q[(i + 1) % q.length],
          c = (b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0]);
        if (c > 0) art++;
        else if (c < 0) eks++;
      });
      if (art && eks) return;
      const d = this.der[k],
        [a, b] = q,
        c = q[q.length - 1],
        D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(D) < 1) return;
      const s = ((u - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (v - a[1])) / D,
        t = ((b[0] - a[0]) * (v - a[1]) - (u - a[0]) * (b[1] - a[1])) / D;
      en = Math.max(en, d[0] + s * (d[1] - d[0]) + t * (d[q.length - 1] - d[0]));
    });
    return en;
  }
  /** en yakın kütle kenarının derinliği: saçak, anten, minare ucu gibi kütle dışında kalan çizim */
  kenarda(u: number, v: number) {
    let en = Infinity,
      d = -Infinity;
    this.on.forEach((q, i) =>
      q.forEach((a, j) => {
        const j1 = (j + 1) % q.length,
          b = q[j1],
          ex = b[0] - a[0],
          ey = b[1] - a[1],
          t = Math.max(0, Math.min(1, ((u - a[0]) * ex + (v - a[1]) * ey) / (ex * ex + ey * ey || 1))),
          m = Math.hypot(a[0] + ex * t - u, a[1] + ey * t - v),
          y = this.der[i][j] + (this.der[i][j1] - this.der[i][j]) * t;
        if (m < en - 0.5 || (m < en + 0.5 && y > d)) {
          en = Math.min(en, m);
          d = y;
        }
      }),
    );
    return d;
  }
  /** çizim noktasının dünyadaki yeri: ekranda tam yerinde, y kadar yakınlıkta; hiçbir zaman zeminin altında değil */
  nokta(u: number, v: number, y: number): V {
    const [x, z] = this.tam.yer(u, v),
      k = Math.max(YERDE, y - yakinlik([x, 0, z]));
    return [x + BAKIS[0] * k, BAKIS[1] * k, z + BAKIS[2] * k];
  }
  /** çizimin kutusunu kabartır (hacim.ts); tip: 1 durur, 5 rüzgârda sallanır */
  kabart(mk: Mk, o: Kabart, zemin: number, tip = 1) {
    const iz = this.tam,
      r = Math.SQRT1_2,
      [x0, z0] = iz.yer((o.kutu[0] + o.kutu[2]) / 2, zemin),
      dd = z0 - x0;
    while (this.nor.length < this.p.length) this.nor.push(0);
    kabart(
      mk.alfa,
      {
        yer: (u, v) => {
          const X = (u - iz.ox - dd * iz.ez[0]) / (iz.ex[0] + iz.ez[0]),
            Z = X + dd;
          return [X, 0.016 + (iz.uv(X, 0, Z)[1] - v) / iz.ky, Z];
        },
        sag: [r, 0, r],
        yukari: [BAK_S * r, BAK_C, -BAK_S * r],
        bak: BAKIS,
        olcek: (iz.ex[0] + iz.ez[0]) * r,
      },
      o,
      (q, px, n) => {
        this.kose(q, px, tip);
        this.nor.push(n[0], n[1], n[2]);
      },
    );
  }
  bitir() {
    const g = new T.BufferGeometry();
    if (this.nor.length) {
      while (this.nor.length < this.p.length) this.nor.push(0);
      g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
    }
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aTip', new T.Float32BufferAttribute(this.tip, 1));
    return g;
  }
}
/** kutunun yerdeki dikdörtgeni ve yüksekliği */
function kutuCoz(iz: Iz, [u, v, ul, ur, vt]: number[]) {
  const [x0, z1] = iz.yer(u, v),
    z0 = z1 - (u - ul) / iz.ez[0],
    x1 = x0 + (ur - u) / iz.ex[0];
  return { x0, x1, z0, z1, h: (v - vt) / iz.ky };
}
function planla(iz: Iz, K: Kutle[]): Plan {
  const kutular: number[][] = [];
  for (const q of K) {
    if ('duvar' in q || 'tavan' in q) continue;
    if ('ust' in q) {
      const c = canakCoz(iz, q);
      kutular.push([c.x - c.ax, c.z - c.bz, c.x + c.ax, c.z + c.bz, c.h]);
    } else if ('k' in q) {
      const b = kutuCoz(iz, q.k),
        tepe = q.kirma ? (iz.uv((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2)[1] - q.kirma[4]) / iz.ky : b.h;
      kutular.push([b.x0, b.z0, b.x1, b.z1, q.kirma ? (b.h + tepe) / 2 : b.h * (q.egik || q.besik ? 1.1 : 1)]);
    } else {
      const [x, z] = iz.yer(q.d, q.p[0][1]),
        r = q.p[0][0] / (iz.ex[0] * Math.SQRT2);
      kutular.push([x - r, z - r, x + r, z + r, ((q.p[0][1] - q.p[q.p.length - 1][1]) / iz.ky) * 0.8]);
    }
  }
  return { kutular };
}
/** çanağın yerdeki ortası, yarı boyları ve yüksekliği (kare) */
function canakCoz(iz: Iz, q: Canak) {
  const [x, z] = iz.yer(q.ust[0], q.ust[1] + q.h);
  return { x, z, ax: q.ust[2] / iz.ex[0], bz: q.ust[3] / iz.ez[0], h: q.h / iz.ky };
}
function canak(y: Yapici, q: Canak) {
  const iz = y.iz,
    c = canakCoz(iz, q),
    n = 40,
    hs = Math.max(0.03, (q.ust[1] + q.h - q.saha[1]) / iz.ky), // sahanın çizimdeki yüksekliği
    halka = ([u, v, a, b]: number[], h: number, kose: number, yer = h): V[] => {
      const [x, z] = iz.yer(u, v + h * iz.ky);
      return Array.from({ length: n }, (_, i) => {
        const t = (i / n) * Math.PI * 2,
          ct = Math.cos(t),
          st = Math.sin(t),
          f = (w: number) => Math.sign(w) * Math.abs(w) ** (2 / kose);
        return [x + (f(ct) * a) / iz.ex[0], yer, z + (f(st) * b) / iz.ez[0]];
      });
    },
    U = halka(q.ust, c.h, q.n),
    I = halka(q.ic, c.h, Math.max(q.n, 2)),
    F = halka(q.saha, hs, q.n > 2 ? 10 : 2),
    A = U.map(([a, , b]): V => [a, 0, b]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      aci = ((i + 0.5) / n) * 360;
    if (q.yay && (aci < q.yay[0] || aci > q.yay[1])) continue;
    y.yuz([A[j], A[i], U[i], U[j]]);
    y.yuz([U[j], U[i], I[i], I[j]]);
    y.yuz([I[j], I[i], F[i], F[j]]);
  }
}
function duvarlar(y: Yapici, [hpx, hangi]: [number, string]) {
  const h = hpx / y.iz.ky,
    e = 0.49,
    K: V[] = [
      [-e, 0, -e],
      [-e, 0, e],
      [e, 0, e],
      [e, 0, -e],
    ],
    ust = (a: V): V => [a[0], h, a[2]];
  for (let i = 0; i < 4; i++) {
    const on = i < 2; // 0: −x, 1: +z kenarı kameraya yakın
    if ((hangi === 'on' && !on) || (hangi === 'arka' && on)) continue;
    const a = K[i],
      b = K[(i + 1) % 4];
    y.yuz([a, b, ust(b), ust(a)]);
  }
}
function kutleler(y: Yapici, K: Kutle[]) {
  const iz = y.iz;
  for (const q of K) {
    if ('ust' in q) {
      canak(y, q);
      continue;
    }
    if ('duvar' in q) {
      duvarlar(y, q.duvar);
      continue;
    }
    if ('tavan' in q) {
      const { x0, x1, z0, z1, h } = kutuCoz(iz, q.tavan),
        Q: V[] = [
          [x0, h, z1],
          [x1, h, z1],
          [x1, h, z0],
          [x0, h, z0],
        ];
      y.yuz(Q);
      continue;
    }
    if ('k' in q) {
      const { x0, x1, z0, z1, h } = kutuCoz(iz, q.k),
        cx = (x0 + x1) / 2,
        cz = (z0 + z1) / 2;
      // köşe yükseklikleri: ön (x0,z1), sol (x0,z0), sağ (x1,z1), arka
      let hF = h,
        hL = h,
        hR = h;
      if (q.egik) {
        hF = (iz.uv(x0, 0, z1)[1] - q.egik[0]) / iz.ky;
        hL = (iz.uv(x0, 0, z0)[1] - q.egik[1]) / iz.ky;
        hR = (iz.uv(x1, 0, z1)[1] - q.egik[2]) / iz.ky;
      }
      const hB = hL + hR - hF;
      y.yuz([
        [x0, 0, z0],
        [x0, 0, z1],
        [x0, hF, z1],
        [x0, hL, z0],
      ]);
      y.yuz([
        [x0, 0, z1],
        [x1, 0, z1],
        [x1, hR, z1],
        [x0, hF, z1],
      ]);
      if (q.besik) {
        const o = 0.03,
          P = (iz.uv(x0, 0, cz)[1] - q.besik) / iz.ky;
        y.yuz([
          [x0, h, z0],
          [x0, h, z1],
          [x0, P, cz],
        ]);
        y.yuz([
          [x0 - o, h, z1 + o],
          [x1 + o, h, z1 + o],
          [x1 + o, P, cz],
          [x0 - o, P, cz],
        ]);
        y.yuz([
          [x1 + o, h, z0 - o],
          [x0 - o, h, z0 - o],
          [x0 - o, P, cz],
          [x1 + o, P, cz],
        ]);
        continue;
      }
      if (!q.kirma) {
        const o = q.egik ? 0.035 : 0; // saçak
        y.yuz([
          [x0 - o, hF, z1 + o],
          [x1 + o, hR, z1 + o],
          [x1 + o, hB, z0 - o],
          [x0 - o, hL, z0 - o],
        ]);
        continue;
      }
      const [ue, ve, ul, ur, vt] = q.kirma,
        a = (ur - ue) / iz.ex[0] / 2,
        b = (ue - ul) / iz.ez[0] / 2,
        E = (iz.uv(cx - a, 0, cz + b)[1] - ve) / iz.ky,
        Tp = [cx, (iz.uv(cx, 0, cz)[1] - vt) / iz.ky, cz],
        F = [cx - a, E, cz + b],
        L = [cx - a, E, cz - b],
        Rr = [cx + a, E, cz + b],
        B = [cx + a, E, cz - b];
      y.yuz([L, F, Tp]);
      y.yuz([F, Rr, Tp]);
      y.yuz([Rr, B, Tp]);
      y.yuz([B, L, Tp]);
    } else {
      const [x, z] = iz.yer(q.d, q.p[0][1]),
        n = q.p[0][0] > 15 ? 18 : 8,
        kr = iz.ex[0] * Math.SQRT2,
        H = q.p.map(([r, v]) => [r / kr, (q.p[0][1] - v) / iz.ky]);
      for (let i = 0; i < n; i++) {
        const t0 = (i / n) * Math.PI * 2 + Math.PI / 4,
          t1 = ((i + 1) / n) * Math.PI * 2 + Math.PI / 4,
          c0 = [Math.sin(t0), Math.cos(t0)],
          c1 = [Math.sin(t1), Math.cos(t1)];
        for (let j = 0; j < H.length - 1; j++) {
          const [r0, y0] = H[j],
            [r1, y1] = H[j + 1];
          y.yuz([
            [x + c0[0] * r0, y0, z + c0[1] * r0],
            [x + c1[0] * r0, y0, z + c1[1] * r0],
            [x + c1[0] * r1, y1, z + c1[1] * r1],
            [x + c0[0] * r1, y1, z + c0[1] * r1],
          ]);
        }
      }
    }
  }
}
/** hücrenin saydamlığı; W, H: sayfanın küçük boyu */
function maske(im: HTMLImageElement, sx: number, sy: number, w: number, h: number, W: number, H: number) {
  const d = okunur(im, W, H).getImageData(sx, sy, w, h).data;
  return {
    alfa: (u: number, v: number) =>
      u < 0 || v < 0 || u >= w || v >= h ? 0 : d[(Math.floor(v) * w + Math.floor(u)) * 4 + 3],
  };
}
type Mk = ReturnType<typeof maske>;
/** Cephe: çizimin kendisi, küçük gözlere bölünmüş. Kamera sabit olduğu için her göz ekranda çizimdeki yerindedir;
    kütlelerden yalnız derinlik alınır (önünden geçen araç önde, arkasından geçen arkada kalır).
    taban: arsanın köşeleri; içinde kütle olmayan yer zemindir. kirp: arsanın alt kenarından aşağısı çizilmez;
    pencere: dokuda bu hücreye ayrılan yer (sol, üst, sağ, alt) */
function cephe(
  y: Yapici,
  mk: Mk,
  w: number,
  h: number,
  ad: number,
  { taban, kirp, pencere, tip = 1 }: { taban?: number[]; kirp?: boolean; pencere?: number[]; tip?: number } = {},
) {
  const [xl, yl, xb, yb, xr, yr] = taban || [0, 0, w / 2, 0, w, 0],
    us = [0],
    alt = (u: number) =>
      u < xb ? yl + ((yb - yl) * (u - xl)) / (xb - xl || 1) : yb + ((yr - yb) * (u - xb)) / (xr - xb || 1),
    yu = yl + yr - yb, // arsanın arka köşesi
    xu = xl + xr - xb,
    ust = (u: number) =>
      u < xu ? yl + ((yu - yl) * (u - xl)) / (xu - xl || 1) : yu + ((yr - yu) * (u - xu)) / (xr - xu || 1);
  // alt köşe bir göz sınırına denk gelsin
  for (let u = xb % ad || ad; u < w; u += ad) us.push(u);
  us.push(w);
  const nv = Math.ceil(h / ad),
    N = us.length,
    kose = new Map<number, [V, V]>(),
    al = (i: number, j: number): [V, V] => {
      const k = j * N + i;
      let o = kose.get(k);
      if (!o) {
        let u = us[i],
          v = kirp ? Math.min(h, j * ad, alt(u)) : Math.min(h, j * ad);
        if (pencere) {
          u = Math.max(pencere[0], Math.min(pencere[2], u));
          v = Math.max(pencere[1], Math.min(pencere[3], v));
        }
        let d = y.onde(u, v);
        if (d === -Infinity && (!taban || u < xl || u > xr || v < ust(u))) d = y.kenarda(u, v);
        kose.set(k, (o = [y.nokta(u, v, d), [u, v]]));
      }
      return o;
    };
  for (let i = 0; i < N - 1; i++)
    for (let j = 0; j < nv; j++) {
      let dolu = false;
      for (let u = Math.floor(us[i]); u < us[i + 1] && !dolu; u++)
        for (let v = j * ad; v < Math.min(h, j * ad + ad); v++) if (mk.alfa(u, v) > 30) dolu = true;
      if (!dolu) continue;
      const q = [al(i, j + 1), al(i + 1, j + 1), al(i + 1, j), al(i, j)];
      if (q[0][1][1] <= q[3][1][1] && q[1][1][1] <= q[2][1][1]) continue;
      if (q[0][1][0] >= q[1][1][0]) continue;
      for (const t of [0, 1, 2, 0, 2, 3]) y.kose(q[t][0], q[t][1], tip);
    }
}
/** gece yanan camlar: çizimdeki cam dörtgeni duvarın hemen önünde */
function camlar(y: Yapici, P: number[][]) {
  P.forEach(([u, v, w, h, s], i) => {
    // cam yamuktur: duvarın eğimiyle kayar
    const E = s < 0 ? y.iz.ez : y.iz.ex,
      q = [
        [-0.5, 0.5],
        [0.5, 0.5],
        [0.5, -0.5],
        [-0.5, -0.5],
      ].map(([a, b]): V => [u + a * w, v + b * h + (a * w * E[1]) / E[0]]),
      d = q.map((a) => Math.max(y.onde(a[0], a[1]), y.kenarda(a[0], a[1])) + 0.03);
    for (const t of [0, 1, 2, 0, 2, 3]) y.kose(y.nokta(q[t][0], q[t][1], d[t]), q[t], 10 + i);
  });
}
/** yanan camların halesi ve evin önüne düşen ışık (isik.ts → evIsik) */
function camIsigi(y: Yapici, P: number[][]): Parca {
  const p: number[] = [],
    uv: number[] = [],
    tip: number[] = [],
    dort = (q: V[], no: number) => {
      for (const t of [0, 1, 2, 0, 2, 3]) {
        p.push(...q[t]);
        uv.push(t === 1 || t === 2 ? 1 : -1, t > 1 ? 1 : -1);
        tip.push(no);
      }
    };
  P.forEach(([u, v, w, h, s], i) => {
    const E = s < 0 ? y.iz.ez : y.iz.ex,
      d = Math.max(y.onde(u, v), y.kenarda(u, v)) + 0.09,
      // hale camın dört yanına eşit taşar
      tx = 1 + (1.5 * Math.max(w, h * 0.7)) / w,
      ty = 1 + (1.5 * Math.max(w, h * 0.7)) / h;
    dort(
      [
        [-0.5, 0.5],
        [0.5, 0.5],
        [0.5, -0.5],
        [-0.5, -0.5],
      ].map(([a, b]) => {
        const x = a * w * tx;
        return y.nokta(u + x, v + b * h * ty + (x * E[1]) / E[0], d);
      }),
      10 + i,
    );
  });
  // yerde: kameraya bakan iki cephenin önü
  dort(
    [
      [-1.05, 1.05],
      [0.85, 1.05],
      [0.85, -0.85],
      [-1.05, -0.85],
    ].map(([a, b]) => [a, 0.05, b]),
    9,
  );
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('aTip', new T.Float32BufferAttribute(tip, 1));
  return { geo: g, mal: evIsik, malSaydam: evIsik, sira: 9 };
}
/** ekranda sağ-sol ayna: (x, z) → (−z, −x) */
export function aynala(g: T.BufferGeometry) {
  const p = g.attributes.position.array as Float32Array,
    u = g.attributes.uv.array as Float32Array,
    t = g.attributes.aTip.array as Float32Array,
    yon = [p, ...(g.attributes.normal ? [g.attributes.normal.array as Float32Array] : [])];
  for (const d of yon) for (let i = 0; i < d.length; i += 3) [d[i], d[i + 2]] = [-d[i + 2], -d[i]];
  // yön ters döndü: üçgenlerin 2. ve 3. köşesi yer değiştirir
  for (let i = 0; i < t.length; i += 3) {
    const a = i + 1,
      b = i + 2;
    for (const d of yon) for (let k = 0; k < 3; k++) [d[a * 3 + k], d[b * 3 + k]] = [d[b * 3 + k], d[a * 3 + k]];
    for (let k = 0; k < 2; k++) [u[a * 2 + k], u[b * 2 + k]] = [u[b * 2 + k], u[a * 2 + k]];
    [t[a], t[b]] = [t[b], t[a]];
  }
  return g;
}

/** ayakta duran tek nesne (masa, ağaç, satıcı): dibinden yere basar, çizimi kabartılır */
function nesne(y: Yapici, mk: Mk, [a, b, d, e, zemin]: number[]) {
  y.kabart(mk, { kutu: [a, b, d, e], ad: 9, kalin: 26, arka: 'yok' }, zemin ?? e);
}

/* ---- dokular: 3D’de iki kat büyütülmüş çizim (assets/hd); inene kadar, yoksa hep, küçüğü ---- */
export type Model = Parca[] & { bekle?: HTMLImageElement[]; kucuk?: HTMLImageElement };
const hdYol = (yol: string, ek = '') => yol.replace('assets/', 'assets/hd/').replace('.webp', ek + '.webp');
/** görsel indi ve açıldı (ya da hiç inemeyecek) */
export const hazirMi = (im: HTMLImageElement) => im.complete && (!ready(im) || cozuldu(im));
/** inmişse büyük görsel; iniyorsa sıraya yazılır, yoksa null */
export function hd(yol: string, bekle: HTMLImageElement[]) {
  if (!assetUrl(yol)) return null;
  const im = img(yol);
  if (hazirMi(im)) return ready(im) ? im : null;
  bekle.push(im);
  return null;
}
const model = (p: Parca[], bekle: HTMLImageElement[], kucuk: HTMLImageElement): Model =>
  Object.assign(p, bekle.length ? { bekle, kucuk } : {});

/* ---- evler, ağaçlar, bahçeler ---- */
/** ağaç sayfasının satırlarında yaprak kütlesinin ortası (hücre boyunun payı); servi dik durur */
const AGAC_ORTA = [0.42, undefined, 0.26, 0.42];
export const cesit = (cat: string): number =>
  EV[cat] ? EV[cat].length : MANIFEST.sprites_iso[cat] ? MANIFEST.sprites_iso[cat].count : 0;
export const evIz = (cat: string, i: number) => {
  const S = MANIFEST.sprites_iso[cat];
  if (TABAN[cat] && i < S.yeni) return Iz.taban(TABAN[cat]);
  const al = (v: any, d: number) => (Array.isArray(v) ? v[i] : (v ?? d)),
    w = S.w[i],
    alt = S.ch - 2 - (cat === 'agac' ? 0 : w * al(S.kaide, 0.05));
  // ağaçta gövdenin dibi yerin ortası
  // 2.5D’deki boy: en geniş ağaç 1,15 kare
  if (cat === 'agac') {
    const g = (Math.max(...S.w) * Math.SQRT2) / 1.15;
    return Iz.taban([S.cw / 2 - g / 2, alt - 6, S.cw / 2, alt - 6 + g / 4, S.cw / 2 + g / 2, alt - 6]);
  }
  return Iz.taban([S.cw / 2 - w / 2, alt - w / 4, S.cw / 2, alt, S.cw / 2 + w / 2, alt - w / 4]);
};
/** ev, ağaç, bahçe: çizimin ekrandaki yeri. Arsanın alt köşesi karenin alt köşesine oturur; ağaçta gövdenin dibi ortaya */
export function evTam(cat: string, i: number): Iz {
  const A = evIz(cat, i),
    g = (A.ex[0] + A.ez[0]) / 2;
  if (cat === 'agac') return Iz.tam(A.ox, A.oy, 0, 0, g);
  const [u, v] = A.uv(-0.5, 0, 0.5);
  // bahçe ve tezgâh sayfaları 2:1’e düzeltilmişti: ekranda kendi eğimine açılır
  return Iz.tam(u, v, -0.5, 0.5, g, (ARSA as any)[cat] ? BAK_S / 0.5 : 1);
}
const koseler = (iz: Iz, w = 1, h = 1) => [
  ...iz.uv(-w / 2, 0, -h / 2),
  ...iz.uv(-w / 2, 0, h / 2),
  ...iz.uv(w / 2, 0, h / 2),
];
/** bahçe ve tezgâhın kütleleri (data/arsa3d.json) */
function arsaKutle(cat: string, i: number): Kutle[] {
  const A = (ARSA as any)[cat],
    K: Kutle[] = [];
  if (A.kutu[i]) K.push(A.kutu[i]);
  if (A.duvar[i]) K.push({ duvar: A.duvar[i] });
  if (A.tavan[i]) K.push({ tavan: A.tavan[i] });
  return K;
}
export const evPlan = (cat: string, i: number): Plan => (EV[cat] ? planla(evIz(cat, i), EV[cat][i]) : { kutular: [] });
/** görsel henüz inmediyse null */
export function evModel(cat: string, i: number): Model | null {
  const S = MANIFEST.sprites_iso[cat],
    im = img(S.file);
  if (!ready(im) || !cozuldu(im)) return null;
  const sx = (i % S.cols) * S.cw,
    sy = Math.floor(i / S.cols) * S.ch,
    bekle: HTMLImageElement[] = [];
  if ((ARSA as any)[cat]) {
    const yer = hd(hdYol(S.file, '_yer'), bekle),
      nes = hd(hdYol(S.file, '_nesne'), bekle),
      yeni = (d: HTMLImageElement) =>
        new Yapici(
          evIz(cat, i),
          evTam(cat, i),
          sx,
          sy,
          d === im ? im.naturalWidth : S.cols * S.cw,
          d === im ? im.naturalHeight : Math.ceil(S.count / S.cols) * S.ch,
        );
    if (yer && nes) {
      const y = yeni(yer),
        n = yeni(nes),
        N = (ARSA as any)[cat].nesne[i] as number[][];
      kutleler(y, arsaKutle(cat, i));
      cephe(y, maske(im, sx, sy, S.cw, S.ch, im.naturalWidth, im.naturalHeight), S.cw, S.ch, 16, {
        taban: koseler(y.iz),
        kirp: true,
      });
      const P = [{ geo: y.bitir(), ...resimMal(yer) }];
      if (N.length) {
        const nk = maske(nes, sx, sy, S.cw, S.ch, S.cols * S.cw, Math.ceil(S.count / S.cols) * S.ch);
        for (const q of N) nesne(n, nk, q);
        P.push({ geo: n.bitir(), ...resimMal(nes) });
      }
      return P;
    }
    const y = yeni(im);
    cephe(y, maske(im, sx, sy, S.cw, S.ch, im.naturalWidth, im.naturalHeight), S.cw, S.ch, 16, {
      taban: koseler(y.iz),
      kirp: true,
    });
    return model([{ geo: y.bitir(), ...resimMal(im) }], bekle, im);
  }
  // eski çizimlerin büyütülmüşü ayrı sayfada, hücresinin dolu penceresi kesilmiş
  const nY = S.yeni ?? S.count,
    E = i >= nY ? S.eski3d : null,
    b = hd(hdYol(S.file, E ? '_eski' : ''), bekle),
    e = i - nY,
    satir = Math.ceil(nY / S.cols),
    y = !b
      ? new Yapici(evIz(cat, i), evTam(cat, i), sx, sy, im.naturalWidth, im.naturalHeight)
      : E
        ? new Yapici(
            evIz(cat, i),
            evTam(cat, i),
            (e % E.cols) * E.w - E.x,
            Math.floor(e / E.cols) * E.h - E.y,
            E.cols * E.w,
            Math.ceil((S.count - nY) / E.cols) * E.h,
          )
        : new Yapici(evIz(cat, i), evTam(cat, i), sx, sy, S.cols * S.cw, satir * S.ch),
    K = EV[cat] && EV[cat][i];
  if (K) kutleler(y, K);
  const mk = maske(im, sx, sy, S.cw, S.ch, im.naturalWidth, im.naturalHeight);
  if (cat === 'agac') {
    const o: Kabart = {
        kutu: [0, 0, S.cw - 1, S.ch - 1],
        ad: 9,
        kalin: 80,
        arka: 'yok',
        tepe: AGAC_ORTA[i >> 2] && S.ch * AGAC_ORTA[i >> 2]!,
      },
      g = y.ayni();
    y.kabart(mk, o, S.ch - 8, 5);
    g.kabart(mk, { ...o, ad: 18, arka: 'yok' }, S.ch - 8);
    const im1 = b || im;
    return model([{ geo: y.bitir(), ...resimMal(im1), golge: golgeMal(im1), golgeGeo: dizinle(g.bitir()) }], bekle, im);
  }
  cephe(y, mk, S.cw, S.ch, 14, {
    taban: koseler(y.iz),
    pencere: b && E ? [E.x + 1, E.y + 1, E.x + E.w - 1, E.y + E.h - 1] : undefined,
  });
  const cam = K && S.pencere && S.pencere[i];
  if (cam) camlar(y, cam);
  return model([{ geo: y.bitir(), ...resimMal(b || im) }, ...(cam && cam.length ? [camIsigi(y, cam)] : [])], bekle, im);
}

/* ---- simge yapılar: çizimin arsası, haritadaki alana sığan en büyük parça; gerekirse aynalı ---- */
export function simgeYer(ad: string, w: number, h: number) {
  const L = simgeResim(ad),
    [xl, , xb, , xr] = L.taban,
    r = (xb - xl) / (xr - xb), // z boyu / x boyu
    sig = (o: number): number[] => (w * o <= h ? [w, w * o] : [h / o, h]),
    duz = sig(r),
    ters = sig(1 / r),
    ayna = ters[0] * ters[1] > duz[0] * duz[1] * 1.02,
    [aw, ah] = ayna ? [ters[1], ters[0]] : duz,
    t = L.taban as number[],
    // çizimin eğimi kameranınkinden dikse fark ikiye bölünür: yarısı küçülterek, yarısı hafif basarak
    s = Math.min(1, Math.sqrt((BAK_S * (t[4] - t[0])) / (2 * t[3] - t[1] - t[5]))),
    B = [aw * 0.97 * s, ah * 0.97 * s],
    iz = Iz.taban(t, B[0], B[1]);
  return {
    L,
    ayna,
    s,
    w: B[0],
    h: B[1],
    iz,
    tam: Iz.tam(t[2], t[3], -B[0] / 2, B[1] / 2, (iz.ex[0] + iz.ez[0]) / 2, s),
  };
}
export function simgePlan(ad: string, w: number, h: number): Plan {
  const q = simgeYer(ad, w, h),
    P = planla(q.iz, SIMGELER[ad]);
  for (const k of P.kutular) k[4] *= q.s;
  if (q.ayna) P.kutular = P.kutular.map(([a, b, c, d, e]) => [-d, -c, -b, -a, e]);
  return P;
}
export function simgeModel(ad: string, w: number, h: number): Model | null {
  const q = simgeYer(ad, w, h),
    im = img(q.L.file);
  if (!ready(im) || !cozuldu(im)) return null;
  const y = new Yapici(q.iz, q.tam, 0, 0, im.naturalWidth, im.naturalHeight);
  const bekle: HTMLImageElement[] = [],
    b = hd(hdYol(q.L.file), bekle);
  kutleler(y, SIMGELER[ad]);
  cephe(y, maske(im, 0, 0, q.L.w, q.L.h, im.naturalWidth, im.naturalHeight), q.L.w, q.L.h, 14, { taban: q.L.taban });
  const g = y.bitir();
  return model([{ geo: q.ayna ? aynala(g) : g, ...resimMal(b || im) }], bekle, im);
}

/* ---- araçlar: dört görünüm (ön, arka ve aynaları); kameraya uyan çizim seçilir ---- */
/** kasa: kaput yüksekliği, ön cam dibi x, tavan ön x, tavan arka x, arka cam dibi x, tavan yüksekliği, yarı boy, yarı en (kare) */
const KASA: Record<string, number[]> = {
  sedan: [0.27, -0.27, -0.1, 0.26, 0.44, 0.43, 0.59, 0.32],
  hatch: [0.29, -0.27, -0.12, 0.42, 0.52, 0.48, 0.57, 0.33],
  yuksek: [0.33, -0.3, -0.17, 0.44, 0.53, 0.6, 0.57, 0.33],
  uzun: [0.28, -0.28, -0.1, 0.3, 0.5, 0.45, 0.66, 0.35],
};
const TIPI: Record<string, string> = { taxi3: 'yuksek', tag1: 'hatch', tag3: 'hatch', tag4: 'yuksek', tag5: 'uzun' };
/** lambaların çizimdeki yeri (piksel): önde iki far, arkada iki stop, tavanda taksi tabelası ya da tepe lambası */
const LAMBA: Record<string, [number[][], number[][]]> = {
  taxi1: [
    [
      [14, 122],
      [74, 150],
      [138, 34],
    ],
    [
      [13, 105],
      [79, 140],
      [137, 24],
    ],
  ],
  taxi2: [
    [
      [15, 120],
      [74, 150],
      [138, 34],
    ],
    [
      [13, 105],
      [77, 142],
      [134, 28],
    ],
  ],
  taxi3: [
    [
      [14, 145],
      [74, 176],
      [123, 63],
    ],
    [
      [8, 102],
      [89, 145],
      [139, 20],
    ],
  ],
  police1: [
    [
      [14, 122],
      [72, 151],
      [144, 35],
    ],
    [
      [11, 104],
      [78, 143],
      [136, 27],
    ],
  ],
  police2: [
    [
      [14, 122],
      [75, 153],
      [148, 35],
    ],
    [
      [14, 114],
      [77, 147],
      [147, 27],
    ],
  ],
  sivil: [
    [
      [15, 125],
      [74, 156],
    ],
    [
      [14, 119],
      [82, 153],
    ],
  ],
  tag1: [
    [
      [17, 130],
      [74, 161],
    ],
    [
      [15, 105],
      [88, 142],
    ],
  ],
  tag2: [
    [
      [16, 120],
      [74, 151],
    ],
    [
      [12, 108],
      [74, 147],
    ],
  ],
  tag3: [
    [
      [12, 130],
      [79, 162],
    ],
    [
      [13, 105],
      [77, 134],
    ],
  ],
  tag4: [
    [
      [11, 136],
      [81, 171],
    ],
    [
      [11, 97],
      [77, 131],
    ],
  ],
  tag5: [
    [
      [12, 136],
      [81, 170],
    ],
    [
      [12, 118],
      [84, 154],
    ],
  ],
};
const lambalar = new Map<string, V[]>();
/** lambaların araç modelindeki yeri (görünüm: o/a ön/arka çizim, y ayna); model kurulmadan boştur */
export const lambaYeri = (ad: string, arka: boolean, ayna: boolean) =>
  lambalar.get(ad + (arka ? 'a' : 'o') + (ayna ? 'y' : 'd'));
export const aracVar = (ad: string) => !!MANIFEST.cars_iso.araclar[ad];
export function aracIz(A: { w: number; h: number }) {
  const c = MANIFEST.cars_iso.refGenislik / (1.3 * Math.SQRT2); // 2.5D’deki boy
  return new Iz(A.w / 2, A.h * 0.62, [c, -c / 2], [c, c / 2], c * 1.2247);
}
export function aracTam(A: { w: number; h: number }) {
  const iz = aracIz(A);
  return Iz.tam(iz.ox, iz.oy - iz.ex[0] * 0.07, 0, 0, iz.ex[0]);
}
export function aracModel(ad: string, arka: boolean, ayna: boolean): Parca[] | null {
  const CI = MANIFEST.cars_iso,
    A = CI.araclar[ad][arka ? 'arka' : 'on'],
    im = img(A.file);
  if (!ready(im) || !cozuldu(im)) return null;
  const iz = aracIz(A),
    y = new Yapici(iz, aracTam(A), 0, 0, im.naturalWidth, im.naturalHeight),
    [hk, c0, t0, t1, c1, H, L, W] = KASA[TIPI[ad] || 'sedan'],
    s = arka ? -1 : 1, // ön çizimde araç −x’e, arka çizimde +x’e bakar
    X = (x: number) => x * s,
    dort = (a: V[]) => y.yuz(a);
  // gövde
  dort([
    [X(-L), 0, -W],
    [X(-L), 0, W],
    [X(-L), hk, W],
    [X(-L), hk, -W],
  ]);
  dort([
    [X(L), 0, W],
    [X(L), 0, -W],
    [X(L), hk, -W],
    [X(L), hk, W],
  ]);
  dort([
    [X(-L), 0, W],
    [X(L), 0, W],
    [X(L), hk, W],
    [X(-L), hk, W],
  ]);
  dort([
    [X(L), 0, -W],
    [X(-L), 0, -W],
    [X(-L), hk, -W],
    [X(L), hk, -W],
  ]);
  dort([
    [X(-L), hk, W],
    [X(L), hk, W],
    [X(L), hk, -W],
    [X(-L), hk, -W],
  ]);
  // kabin
  const w0 = W * 0.9,
    w1 = W * 0.72;
  dort([
    [X(c0), hk, -w0],
    [X(c0), hk, w0],
    [X(t0), H, w1],
    [X(t0), H, -w1],
  ]);
  dort([
    [X(c1), hk, w0],
    [X(c1), hk, -w0],
    [X(t1), H, -w1],
    [X(t1), H, w1],
  ]);
  dort([
    [X(c0), hk, w0],
    [X(c1), hk, w0],
    [X(t1), H, w1],
    [X(t0), H, w1],
  ]);
  dort([
    [X(c1), hk, -w0],
    [X(c0), hk, -w0],
    [X(t0), H, -w1],
    [X(t1), H, -w1],
  ]);
  dort([
    [X(t0), H, w1],
    [X(t1), H, w1],
    [X(t1), H, -w1],
    [X(t0), H, -w1],
  ]);
  cephe(y, maske(im, 0, 0, A.w, A.h, im.naturalWidth, im.naturalHeight), A.w, A.h, 10, { tip: 3 });
  if (LAMBA[ad])
    lambalar.set(
      ad + (arka ? 'a' : 'o') + (ayna ? 'y' : 'd'),
      LAMBA[ad][arka ? 1 : 0].map(([u, v]) => {
        const [a, b, c] = y.nokta(u, v, Math.max(y.onde(u, v), y.kenarda(u, v)));
        return ayna ? [-c, b, -a] : [a, b, c];
      }),
    );
  const g = y.bitir();
  const { mal, malArac } = resimMal(im);
  return [{ geo: ayna ? aynala(g) : g, mal, malSaydam: malArac }];
}

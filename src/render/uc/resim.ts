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
import { type Kabart, dizinle, kabart } from './hacim';
import { type Parca, golgeMal, resimMal } from './malzeme';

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
class Iz {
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
class Yapici {
  p: number[] = [];
  uv: number[] = [];
  tip: number[] = [];
  /** kartın kameraya dönerken etrafında döndüğü yer (x, z) */
  mil: number[] = [];
  milde: number[] = [0, 0];
  /** yalnız kabartılmış parçalarda: yüzey yönü (ışık bandı buna göre) */
  nor: number[] = [];
  on: V[][] = []; // önden görünen yüzlerin izdüşümü (maske)
  /** aynı yüzlerin köşelerinde kameraya yakınlık (z − x) */
  der: number[][] = [];
  /** yüzün ait olduğu kütlenin ortası (x, z): kartı onun etrafında döner */
  orta: number[][] = [];
  kutle: number[] = [0, 0];
  constructor(
    public iz: Iz,
    private sx: number,
    private sy: number,
    private W: number,
    private H: number,
  ) {}
  /** aynı çizimden boş kurucu */
  ayni() {
    return new Yapici(this.iz, this.sx, this.sy, this.W, this.H);
  }
  kose(q: V, px: V, tip: number) {
    this.p.push(q[0], q[1], q[2]);
    this.uv.push((this.sx + px[0]) / this.W, 1 - (this.sy + px[1]) / this.H);
    this.tip.push(tip);
    this.mil.push(this.milde[0], this.milde[1]);
  }
  /** dışbükey yüz (dışarıdan saat yönünün tersine); ay: doku için nokta aynası */
  yuz(q: V[], ay: ((a: V) => V) | null = null, tip = 1) {
    const px = q.map((a) => {
      const b = ay ? ay(a) : a;
      return this.iz.uv(b[0], b[1], b[2]);
    });
    for (let i = 1; i < q.length - 1; i++) for (const j of [0, i, i + 1]) this.kose(q[j], px[j], tip);
    if (!ay) {
      this.on.push(px);
      this.der.push(q.map((a) => a[2] - a[0]));
      this.orta.push(this.kutle);
    }
  }
  /** çizimdeki noktaya en yakın kütle kenarının derinliği: kart oraya yapışır, dikiş yeri açılmaz */
  derinlik(u: number, v: number) {
    let en = Infinity,
      d = 0;
    this.on.forEach((q, i) =>
      q.forEach((a, j) => {
        const j1 = (j + 1) % q.length,
          b = q[j1],
          ex = b[0] - a[0],
          ey = b[1] - a[1],
          t = Math.max(0, Math.min(1, ((u - a[0]) * ex + (v - a[1]) * ey) / (ex * ex + ey * ey || 1))),
          m = Math.hypot(a[0] + ex * t - u, a[1] + ey * t - v);
        if (m < en) {
          en = m;
          d = this.der[i][j] + (this.der[i][j1] - this.der[i][j]) * t;
          this.milde = this.orta[i];
        }
      }),
    );
    return d;
  }
  /** çizimin kutusunu kabartır (hacim.ts); tip: 1 durur, 5 rüzgârda sallanır */
  kabart(mk: Mk, o: Kabart, zemin: number, tip = 1) {
    const iz = this.iz,
      r = Math.SQRT1_2,
      [x0, z0] = iz.yer((o.kutu[0] + o.kutu[2]) / 2, zemin),
      dd = z0 - x0,
      // 2:1 çizim: kamera yerden 30° yukarıda, sol önde (−x, +z)
      cs = Math.sqrt(3) / 2;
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
        yukari: [0.5 * r, cs, -0.5 * r],
        bak: [-cs * r, 0.5, cs * r],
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
    g.setAttribute('aMil', new T.Float32BufferAttribute(this.mil, 2));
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
    A = U.map(([a, , b]): V => [a, 0, b]),
    // kameraya bakan yüz çizimin kendisini, ötekiler karşı tarafın görüntüsünü alır
    dose = (Q: V[]) => {
      const e = (i: number, j: number) => [Q[j][0] - Q[i][0], Q[j][1] - Q[i][1], Q[j][2] - Q[i][2]],
        a = e(0, 1),
        b = e(0, 2),
        nx = a[1] * b[2] - a[2] * b[1],
        ny = a[2] * b[0] - a[0] * b[2],
        nz = a[0] * b[1] - a[1] * b[0];
      // yüzün çizimde en iyi göründüğü yer: kendisi ya da karşısındaki simetriği
      const L = Math.hypot(nx, ny, nz) || 1,
        bak = (mx: number, mz: number) => (-nx * mx * 0.612 + ny * 0.5 + nz * mz * 0.612) / L;
      if (bak(1, 1) > 0.3) return y.yuz(Q);
      const [mx, mz] = [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ].reduce((p, q) => (bak(q[0], q[1]) > bak(p[0], p[1]) + 0.01 ? q : p));
      y.yuz(Q, (q) => [c.x + mx * (q[0] - c.x), q[1], c.z + mz * (q[2] - c.z)]);
    };
  y.kutle = [c.x, c.z];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      aci = ((i + 0.5) / n) * 360;
    if (q.yay && (aci < q.yay[0] || aci > q.yay[1])) continue;
    dose([A[j], A[i], U[i], U[j]]);
    dose([U[j], U[i], I[i], I[j]]);
    dose([I[j], I[i], F[i], F[j]]);
  }
  if (!q.yay) y.yuz([...F].reverse());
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
    ust = (a: V): V => [a[0], h, a[2]],
    ayna = (a: V): V => [-a[0], a[1], -a[2]];
  for (let i = 0; i < 4; i++) {
    const on = i < 2; // 0: −x, 1: +z kenarı kameraya yakın
    if ((hangi === 'on' && !on) || (hangi === 'arka' && on)) continue;
    const a = K[i],
      b = K[(i + 1) % 4],
      D = [a, b, ust(b), ust(a)],
      I = [b, a, ust(a), ust(b)],
      cift = hangi === 'dort'; // karşı kenar da varsa görünmeyen yüz onun görüntüsünü alır
    if (on) {
      y.yuz(D);
      if (cift) y.yuz(I, ayna);
      else y.yuz(I, (q) => q);
    } else {
      y.yuz(I);
      if (cift) y.yuz(D, ayna);
      else y.yuz(D, (q) => q);
    }
  }
}
function kutleler(y: Yapici, K: Kutle[]) {
  const iz = y.iz;
  for (const q of K) {
    y.kutle = [0, 0];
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
      y.yuz([...Q].reverse(), (a) => a);
      continue;
    }
    if ('k' in q) {
      const { x0, x1, z0, z1, h } = kutuCoz(iz, q.k),
        cx = (x0 + x1) / 2,
        cz = (z0 + z1) / 2,
        ax = (a: V): V => [2 * cx - a[0], a[1], a[2]],
        az = (a: V): V => [a[0], a[1], 2 * cz - a[2]],
        axz = (a: V): V => ax(az(a));
      y.kutle = [cx, cz];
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
      y.yuz(
        [
          [x1, 0, z1],
          [x1, 0, z0],
          [x1, hB, z0],
          [x1, hR, z1],
        ],
        ax,
      );
      y.yuz(
        [
          [x1, 0, z0],
          [x0, 0, z0],
          [x0, hL, z0],
          [x1, hB, z0],
        ],
        az,
      );
      if (q.besik) {
        const o = 0.03,
          P = (iz.uv(x0, 0, cz)[1] - q.besik) / iz.ky;
        y.yuz([
          [x0, h, z0],
          [x0, h, z1],
          [x0, P, cz],
        ]);
        y.yuz(
          [
            [x1, h, z1],
            [x1, h, z0],
            [x1, P, cz],
          ],
          ax,
        );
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
      // arka yüzler çizimde görünmez: karşı yüzün aynası
      // (basık çatıda arka yüz de görünür, o zaman çizimin kendisi)
      const arka = iz.uv(Tp[0], Tp[1], Tp[2])[1] > iz.uv(B[0], B[1], B[2])[1] ? null : axz;
      y.yuz([Rr, B, Tp], arka);
      y.yuz([B, L, Tp], arka);
    } else {
      const [x, z] = iz.yer(q.d, q.p[0][1]),
        n = q.p[0][0] > 15 ? 18 : 8,
        kr = iz.ex[0] * Math.SQRT2,
        H = q.p.map(([r, v]) => [r / kr, (q.p[0][1] - v) / iz.ky]),
        // kameraya bakmayan yarı: bakış eksenine göre ayna (dx, dz) → (−dz, −dx)… öne düşen nokta
        ay = (a: V): V => [x + (a[2] - z), a[1], z + (a[0] - x)];
      for (let i = 0; i < n; i++) {
        const t0 = (i / n) * Math.PI * 2 + Math.PI / 4,
          t1 = ((i + 1) / n) * Math.PI * 2 + Math.PI / 4,
          c0 = [Math.sin(t0), Math.cos(t0)],
          c1 = [Math.sin(t1), Math.cos(t1)],
          m = [c0[0] + c1[0], c0[1] + c1[1]],
          arka = -m[0] + m[1] < -0.05;
        for (let j = 0; j < H.length - 1; j++) {
          const [r0, y0] = H[j],
            [r1, y1] = H[j + 1],
            Q = [
              [x + c0[0] * r0, y0, z + c0[1] * r0],
              [x + c1[0] * r0, y0, z + c1[1] * r0],
              [x + c1[0] * r1, y1, z + c1[1] * r1],
              [x + c0[0] * r1, y1, z + c0[1] * r1],
            ];
          // yatık yüzey (kubbe, külah) arkadan da görünür: kendi izdüşümünü kullanır
          y.yuz(Q, arka && r0 - r1 < (y1 - y0) * 0.6 ? ay : null);
        }
      }
    }
  }
}
/** çizimin saydamlığı ve kütle maskesi küçük bir tuvalde okunur */
function maskeler(im: CanvasImageSource, sx: number, sy: number, w: number, h: number, on: V[][], buyuk = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, sx, sy, w * buyuk, h * buyuk, 0, 0, w, h);
  const alfa = g.getImageData(0, 0, w, h).data;
  g.clearRect(0, 0, w, h);
  g.fillStyle = g.strokeStyle = '#000';
  for (const q of on) {
    g.beginPath();
    q.forEach((a, i) => (i ? g.lineTo(a[0], a[1]) : g.moveTo(a[0], a[1])));
    g.closePath();
    g.fill();
  }
  const dolu = g.getImageData(0, 0, w, h).data,
    oku = (d: Uint8ClampedArray, u: number, v: number) =>
      u < 0 || v < 0 || u >= w || v >= h ? 0 : d[(Math.floor(v) * w + Math.floor(u)) * 4 + 3];
  return { alfa: (u: number, v: number) => oku(alfa, u, v), dolu: (u: number, v: number) => oku(dolu, u, v) };
}
type Mk = ReturnType<typeof maskeler>;
/** arsa: yere serilir; binanın arkasında kalan (çizimde görünmeyen) yer düz arsa renginde */
function arsa(y: Yapici, mk: Mk, w: number, h: number, n: number, yakin = false) {
  const iz = y.iz,
    nx = Math.round(n * w),
    nz = Math.round(n * h),
    bos = iz.uv(w * 0.42, 0, -h * 0.2); // sağ köşeye yakın boş zemin
  const kare: { q: V[]; px: V[]; m: V; gizli: boolean }[] = [];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const x0 = -w / 2 + (w * i) / nx,
        x1 = x0 + w / nx,
        z0 = -h / 2 + (h * j) / nz,
        z1 = z0 + h / nz,
        q = [
          [x0, 0, z1],
          [x1, 0, z1],
          [x1, 0, z0],
          [x0, 0, z0],
        ],
        px = q.map((a) => iz.uv(a[0], 0, a[2])),
        m = iz.uv((x0 + x1) / 2, 0, (z0 + z1) / 2);
      // çizimde burada bina var; kütlenin önünde kalan kare (ön köşesi açık) çizimin kendisini gösterir
      const kac = px.filter((a) => mk.dolu(a[0], a[1]) > 0).length,
        on = !mk.dolu(px[0][0], px[0][1] - 1);
      kare.push({ q, px, m, gizli: on ? kac > 2 : kac > 1 || mk.dolu(m[0], m[1]) > 0 });
    }
  const acik = kare.filter((k) => !k.gizli && mk.alfa(k.m[0], k.m[1]) > 200);
  for (const k of kare) {
    let r = bos;
    if (k.gizli && yakin && acik.length) {
      // bahçede kapalı yer en yakın açık zeminin rengini alır
      let en = Infinity;
      for (const o of acik) {
        const d = (o.m[0] - k.m[0]) ** 2 + 4 * (o.m[1] - k.m[1]) ** 2;
        if (d < en) [en, r] = [d, o.m];
      }
    }
    for (const t of [0, 1, 2, 0, 2, 3])
      y.kose([k.q[t][0], 0.014, k.q[t][2]], k.gizli ? [r[0] + (t % 2) * 2, r[1] + (t >> 1) * 2] : k.px[t], 0);
  }
}
/** kütlelerin dışında kalan çizim: kameraya dik duran, en yakın kütlenin kenarına yapışan kart */
function kart(y: Yapici, mk: Mk, w: number, h: number, ad: number, hep = false, ust = 0) {
  const iz = y.iz,
    onbellek = new Map<number, V>(),
    kose = (u: number, v: number): V => {
      const k = v * 4096 + u;
      let o = onbellek.get(k);
      if (!o) {
        const d = y.derinlik(u, v) - 0.004, // kütlenin kıl payı arkası
          // x·ex + z·ez = u − ox, z − x = d
          x0 = (u - iz.ox - d * iz.ez[0]) / (iz.ex[0] + iz.ez[0]),
          z0 = x0 + d;
        onbellek.set(k, (o = [x0, (iz.uv(x0, 0, z0)[1] - v) / iz.ky, z0]));
      }
      return o;
    };
  for (let u = 0; u < w; u += ad)
    for (let v = 0; v < h; v += ad) {
      const u1 = Math.min(w, u + ad),
        v1 = Math.min(h, v + ad),
        no = [
          [u, v],
          [u1 - 1, v],
          [u1 - 1, v1 - 1],
          [u, v1 - 1],
          [(u + u1) / 2, (v + v1) / 2],
        ];
      if (!no.some((a) => mk.alfa(a[0], a[1]) > 40)) continue;
      if (!hep && no.every((a) => mk.dolu(a[0], a[1]) > 0)) continue;
      const px = [
          [u, v1],
          [u1, v1],
          [u1, v],
          [u, v],
        ],
        q = px.map((a) => kose(a[0], a[1]));
      if (!hep && !ust)
        for (const j of [0, 1])
          if (q[j][1] < 0.014) {
            // kartın yerin altında kalan ucu kesilir
            px[j] = [px[j][0], Math.max(v, px[j][1] - (0.014 - q[j][1]) * iz.ky)];
            q[j] = [q[j][0], 0.014, q[j][2]];
          }
      if (!hep && q.every((a) => a[1] <= 0.02)) continue; // yerdeki kısım arsada
      if (!ust) y.derinlik((u + u1) / 2, (v + v1) / 2);
      else y.milde = [0, 0];
      for (const t of [0, 1, 2, 0, 2, 3]) y.kose(q[t], px[t], 2 + ust);
    }
  y.milde = [0, 0];
}
/** gece yanan camlar: çizimdeki cam dikdörtgeni duvarın hemen önünde */
function camlar(y: Yapici, P: number[][], K: Kutu) {
  const iz = y.iz,
    { x0, z1 } = kutuCoz(iz, K.k),
    o = 0.006;
  P.forEach(([u, v, w, h, s], i) => {
    const kose = (du: number, dv: number): V => {
      // cam yamuktur: duvarın eğimiyle kayar
      const uu = u + du * w,
        t = s < 0 ? (uu - iz.uv(x0, 0, z1)[0]) / iz.ez[0] : (uu - iz.uv(x0, 0, z1)[0]) / iz.ex[0],
        X = s < 0 ? x0 : x0 + t,
        Z = s < 0 ? z1 + t : z1,
        orta =
          s < 0
            ? iz.uv(x0, 0, z1 + (u - iz.uv(x0, 0, z1)[0]) / iz.ez[0])
            : iz.uv(x0 + (u - iz.uv(x0, 0, z1)[0]) / iz.ex[0], 0, z1),
        Y = (orta[1] - v) / iz.ky - (dv * h) / iz.ky;
      return s < 0 ? [X - o, Y, Z] : [X, Y, Z + o];
    };
    const q = [kose(-0.5, 0.5), kose(0.5, 0.5), kose(0.5, -0.5), kose(-0.5, -0.5)];
    for (const t of [0, 1, 2, 0, 2, 3]) y.kose(q[t], iz.uv(q[t][0], q[t][1], q[t][2]), 10 + i);
  });
}
/** ekranda sağ-sol ayna: (x, z) → (−z, −x) */
function aynala(g: T.BufferGeometry) {
  const p = g.attributes.position.array as Float32Array,
    u = g.attributes.uv.array as Float32Array,
    t = g.attributes.aTip.array as Float32Array,
    d = g.attributes.aMil.array as Float32Array;
  for (let i = 0; i < d.length; i += 2) [d[i], d[i + 1]] = [-d[i + 1], -d[i]];
  for (let i = 0; i < p.length; i += 3) [p[i], p[i + 2]] = [-p[i + 2], -p[i]];
  // yön ters döndü: üçgenlerin 2. ve 3. köşesi yer değiştirir
  for (let i = 0; i < t.length; i += 3) {
    const a = i + 1,
      b = i + 2;
    for (let k = 0; k < 3; k++) [p[a * 3 + k], p[b * 3 + k]] = [p[b * 3 + k], p[a * 3 + k]];
    for (let k = 0; k < 2; k++) [u[a * 2 + k], u[b * 2 + k]] = [u[b * 2 + k], u[a * 2 + k]];
    [t[a], t[b]] = [t[b], t[a]];
    for (let k = 0; k < 2; k++) [d[a * 2 + k], d[b * 2 + k]] = [d[b * 2 + k], d[a * 2 + k]];
  }
  return g;
}

/** ayakta duran tek nesne (masa, ağaç, satıcı): dibinden yere basar, çizimi kabartılır */
function nesne(y: Yapici, mk: Mk, [a, b, d, e, zemin]: number[]) {
  y.kabart(mk, { kutu: [a, b, d, e], ad: 9, kalin: 26, arka: 'ayna' }, zemin ?? e);
}

/* ---- dokular: 3D’de iki kat büyütülmüş çizim (assets/hd); inene kadar, yoksa hep, küçüğü ---- */
export type Model = Parca[] & { bekle?: HTMLImageElement[]; kucuk?: HTMLImageElement };
const hdYol = (yol: string, ek = '') => yol.replace('assets/', 'assets/hd/').replace('.webp', ek + '.webp');
/** inmişse büyük görsel; iniyorsa sıraya yazılır, yoksa null */
export function hd(yol: string, bekle: HTMLImageElement[]) {
  if (!assetUrl(yol)) return null;
  const im = img(yol);
  if (!im.complete) bekle.push(im);
  return ready(im) ? im : null;
}
const model = (p: Parca[], bekle: HTMLImageElement[], kucuk: HTMLImageElement): Model =>
  Object.assign(p, bekle.length ? { bekle, kucuk } : {});

/* ---- evler, ağaçlar, bahçeler ---- */
/** ağaç sayfasının satırlarında yaprak kütlesinin ortası (hücre boyunun payı); servi dik durur */
const AGAC_ORTA = [0.42, undefined, 0.26, 0.42];
export const cesit = (cat: string): number =>
  EV[cat] ? EV[cat].length : MANIFEST.sprites_iso[cat] ? MANIFEST.sprites_iso[cat].count : 0;
const evIz = (cat: string, i: number) => {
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
  if (!ready(im)) return null;
  const sx = (i % S.cols) * S.cw,
    sy = Math.floor(i / S.cols) * S.ch,
    bekle: HTMLImageElement[] = [];
  if ((ARSA as any)[cat]) {
    const yer = hd(hdYol(S.file, '_yer'), bekle),
      nes = hd(hdYol(S.file, '_nesne'), bekle),
      yeni = (d: HTMLImageElement) =>
        new Yapici(
          evIz(cat, i),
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
      const mk = maskeler(im, sx, sy, S.cw, S.ch, y.on);
      arsa(y, mk, 1, 1, y.on.length ? 16 : 6, true);
      const P = [{ geo: y.bitir(), ...resimMal(yer) }];
      if (N.length) {
        const nk = maskeler(
          nes,
          (sx * nes.naturalWidth) / (S.cols * S.cw),
          (sy * nes.naturalHeight) / (Math.ceil(S.count / S.cols) * S.ch),
          S.cw,
          S.ch,
          [],
          nes.naturalWidth / (S.cols * S.cw),
        );
        for (const q of N) nesne(n, nk, q);
        P.push({ geo: n.bitir(), ...resimMal(nes) });
      }
      return P;
    }
    const y = yeni(im);
    arsa(y, maskeler(im, sx, sy, S.cw, S.ch, []), 1, 1, 6);
    return model([{ geo: y.bitir(), ...resimMal(im) }], bekle, im);
  }
  // eski çizimlerin büyütülmüşü ayrı sayfada, hücresinin dolu penceresi kesilmiş
  const nY = S.yeni ?? S.count,
    E = i >= nY ? S.eski3d : null,
    b = hd(hdYol(S.file, E ? '_eski' : ''), bekle),
    e = i - nY,
    satir = Math.ceil(nY / S.cols),
    y = !b
      ? new Yapici(evIz(cat, i), sx, sy, im.naturalWidth, im.naturalHeight)
      : E
        ? new Yapici(
            evIz(cat, i),
            (e % E.cols) * E.w - E.x,
            Math.floor(e / E.cols) * E.h - E.y,
            E.cols * E.w,
            Math.ceil((S.count - nY) / E.cols) * E.h,
          )
        : new Yapici(evIz(cat, i), sx, sy, S.cols * S.cw, satir * S.ch),
    K = EV[cat] && EV[cat][i];
  if (K) kutleler(y, K);
  const mk = maskeler(im, sx, sy, S.cw, S.ch, y.on);
  if (cat === 'agac') {
    const o: Kabart = {
        kutu: [0, 0, S.cw - 1, S.ch - 1],
        ad: 9,
        kalin: 80,
        arka: 'ayna',
        tepe: AGAC_ORTA[i >> 2] && S.ch * AGAC_ORTA[i >> 2]!,
      },
      g = y.ayni();
    y.kabart(mk, o, S.ch - 8, 5);
    g.kabart(mk, { ...o, ad: 18, arka: 'yok' }, S.ch - 8);
    const im1 = b || im;
    return model([{ geo: y.bitir(), ...resimMal(im1), golge: golgeMal(im1), golgeGeo: dizinle(g.bitir()) }], bekle, im);
  }
  arsa(y, mk, 1, 1, K ? 14 : 6, !!E);
  if (K) kart(y, mk, S.cw, S.ch, 7);
  if (K && S.pencere && S.pencere[i]) camlar(y, S.pencere[i], K[0] as Kutu);
  return model([{ geo: y.bitir(), ...resimMal(b || im) }], bekle, im);
}

/* ---- simge yapılar: çizimin arsası, haritadaki alana sığan en büyük parça; gerekirse aynalı ---- */
function simgeYer(ad: string, w: number, h: number) {
  const L = simgeResim(ad),
    [xl, , xb, , xr] = L.taban,
    r = (xb - xl) / (xr - xb), // z boyu / x boyu
    sig = (o: number): number[] => (w * o <= h ? [w, w * o] : [h / o, h]),
    duz = sig(r),
    ters = sig(1 / r),
    ayna = ters[0] * ters[1] > duz[0] * duz[1] * 1.02,
    [aw, ah] = ayna ? [ters[1], ters[0]] : duz;
  return { L, ayna, w: aw * 0.97, h: ah * 0.97 };
}
export function simgePlan(ad: string, w: number, h: number): Plan {
  const q = simgeYer(ad, w, h),
    P = planla(Iz.taban(q.L.taban, q.w, q.h), SIMGELER[ad]);
  if (q.ayna) P.kutular = P.kutular.map(([a, b, c, d, e]) => [-d, -c, -b, -a, e]);
  return P;
}
export function simgeModel(ad: string, w: number, h: number): Model | null {
  const q = simgeYer(ad, w, h),
    im = img(q.L.file);
  if (!ready(im)) return null;
  const y = new Yapici(Iz.taban(q.L.taban, q.w, q.h), 0, 0, im.naturalWidth, im.naturalHeight);
  const bekle: HTMLImageElement[] = [],
    b = hd(hdYol(q.L.file), bekle);
  kutleler(y, SIMGELER[ad]);
  const tur = Object.keys(ARSA).find((k) => q.L.file.includes(k)),
    yer = tur ? hd(hdYol(q.L.file, '_yer'), bekle) : null,
    nes = tur ? hd(hdYol(q.L.file, '_nesne'), bekle) : null,
    mk = maskeler(im, 0, 0, q.L.w, q.L.h, y.on);
  if (yer && nes) {
    // ağaçları ayrı ayrı duran simge yapı (Harbiye)
    const n = new Yapici(y.iz, 0, 0, q.L.w, q.L.h),
      nk = maskeler(nes, 0, 0, q.L.w, q.L.h, [], nes.naturalWidth / q.L.w);
    for (const r of (ARSA as any)[tur!].nesne[0]) nesne(n, nk, r);
    arsa(y, mk, q.w, q.h, 26 / Math.max(q.w, q.h), true);
    return [
      [y, yer],
      [n, nes],
    ].map(([k, d]: any) => {
      const g = k.bitir();
      return { geo: q.ayna ? aynala(g) : g, ...resimMal(d) };
    });
  }
  arsa(y, mk, q.w, q.h, 26 / Math.max(q.w, q.h));
  kart(y, mk, q.L.w, q.L.h, 9);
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
export const aracVar = (ad: string) => !!MANIFEST.cars_iso.araclar[ad];
export function aracModel(ad: string, arka: boolean, ayna: boolean): Parca[] | null {
  const CI = MANIFEST.cars_iso,
    A = CI.araclar[ad][arka ? 'arka' : 'on'],
    im = img(A.file);
  if (!ready(im)) return null;
  const c = CI.refGenislik / (1.3 * Math.SQRT2), // 2.5D’deki boy
    iz = new Iz(A.w / 2, A.h * 0.62, [c, -c / 2], [c, c / 2], c * 1.2247),
    y = new Yapici(iz, 0, 0, im.naturalWidth, im.naturalHeight),
    [hk, c0, t0, t1, c1, H, L, W] = KASA[TIPI[ad] || 'sedan'],
    s = arka ? -1 : 1, // ön çizimde araç −x’e, arka çizimde +x’e bakar
    X = (x: number) => x * s,
    dort = (a: V[]) => y.yuz(s > 0 ? a : [...a].reverse(), null, 3);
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
  const mk = maskeler(im, 0, 0, A.w, A.h, y.on);
  kart(y, mk, A.w, A.h, 6, false, 2);
  const g = y.bitir();
  return [{ geo: ayna ? aynala(g) : g, ...resimMal(im) }];
}

/* ================= ÇİZİMDEN 3D MODEL: 2.5D çizimler bire bir, sade kütlelerin üstüne yansıtılır =================
   Her çizim tek bir açıdan yapılmış (45°, 2:1). Çizimdeki binanın ölçüleri (KUTLELER, görsel pikseli) 3D kutu, çatı ve
   silindirlere çevrilir; her köşenin doku koordinatı o köşenin çizimdeki yeridir. Böylece varsayılan kamerada görünen
   şey çizimin kendisidir, kamera ve araç kıpırdadıkça gerçek derinlik oluşur.
   Kütlelerin dışında kalan ayrıntı (çanak anten, çamaşır, ağaç, minare ucu) çizimin düzleminde duran ince karta,
   arsa yere serilir. Kameraya bakmayan yüzler (dönen kamera) görünen yüzün aynasını alır. */
import * as T from 'three';
import { img, ready } from '../../core/assets';
import { MANIFEST } from '../../sim/content';
import { type Parca, resimMal } from './malzeme';

/** kutu: ön alt köşe (u, v), sol ve sağ uçların u’su, ön üst köşenin v’si; çatı isteğe bağlı */
interface Kutu {
  k: number[];
  /** kırma çatı: saçağın ön köşesi (u, v), sol u, sağ u, tepe v */
  kirma?: number[];
  /** eğik çatı: ön, sol ve sağ saçak köşelerinin v’leri */
  egik?: number[];
}
/** dönel kütle: eksenin u’su, sonra [yarı genişlik, v] halkaları (ilki yerde) */
interface Doner {
  d: number;
  p: number[][];
}
type Kutle = Kutu | Doner;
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
  'Rams Park': [kt(300, 318, 62, 462, 245)],
  'Tüpraş Stadyumu': [kt(236, 338, 70, 432, 245), kt(330, 303, 318, 345, 235), kt(405, 243, 390, 420, 178)],
  'Şükrü Saracoğlu Stadyumu': [kt(245, 322, 65, 455, 258)],
  'Başakşehir Fatih Terim Stadyumu': [kt(238, 304, 55, 430, 232)],
  'Atatürk Olimpiyat Stadı': [kt(232, 418, 30, 460, 372)],
  'Harbiye Açıkhava': [],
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
  on: V[][] = []; // önden görünen yüzlerin izdüşümü (maske)
  /** aynı yüzlerin köşelerinde kameraya yakınlık (z − x) */
  der: number[][] = [];
  constructor(
    public iz: Iz,
    private sx: number,
    private sy: number,
    private W: number,
    private H: number,
  ) {}
  kose(q: V, px: V, tip: number) {
    this.p.push(q[0], q[1], q[2]);
    this.uv.push((this.sx + px[0]) / this.W, 1 - (this.sy + px[1]) / this.H);
    this.tip.push(tip);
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
        }
      }),
    );
    return d;
  }
  bitir() {
    const g = new T.BufferGeometry();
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
  return {
    kutular: K.map((q) => {
      if ('k' in q) {
        const b = kutuCoz(iz, q.k),
          tepe = q.kirma ? (iz.uv((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2)[1] - q.kirma[4]) / iz.ky : b.h;
        return [b.x0, b.z0, b.x1, b.z1, q.kirma ? (b.h + tepe) / 2 : b.h * (q.egik ? 1.1 : 1)];
      }
      const [x, z] = iz.yer(q.d, q.p[0][1]),
        r = q.p[0][0] / (iz.ex[0] * Math.SQRT2);
      return [x - r, z - r, x + r, z + r, ((q.p[0][1] - q.p[q.p.length - 1][1]) / iz.ky) * 0.8];
    }),
  };
}
function kutleler(y: Yapici, K: Kutle[]) {
  const iz = y.iz;
  for (const q of K) {
    if ('k' in q) {
      const { x0, x1, z0, z1, h } = kutuCoz(iz, q.k),
        cx = (x0 + x1) / 2,
        cz = (z0 + z1) / 2,
        ax = (a: V): V => [2 * cx - a[0], a[1], a[2]],
        az = (a: V): V => [a[0], a[1], 2 * cz - a[2]],
        axz = (a: V): V => ax(az(a));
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
      y.yuz([Rr, B, Tp], axz);
      y.yuz([B, L, Tp], axz);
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
function maskeler(im: CanvasImageSource, sx: number, sy: number, w: number, h: number, on: V[][]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, sx, sy, w, h, 0, 0, w, h);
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
function arsa(y: Yapici, mk: Mk, w: number, h: number, n: number) {
  const iz = y.iz,
    nx = Math.round(n * w),
    nz = Math.round(n * h),
    bos = iz.uv(w * 0.42, 0, -h * 0.2); // sağ köşeye yakın boş zemin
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
        m = iz.uv((x0 + x1) / 2, 0, (z0 + z1) / 2),
        // karenin biraz arkası da kapalıysa çizimde burada bina var
        gizli = mk.dolu(m[0], m[1]) > 0 || px.filter((a) => mk.dolu(a[0], a[1]) > 0).length > 1;
      for (const t of [0, 1, 2, 0, 2, 3])
        y.kose([q[t][0], 0.014, q[t][2]], gizli ? [bos[0] + (t % 2) * 2, bos[1] + (t >> 1) * 2] : px[t], 0);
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
      if (!hep && q.every((a) => a[1] <= 0.02)) continue; // yerdeki kısım arsada
      for (const t of [0, 1, 2, 0, 2, 3]) y.kose(q[t], px[t], 2 + ust);
    }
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
    t = g.attributes.aTip.array as Float32Array;
  for (let i = 0; i < p.length; i += 3) [p[i], p[i + 2]] = [-p[i + 2], -p[i]];
  // yön ters döndü: üçgenlerin 2. ve 3. köşesi yer değiştirir
  for (let i = 0; i < t.length; i += 3) {
    const a = i + 1,
      b = i + 2;
    for (let k = 0; k < 3; k++) [p[a * 3 + k], p[b * 3 + k]] = [p[b * 3 + k], p[a * 3 + k]];
    for (let k = 0; k < 2; k++) [u[a * 2 + k], u[b * 2 + k]] = [u[b * 2 + k], u[a * 2 + k]];
    [t[a], t[b]] = [t[b], t[a]];
  }
  return g;
}

/* ---- evler, ağaçlar, bahçeler ---- */
/** türün çizimi: yeni sayfaların ilk çizimleri; ağaç, bahçe ve tezgâhta hepsi */
export const cesit = (cat: string): number =>
  EV[cat] ? EV[cat].length : MANIFEST.sprites_iso[cat] ? MANIFEST.sprites_iso[cat].count : 0;
const evIz = (cat: string, i: number) => {
  if (TABAN[cat]) return Iz.taban(TABAN[cat]);
  const S = MANIFEST.sprites_iso[cat],
    al = (v: any, d: number) => (Array.isArray(v) ? v[i] : (v ?? d)),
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
export const evPlan = (cat: string, i: number): Plan => (EV[cat] ? planla(evIz(cat, i), EV[cat][i]) : { kutular: [] });
/** görsel henüz inmediyse null */
export function evModel(cat: string, i: number): Parca[] | null {
  const S = MANIFEST.sprites_iso[cat],
    im = img(S.file);
  if (!ready(im)) return null;
  const sx = (i % S.cols) * S.cw,
    sy = Math.floor(i / S.cols) * S.ch,
    y = new Yapici(evIz(cat, i), sx, sy, im.naturalWidth, im.naturalHeight),
    K = EV[cat] && EV[cat][i];
  if (K) kutleler(y, K);
  const mk = maskeler(im, sx, sy, S.cw, S.ch, y.on);
  if (cat === 'agac') kart(y, mk, S.cw, S.ch, 400, true);
  else {
    arsa(y, mk, 1, 1, K ? 14 : 6);
    if (K) kart(y, mk, S.cw, S.ch, 7);
  }
  if (K && S.pencere && S.pencere[i]) camlar(y, S.pencere[i], K[0] as Kutu);
  return [{ geo: y.bitir(), ...resimMal(im) }];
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
export function simgeModel(ad: string, w: number, h: number): Parca[] | null {
  const q = simgeYer(ad, w, h),
    im = img(q.L.file);
  if (!ready(im)) return null;
  const y = new Yapici(Iz.taban(q.L.taban, q.w, q.h), 0, 0, im.naturalWidth, im.naturalHeight);
  kutleler(y, SIMGELER[ad]);
  const mk = maskeler(im, 0, 0, q.L.w, q.L.h, y.on);
  arsa(y, mk, q.w, q.h, 26 / Math.max(q.w, q.h));
  kart(y, mk, q.L.w, q.L.h, 9);
  const g = y.bitir();
  return [{ geo: q.ayna ? aynala(g) : g, ...resimMal(im) }];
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

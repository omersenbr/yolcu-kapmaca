/* ================= KODLA KURULAN KÜÇÜK MODELLER: duba, vapur, radar, yön oku, köprüler =================
   Köprü ve vapur 2.5D’de de kodla çizilir; evler, araçlar ve simge yapılar çizimden kurulur (resim.ts). */
import * as T from 'three';
import { INK, Kur, TIP } from './kur';

/** çevirme noktasındaki duba */
export function duba(): Kur {
  const k = new Kur();
  k.kutu(0, 0, 0, 0.2, 0.025, 0.2, '#e8590c', { hat: 0.012 });
  k.silindir(0, 0.025, 0, 0.075, 0.02, 0.24, '#ff7b00', { hat: 0.014 }, 8);
  k.silindir(0, 0.1, 0, 0.062, 0.046, 0.06, '#fdfbf4', {}, 8);
  return k;
}
/** şehir hatları tarzı vapur: lacivert karinalı beyaz tekne, iki kat pencereli salon, kaptan köşkü, sarı baca (burnu +z) */
export function vapur(): Kur {
  const k = new Kur(),
    BEYAZ = '#fdfbf4',
    LACI = '#24406b',
    // tekne kesiti: [z, yarı en]
    boy: [number, number][] = [
      [-1.12, 0.2],
      [-1.0, 0.31],
      [-0.6, 0.38],
      [0.3, 0.38],
      [0.75, 0.29],
      [1.05, 0.13],
      [1.2, 0.015],
    ],
    // güverte uçlara doğru kalkar
    kalk = (z: number) => 0.09 * Math.max(0, (Math.abs(z) - 0.5) / 0.7) ** 2,
    cevre = (o: number, y: number, egri: number) => {
      const sag = boy.map(([z, x]): [number, number, number] => [x * o, y + kalk(z) * egri, z * (0.94 + 0.06 * o)]);
      return [...sag, ...sag.map(([x, a, z]): [number, number, number] => [-x, a, z]).reverse()];
    },
    kusak = (o0: number, y0: number, e0: number, o1: number, y1: number, e1: number, r: string, hat = 0) => {
      const a = cevre(o0, y0, e0),
        b = cevre(o1, y1, e1),
        n = a.length,
        yz: number[][] = [];
      // sağ kenar kıçtan başa sıralı: dış yüz saat yönünün tersine
      for (let i = 0; i < n; i++) yz.push([(i + 1) % n, i, i + n, ((i + 1) % n) + n]);
      yz.push(Array.from({ length: n }, (_, i) => 2 * n - 1 - i));
      k.yuzler([...a, ...b], yz, r, hat ? { hat } : {});
    };
  kusak(0.8, -0.02, 0, 0.93, 0.1, 0.4, LACI, 0.024);
  kusak(0.94, 0.1, 0.4, 0.96, 0.125, 0.5, '#d6402b');
  kusak(0.96, 0.125, 0.5, 1, 0.25, 1, BEYAZ, 0.024);
  kusak(1.012, 0.2, 1, 1.02, 0.225, 1, '#F5B800');
  // salonlar: uçları yuvarlak iki kat
  const salon = (z: number, y: number, a: number, L: number, h: number, r: string, hat = 0.02) => {
    const p: [number, number][] = [
        [-a * 0.55, -L],
        [a * 0.55, -L],
        [a, -L + a * 0.6],
        [a, L - a * 0.9],
        [a * 0.5, L],
        [-a * 0.5, L],
        [-a, L - a * 0.9],
        [-a, -L + a * 0.6],
      ],
      n = p.length,
      q = [0, h].flatMap((o) => p.map(([x, d]): [number, number, number] => [x, y + o, z + d])),
      yz = p.map((_, i) => [(i + 1) % n, i, i + n, ((i + 1) % n) + n]);
    yz.push(Array.from({ length: n }, (_, i) => 2 * n - 1 - i));
    k.yuzler(q, yz, r, { hat });
  };
  const cam = (z: number, a: number, n: number, adim: number, y: number, h: number) => {
    for (const s of [1, 3])
      for (let i = 0; i < n; i++)
        k.pencere(s, 0, z, a, 1, (i - (n - 1) / 2) * adim, y, adim * 0.62, h, '#5f8ba3', '#d9d2c2');
  };
  salon(-0.12, 0.25, 0.31, 0.72, 0.17, BEYAZ);
  cam(-0.12, 0.31, 7, 0.145, 0.34, 0.085);
  salon(-0.12, 0.42, 0.345, 0.78, 0.022, '#d9d2c2', 0.014); // üst güverte
  salon(-0.02, 0.442, 0.25, 0.5, 0.15, BEYAZ);
  cam(-0.02, 0.25, 5, 0.145, 0.525, 0.075);
  salon(-0.02, 0.592, 0.285, 0.56, 0.02, '#F5B800', 0.014); // tente
  // kaptan köşkü
  k.kutu(0, 0.612, 0.33, 0.27, 0.11, 0.17, BEYAZ, { hat: 0.016 });
  k.kutu(0, 0.722, 0.33, 0.32, 0.018, 0.22, LACI, { hat: 0.012 });
  for (const u of [-0.08, 0, 0.08]) k.pencere(0, 0, 0.33, 0.135, 0.085, u, 0.675, 0.055, 0.05);
  for (const s of [1, 3]) k.pencere(s, 0, 0.33, 0.135, 0.085, 0, 0.675, 0.09, 0.05);
  // baca: sarı gövde, beyaz ve lacivert kuşak, kara ağız; arkaya yatık
  k.yer.makeRotationX(-0.12).setPosition(0, 0.6, -0.12);
  k.silindir(0, 0, 0, 0.1, 0.09, 0.26, '#F5B800', { hat: 0.018 }, 14);
  k.silindir(0, 0.13, 0, 0.099, 0.097, 0.03, BEYAZ, {}, 14);
  k.silindir(0, 0.16, 0, 0.098, 0.096, 0.03, LACI, {}, 14);
  k.silindir(0, 0.25, 0, 0.096, 0.1, 0.055, INK, {}, 14);
  k.yer.identity();
  // direkler, bayrak
  k.cubuk([0, 0.73, 0.28], [0, 1.0, 0.24], 0.016, INK);
  k.cubuk([-0.07, 0.91, 0.25], [0.07, 0.91, 0.25], 0.012, INK);
  k.cubuk([0, 0.3, -1.06], [0, 0.66, -1.16], 0.018, INK);
  k.kutu(0, 0.5, -1.25, 0.012, 0.15, 0.22, '#d6202b', { hat: 0.01 });
  for (const s of [-1, 1]) {
    k.yer.makeRotationY((s * Math.PI) / 2).setPosition(s * 0.008, 0.575, -1.25);
    k.ekle(new T.CircleGeometry(0.042, 14).translate(-0.012 * s, 0, 0.002), null, '#ffffff');
    k.ekle(new T.CircleGeometry(0.033, 14).translate(0, 0, 0.004), null, '#d6202b');
    k.ekle(new T.CircleGeometry(0.018, 5).translate(0.03 * s, 0, 0.006), null, '#ffffff');
  }
  k.yer.identity();
  // can simitleri ve filikalar
  for (const s of [-1, 1]) {
    for (const z of [-0.78, 0.55]) {
      k.yer.makeRotationY(Math.PI / 2).setPosition(s * (z < 0 ? 0.24 : 0.27), 0.33, z);
      k.ekle(new T.TorusGeometry(0.034, 0.013, 5, 10), null, '#ff6b1a');
    }
    k.yer.identity();
    k.top(s * 0.3, 0.49, -0.42, 0.045, 0.04, '#ff7b1a', { hat: 0.01 });
    k.top(s * 0.3, 0.49, -0.52, 0.045, 0.04, '#ff7b1a', { hat: 0.01 });
  }
  // baş ve kıç güvertesinin korkuluğu
  for (const s of [-1, 1]) {
    k.cubuk([s * 0.29, 0.36, 0.72], [s * 0.03, 0.42, 1.14], 0.014, '#8b8577');
    for (const [x, y, z] of [
      [0.28, 0.25, 0.74],
      [0.16, 0.28, 0.93],
      [0.05, 0.32, 1.11],
    ])
      k.cubuk([s * x, y, z], [s * x, y + 0.1, z], 0.013, '#8b8577');
    k.cubuk([s * 0.29, 0.37, -0.88], [s * 0.18, 0.4, -1.1], 0.014, '#8b8577');
  }
  // köpük: burunda ve kıçta beyaz çizgiler (su yüzünde)
  for (const s of [-1, 1]) {
    k.yuzler(
      [
        [0, 0.02, 1.22],
        [s * 0.5, 0.02, 0.45],
        [s * 0.62, 0.02, 0.15],
        [s * 0.4, 0.02, 0.55],
      ],
      [s > 0 ? [0, 3, 2, 1].reverse() : [0, 3, 2, 1]],
      '#ffffff',
    );
    k.yuzler(
      [
        [s * 0.12, 0.02, -1.12],
        [s * 0.3, 0.02, -1.05],
        [s * 0.52, 0.02, -1.95],
        [s * 0.4, 0.02, -1.75],
      ],
      [s > 0 ? [0, 1, 2, 3].reverse() : [0, 1, 2, 3]],
      '#ffffff',
    );
  }
  return k;
}
/** hız radarı: beton ayak, sarı-kara şeritli kutu, iri mercek ve flaş; yüzü sol öne (−x, +z), kameraya bakar */
export function radar(): Kur {
  const k = new Kur(),
    SARI = '#F5B800',
    on = -Math.PI / 4;
  k.yer.makeRotationY(on);
  k.kutu(0, 0, 0, 0.26, 0.05, 0.26, '#b9b3a5', { hat: 0.014 });
  k.silindir(0, 0.05, 0, 0.045, 0.036, 0.86, '#5b5e66', { hat: 0.013 }, 10);
  for (const y of [0.22, 0.42, 0.62]) k.silindir(0, y, 0, 0.0445, 0.043, 0.09, SARI, {}, 10);
  // kutu ve öne eğik siperlik
  k.kutu(0, 0.9, 0, 0.46, 0.32, 0.3, SARI, { hat: 0.022 });
  k.kutu(0, 1.22, 0.035, 0.52, 0.035, 0.4, '#3a3d44', { hat: 0.014 });
  // alt kenarda kara-sarı çapraz şerit (ön ve yanlar)
  for (const [s, b] of [
    [0, 0.46],
    [1, 0.3],
    [3, 0.3],
  ] as [number, number][]) {
    k.yuz(s, 0, 0, 0.23, 0.15, 0, 0.945, b, 0.075, INK, 0, 0.006);
    const n = Math.round(b / 0.08),
      M = new T.Matrix4().makeRotationY((s * Math.PI) / 2);
    for (let i = 0; i < n; i++) {
      const x = -b / 2 + 0.018 + (i * (b - 0.02)) / n,
        z = (s === 0 ? 0.15 : 0.23) + 0.01;
      const g = new T.BufferGeometry();
      g.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [
            [x, 0.91],
            [x + 0.036, 0.91],
            [x + 0.062, 0.98],
            [x, 0.91],
            [x + 0.062, 0.98],
            [x + 0.026, 0.98],
          ].flatMap(([a, y]) => [a, y, z]),
          3,
        ),
      );
      g.computeVertexNormals();
      k.ekle(g, M, SARI);
    }
  }
  // mercek: kara bilezik, mavi cam, parıltı; yanında flaş
  const mercek = (x: number, y: number, r: number, h: number, renk: string, hat = 0) => {
    const m = new T.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, 0.15 + h / 2);
    k.ekle(new T.CylinderGeometry(r, r, h, 16), m, renk, { hat });
  };
  mercek(-0.085, 1.1, 0.098, 0.07, '#2c2e35', 0.012);
  mercek(-0.085, 1.1, 0.07, 0.082, '#6fa8c9');
  mercek(-0.085, 1.1, 0.038, 0.088, INK);
  mercek(-0.112, 1.128, 0.016, 0.094, '#ffffff');
  k.kutu(0.12, 1.04, 0.16, 0.13, 0.12, 0.035, '#fdfbf4', { hat: 0.012 });
  k.kutu(0.12, 1.055, 0.18, 0.1, 0.09, 0.012, '#ffe9a0', { tip: TIP.far });
  // tepe lambası ve anten
  k.silindir(0.14, 1.255, -0.04, 0.036, 0.03, 0.06, '#d6402b', { hat: 0.01 }, 10);
  k.cubuk([-0.16, 1.25, -0.08], [-0.16, 1.5, -0.12], 0.014, INK);
  k.top(-0.16, 1.51, -0.12, 0.022, 0.022, '#d6402b', { hat: 0.008 });
  k.yer.identity();
  return k;
}
/** sokak lambası: döküm ayak, ince direk, yola uzanan kol (+x) ve başlık */
export function lamba(): Kur {
  const k = new Kur(),
    D = '#3d4650';
  k.silindir(0, 0, 0, 0.055, 0.04, 0.1, D, { hat: 0.012 }, 8);
  k.cubuk([0, 0.08, 0], [0, 1.2, 0], 0.02, D);
  k.cubuk([0, 1.18, 0], [0.12, 1.29, 0], 0.017, D);
  k.cubuk([0.11, 1.285, 0], [0.3, 1.3, 0], 0.017, D);
  k.kutu(0.32, 1.265, 0, 0.17, 0.045, 0.085, D, { hat: 0.012 });
  k.kutu(0.33, 1.248, 0, 0.13, 0.018, 0.06, '#f4e3b0', { tip: TIP.far });
  return k;
}
/** martı gövdesi (gagası +z) */
export function marti(): Kur {
  const k = new Kur();
  k.yer.makeScale(0.55, 0.55, 1.5);
  k.top(0, 0, 0, 0.13, 0.13, '#fdfbf4', { hat: 0.022 });
  k.yer.identity();
  k.top(0, 0.045, 0.2, 0.062, 0.058, '#fdfbf4', { hat: 0.014 });
  k.yer.makeRotationX(Math.PI / 2).setPosition(0, 0.035, 0.285);
  k.silindir(0, -0.04, 0, 0.022, 0.002, 0.09, '#F58A00', { hat: 0.008 }, 6);
  k.yer.identity();
  for (const s of [-1, 1]) k.top(s * 0.045, 0.062, 0.232, 0.011, 0.012, INK);
  k.kesik(0, -0.005, -0.25, 0.09, 0.05, 0.05, 0.02, 0.02, '#fdfbf4', { hat: 0.012 }, -0.08);
  return k;
}
/** martının sağ kanadı: omuz kökte, ucu +x’te; ucu kara */
export function kanat(): Kur {
  const k = new Kur(),
    lev = (p: [number, number, number][], r: string) => {
      const n = p.length,
        q = [...p, ...p.map(([x, y, z]): [number, number, number] => [x, y + 0.018, z])],
        yz = p.map((_, i) => [i, (i + 1) % n, ((i + 1) % n) + n, i + n]);
      yz.push(
        p.map((_, i) => i + n),
        p.map((_, i) => n - 1 - i),
      );
      k.yuzler(q, yz, r, { hat: 0.012 });
    };
  // üstten saat yönünün tersine
  lev(
    [
      [0, 0, 0.1],
      [0, 0, -0.08],
      [0.3, 0.06, -0.07],
      [0.3, 0.06, 0.12],
    ].reverse() as [number, number, number][],
    '#c9ced6',
  );
  lev(
    [
      [0.3, 0.06, 0.12],
      [0.3, 0.06, -0.07],
      [0.5, 0.05, -0.08],
      [0.5, 0.05, 0.05],
    ].reverse() as [number, number, number][],
    '#c9ced6',
  );
  lev(
    [
      [0.5, 0.05, 0.05],
      [0.5, 0.05, -0.08],
      [0.66, 0.03, -0.13],
    ].reverse() as [number, number, number][],
    INK,
  );
  return k;
}
/** aracın üstündeki yön oku (önü +z) */
export function ok(): Kur {
  const k = new Kur(),
    b: [number, number][] = [
      [0, 0.62],
      [0.42, 0.08],
      [0.17, 0.08],
      [0.17, -0.45],
      [-0.17, -0.45],
      [-0.17, 0.08],
      [-0.42, 0.08],
    ],
    n = b.length,
    g: [number, number, number][] = [
      ...b.map(([x, z]): [number, number, number] => [x, 0, z]),
      ...b.map(([x, z]): [number, number, number] => [x, 0.13, z]),
    ],
    f: number[][] = [];
  // üst ve alt yüz iki dışbükey parça: baş ve sap
  f.push([7, 8, 13], [9, 10, 11, 12], [1, 0, 6], [5, 4, 3, 2]);
  for (let i = 0; i < n; i++) f.push([(i + 1) % n, i, i + n, ((i + 1) % n) + n].reverse());
  k.yuzler(g, f, '#ffffff', { tip: TIP.boya, hat: 0.045 });
  return k;
}

/* ---- köprüler: yolun üstünde tabliye, kuleler ve halatlar (dünya koordinatında) ---- */
export interface Kopru {
  name: string;
  a: number[];
  b: number[];
  tip: 'asma' | 'yss' | 'duz';
  kule: number;
}
/* Çizimlerin (assets/bridges_iso) renkleri: noktalı açık beton, mürekkep halat, bej ayak */
const BETON = '#D3D2CA',
  AYAK = '#BDB9A6',
  HALAT = '#33353B';
/** YSS kulesinin bacağı içe yatar: y yüksekliğinde orta çizgiden uzaklık (s) */
export const yssBacak = (y: number, kule: number) => 1.45 - 1.05 * Math.min(1, y / kule);
export function kopru(br: Kopru, halat: (len: number, t: number) => number): Kur {
  const k = new Kur(),
    [ax, ay] = br.a,
    [bx, by] = br.b,
    len = Math.hypot(bx - ax, by - ay),
    ux = (bx - ax) / len,
    uy = (by - ay) / len,
    W = 0.58,
    yatay = Math.abs(ux) > 0.5;
  type Nokta = [number, number, number];
  const at = (t: number, s: number, y: number): Nokta => [ax + ux * t - uy * s * W, y, ay + uy * t + ux * s * W],
    // boyu yol boyunca, eni yola dik kutu ve yer levhası
    kutu = (t: number, s: number, y: number, boy: number, h: number, en: number, r: string, hat = 0.018) => {
      const [x, , z] = at(t, s, 0);
      k.kutu(x, y, z, yatay ? boy : en, h, yatay ? en : boy, r, { hat });
    },
    levha = (t: number, s: number, y: number, boy: number, en: number, r: string) => {
      const [x, , z] = at(t, s, 0);
      k.levha(x, y, z, yatay ? boy : en, yatay ? en : boy, r);
    },
    m = len / 2,
    rayli = br.tip !== 'asma';
  levha(m, 0, 0.03, len, 1.1, '#55565B');
  if (rayli) {
    // ortada tramvay / demiryolu şeridi
    levha(m, 0, 0.033, len, 0.2, '#B9AB82');
    for (const s of [-0.11, 0.11]) levha(m, s, 0.036, len, 0.018, HALAT);
  }
  for (let t = 0.3; t < len; t += 0.7)
    for (const s of rayli ? [-0.5, 0.5] : [-0.32, 0.32]) levha(t, s, 0.034, 0.3, 0.035, '#F4EFE2');
  const duz = br.tip === 'duz';
  for (const s of [-1, 1]) {
    kutu(m, s, 0, len, 0.09, 0.09, BETON, 0.016);
    const r = duz && s > 0 ? '#5B9DB3' : HALAT; // restoranların üstünde mavi korkuluk
    k.cubuk(at(0, s, 0.25), at(len, s, 0.25), duz && s > 0 ? 0.04 : 0.025, r);
    for (let t = 0; t <= len + 0.01; t += 0.25) k.cubuk(at(t, s, 0.08), at(t, s, 0.25), 0.014, r);
  }
  if (duz) {
    for (const s of [-1, 1])
      for (let t = 0.7; t < len; t += 1.6) {
        k.cubuk(at(t, s, 0.08), at(t, s, 0.86), 0.035, '#3A3C42');
        const [x, , z] = at(t, s, 0);
        k.top(x, 0.92, z, 0.08, 0.08, '#FFF1B8', { hat: 0.014 }, 0);
      }
    // balıkçılar: karşı kaldırımda, oltaları suya uzanır
    const giysi = ['#C8402F', '#2F5D8A', '#E0A92E', '#4E7A46', '#7A5A8C'];
    for (let i = 0, t = 0.45; t < len - 0.2; i++, t += 0.42 + (i % 3) * 0.13) {
      const [x, , z] = at(t, -0.86, 0);
      k.silindir(x, 0.08, z, 0.05, 0.035, 0.15, giysi[i % 5], { hat: 0.012 }, 6);
      k.top(x, 0.27, z, 0.036, 0.04, '#E9B48C', { hat: 0.01 }, 0);
      k.cubuk(at(t, -0.95, 0.2), at(t + 0.05, -1.75, 0.55), 0.012, INK);
    }
    // alt kat: kıyı boyunca tenteli restoranlar
    levha(m, 1.55, 0.02, len, 0.52, '#CFCAB8');
    const tente = ['#C4553B', '#D98A4B', '#5FA8BC', '#E6D9B4', '#C4553B', '#8C4A36'];
    for (let i = 0, t = 0.5; t < len - 0.3; i++, t += 0.62) {
      if (i % 5 === 4) continue; // kattan suya bakan boşluk
      kutu(t, 1.42, 0.02, 0.46, 0.15, 0.22, '#EADFC6', 0.012);
      const [x, , z] = at(t, 1.42, 0);
      k.besik(x, 0.17, z, yatay ? 0.52 : 0.3, 0.09, yatay ? 0.3 : 0.52, tente[i % 6], { hat: 0.014 });
      const [mx, , mz] = at(t, 1.88, 0);
      k.silindir(mx, 0.02, mz, 0.05, 0.05, 0.07, '#F4EFE2', { hat: 0.01 }, 8);
    }
    for (const s of [-1.55, 1.55]) {
      // köprü başındaki eski yapılar
      kutu(-0.2, s, 0, 0.42, 0.52, 0.42, s < 0 ? '#EBD9A4' : '#B9674A', 0.02);
      const [x, , z] = at(-0.2, s, 0);
      k.kirma(x, 0.52, z, 0.5, 0.2, 0.5, '#B5472F', { hat: 0.02 });
    }
    return k;
  }
  // iki uçta halatların bağlandığı beton ayaklar
  for (const t of [0.15, len - 0.15])
    for (const s of [-1, 1]) {
      kutu(t, s * 1.52, 0, 0.7, 0.2, 0.42, AYAK, 0.022);
      kutu(t, s * 1.18, 0.2, 0.16, 0.07, 0.1, BETON, 0.012);
    }
  if (br.tip === 'yss') {
    // ortada tek kule: içe yatan iki bacak, yelpaze halatlar
    const K = br.kule,
      p = (s: number, y: number, t = m): Nokta => at(t, s * yssBacak(y, K), y);
    for (const s of [-1, 1]) {
      kutu(m, s * 1.45, 0, 0.62, 0.12, 0.5, BETON, 0.022);
      k.cubuk(p(s, 0.05), p(s, 1.05), 0.36, BETON, { hat: 0.028 });
      kutu(m, s * yssBacak(1.05, K), 1, 0.46, 0.1, 0.44, BETON, 0.02);
      k.cubuk(p(s, 1), p(s, K * 0.96), 0.27, BETON, { hat: 0.028 });
      k.cubuk(p(s, K * 0.95), at(m, s * 0.5, K * 1.06), 0.17, BETON, { hat: 0.024 }); // sivri uç dışa açılır
      for (let i = 0; i < 12; i++) {
        const y = K * (0.52 + 0.4 * (i / 11)),
          uz = 0.7 + (m - 1.05) * (i / 11);
        for (const yon of [-1, 1]) k.cubuk(p(s, y), at(m + yon * uz, s * 0.98, 0.1), 0.016, HALAT);
      }
    }
    k.cubuk(p(-1, K * 0.9), p(1, K * 0.9), 0.2, BETON, { hat: 0.022 });
    return k;
  }
  for (const t of [len * 0.2, len * 0.8]) {
    const K = br.kule,
      B = 1.2;
    for (const s of [-1, 1]) {
      kutu(t, s * B, 0, 0.5, 0.1, 0.36, BETON, 0.02);
      kutu(t, s * B, 0.1, 0.19, K - 0.1, 0.19, BETON, 0.026);
      kutu(t, s * B, K, 0.27, 0.09, 0.27, BETON, 0.018);
    }
    // orta ve üst kiriş, aralarında çapraz bağ
    for (const y of [K * 0.45, K * 0.93]) k.cubuk(at(t, -B, y), at(t, B, y), 0.17, BETON, { hat: 0.022 });
    for (const s of [-1, 1]) k.cubuk(at(t, -s * B * 0.9, K * 0.5), at(t, s * B * 0.9, K * 0.89), 0.05, HALAT);
  }
  const N = 32;
  for (const s of [-1, 1])
    for (let i = 0; i < N; i++) {
      const t0 = (len * i) / N,
        t1 = (len * (i + 1)) / N;
      k.cubuk(at(t0, s, halat(len, t0)), at(t1, s, halat(len, t1)), 0.055, HALAT);
      if (i > 0 && t0 > len * 0.2 && t0 < len * 0.8)
        k.cubuk(at(t0, s, 0.2), at(t0, s, halat(len, t0)), 0.016, '#5A5D64');
    }
  return k;
}

/** Avrasya Tüneli ağzı: beton kenar, yolun üstünde çelik kemerler, girişte tabela kirişi (yol z boyunca) */
export function tunel(): Kur {
  const k = new Kur(),
    B = 1.9; // boy
  for (const s of [-1, 1]) {
    k.kutu(s * 0.69, 0, 0, 0.2, 0.14, B, '#C9C5B4', { hat: 0.02 });
    k.cubuk([s * 0.6, 0.24, -B / 2], [s * 0.6, 0.24, B / 2], 0.022, INK);
  }
  const ay = (a: number, r: number, z: number): [number, number, number] => [
    Math.cos(a) * 0.68 * r,
    0.14 + Math.sin(a) * 0.82 * r,
    z,
  ];
  const N = 10,
    Z = [-0.8, -0.4, 0, 0.4, 0.8];
  Z.forEach((z, j) => {
    for (let i = 0; i < N; i++) {
      const a = (Math.PI * i) / N,
        b = (Math.PI * (i + 1)) / N;
      k.cubuk(ay(a, 1, z), ay(b, 1, z), 0.05, '#7D8C97', { hat: 0.014 });
      // kemerler arası çapraz bağlar
      if (j && i % 2) k.cubuk(ay(a, 1, Z[j - 1]), ay(b, 1, z), 0.018, '#5A6670');
      if (j && i % 2 === 0 && i) k.cubuk(ay(a, 1, Z[j - 1]), ay(a, 1, z), 0.022, '#5A6670');
    }
    for (const s of [-1, 1]) k.kutu(s * 0.68, 0.14, z, 0.12, 0.05, 0.12, BETON, { hat: 0.012 });
  });
  return k;
}

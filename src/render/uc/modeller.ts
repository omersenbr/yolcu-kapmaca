/* ================= KODLA KURULAN KÜÇÜK MODELLER: duba, vapur, radar, yön oku, köprüler =================
   Köprü ve vapur 2.5D’de de kodla çizilir; evler, araçlar ve simge yapılar çizimden kurulur (resim.ts). */
import { INK, Kur, TIP } from './kur';

/** çevirme noktasındaki duba */
export function duba(): Kur {
  const k = new Kur();
  k.kutu(0, 0, 0, 0.2, 0.025, 0.2, '#e8590c', { hat: 0.012 });
  k.silindir(0, 0.025, 0, 0.075, 0.02, 0.24, '#ff7b00', { hat: 0.014 }, 8);
  k.silindir(0, 0.1, 0, 0.062, 0.046, 0.06, '#fdfbf4', {}, 8);
  return k;
}
export function vapur(): Kur {
  const k = new Kur();
  // gövde: sivri burunlu (ön +z)
  const g: [number, number, number][] = [];
  const cev: [number, number][] = [
    [-0.32, -1],
    [0.32, -1],
    [0.36, 0.3],
    [0, 1.15],
    [-0.36, 0.3],
  ];
  for (const [x, z] of cev) g.push([x * 0.8, 0, z * 0.92]);
  for (const [x, z] of cev) g.push([x, 0.24, z]);
  const y = [[9, 8, 7, 6, 5]];
  for (let i = 0; i < 5; i++) y.push([(i + 1) % 5, i, i + 5, ((i + 1) % 5) + 5]);
  k.yuzler(g, y, '#fdfbf4', { hat: 0.03 });
  k.kutu(0, 0.24, -0.25, 0.52, 0.2, 1.2, '#fdfbf4', { hat: 0.022 });
  k.kutu(0, 0.44, -0.2, 0.42, 0.15, 0.8, '#F5B800', { hat: 0.02 });
  for (const s of [1, 3])
    for (let i = 0; i < 6; i++) k.pencere(s, 0, -0.25, 0.26, 0.6, -0.45 + i * 0.18, 0.35, 0.11, 0.08);
  k.silindir(0, 0.59, -0.3, 0.09, 0.08, 0.24, '#F5B800', { hat: 0.018 }, 10);
  k.silindir(0, 0.74, -0.3, 0.086, 0.082, 0.05, INK, {}, 10);
  return k;
}
export function radar(): Kur {
  const k = new Kur();
  k.cubuk([0, 0, 0], [0, 0.95, 0], 0.05, '#4a4c52', { hat: 0.012 });
  k.kutu(0, 0.9, 0, 0.42, 0.26, 0.24, '#F5B800', { hat: 0.022 });
  for (const s of [0, 1, 2, 3]) k.yuz(s, 0, 0, 0.21, 0.12, 0, 1.03, 0.13, 0.13, INK, 0, 0.01);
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

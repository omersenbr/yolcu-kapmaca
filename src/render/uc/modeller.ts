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
export function kopru(br: Kopru, halat: (len: number, t: number) => number): Kur {
  const k = new Kur(),
    [ax, ay] = br.a,
    [bx, by] = br.b,
    len = Math.hypot(bx - ax, by - ay),
    ux = (bx - ax) / len,
    uy = (by - ay) / len,
    W = 0.58;
  const at = (t: number, s: number, y: number): [number, number, number] => [
      ax + ux * t - uy * s * W,
      y,
      ay + uy * t + ux * s * W,
    ],
    gri = br.tip === 'duz' ? '#8b8f95' : '#9aa3ab';
  // tabliye: asfalt, iki yanda kalın kenar
  const [mx, , mz] = at(len / 2, 0, 0),
    yatay = Math.abs(ux) > 0.5;
  k.levha(mx, 0.03, mz, yatay ? len : 1.1, yatay ? 1.1 : len, '#46474C');
  for (let t = 0.3; t < len; t += 0.7) {
    const [x, , z] = at(t, 0, 0);
    k.levha(x, 0.034, z, yatay ? 0.35 : 0.05, yatay ? 0.05 : 0.35, '#f4efe2');
  }
  for (const s of [-1, 1]) {
    const [x, , z] = at(len / 2, s, 0);
    k.kutu(x, 0, z, yatay ? len : 0.09, 0.09, yatay ? 0.09 : len, gri, { hat: 0.016 });
    k.cubuk(at(0, s, 0.24), at(len, s, 0.24), 0.025, INK);
    for (let t = 0; t <= len; t += 0.5) k.cubuk(at(t, s, 0.08), at(t, s, 0.24), 0.02, INK);
  }
  if (br.tip === 'duz') {
    for (const s of [-1, 1])
      for (let t = 0.7; t < len; t += 1.6) {
        k.cubuk(at(t, s, 0.08), at(t, s, 0.86), 0.035, '#3a3c42');
        const [x, , z] = at(t, s, 0);
        k.top(x, 0.92, z, 0.08, 0.08, '#fff1b8', { hat: 0.014 }, 0);
      }
    return k;
  }
  for (const t of [len * 0.2, len * 0.8]) {
    for (const s of [-1, 1]) {
      const [x, , z] = at(t, s * 1.12, 0);
      k.kesik(x, 0, z, 0.26, 0.26, 0.16, 0.16, br.kule, gri, { hat: 0.028 });
    }
    // kuleler arası kirişler
    for (const y of br.tip === 'yss' ? [1.2, br.kule * 0.55, br.kule * 0.9] : [1.2, br.kule * 0.6, br.kule * 0.95])
      k.cubuk(at(t, -1.1, y), at(t, 1.1, y), 0.14, gri, { hat: 0.022 });
  }
  const N = 26;
  for (const s of [-1, 1])
    for (let i = 0; i < N; i++) {
      const t0 = (len * i) / N,
        t1 = (len * (i + 1)) / N;
      k.cubuk(at(t0, s, halat(len, t0)), at(t1, s, halat(len, t1)), 0.055, '#3a3c42');
      if (br.tip === 'asma' && i > 0) k.cubuk(at(t0, s, 0.2), at(t0, s, halat(len, t0)), 0.018, '#5a5d64');
      if (br.tip === 'yss' && i % 2) {
        const ku = t0 < len / 2 ? len * 0.2 : len * 0.8;
        k.cubuk(at(t0, s, 0.2), at(ku, s, br.kule * 0.92), 0.02, '#5a5d64');
      }
    }
  return k;
}

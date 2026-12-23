import * as T from 'three';

/* ================= HACİM: çizimden kabartılan ağaç, insan ve eşya =================
   Çizimin dış hattından içeri doğru kalınlık verilir (kenarda 0, ortada en çok). Kalınlık çizimin çekildiği bakış
   doğrultusunda eklenir: oyunun açısından bakınca model çizimin aynısıdır, ama gövdesi, ışığı ve gölgesi gerçektir. */
export type V = number[];
/** 3D kameranın eğimi: çizimlerin gerçek izometrik açısı (35,26°; yerdeki kenarlar ekranda 30° yatık) */
export const BAK_S = Math.sqrt(1 / 3),
  BAK_C = Math.sqrt(2 / 3);
export type Alfa = (u: number, v: number) => number;
export interface Cerceve {
  /** çizim noktası → orta düzlemdeki yeri (dünya) */
  yer: (u: number, v: number) => V;
  /** ekranda sağ, yukarı ve kameraya doğru birim yönler */
  sag: V;
  yukari: V;
  bak: V;
  /** bir karedeki çizim pikseli */
  olcek: number;
}
export type Kose = (q: V, px: V, n: V) => void;

/** mürekkep dış hattının kalınlığı (piksel): iç kabuk bunun içinde başlar */
const IC = 5;
/** dış hatta uzaklık (piksel): iki geçişli yaklaşık dönüşüm */
function uzaklik(alfa: Alfa, a: number, b: number, w: number, h: number) {
  const W = w + 2,
    H = h + 2,
    d = new Float32Array(W * H);
  for (let y = 1; y <= h; y++) for (let x = 1; x <= w; x++) if (alfa(a + x - 1, b + y - 1) > 100) d[y * W + x] = 1e4;
  const K = Math.SQRT2;
  for (let y = 1; y <= h; y++)
    for (let x = 1; x <= w; x++) {
      const i = y * W + x;
      if (d[i]) d[i] = Math.min(d[i], d[i - 1] + 1, d[i - W] + 1, d[i - W - 1] + K, d[i - W + 1] + K);
    }
  for (let y = h; y > 0; y--)
    for (let x = w; x > 0; x--) {
      const i = y * W + x;
      if (d[i]) d[i] = Math.min(d[i], d[i + 1] + 1, d[i + W] + 1, d[i + W + 1] + K, d[i + W - 1] + K);
    }
  return (u: number, v: number) => {
    const x = Math.round(u - a) + 1,
      y = Math.round(v - b) + 1;
    return x < 0 || y < 0 || x >= W || y >= H ? 0 : d[y * W + x];
  };
}

export interface Kabart {
  /** çizimde nesnenin kutusu: sol, üst, sağ, alt */
  kutu: V;
  /** ağın gözü (piksel) */
  ad: number;
  /** en çok yarı kalınlık (piksel) */
  kalin: number;
  /** arka yüz: yok, çizimin aynası ya da kenar renkleri (insanın ensesinde yüz olmasın) */
  arka?: 'yok' | 'ayna' | 'kenar';
  /** bu satırın üstü top gibi geriye yatar (ağacın yaprakları) */
  tepe?: number;
}
export function kabart(alfa: Alfa, c: Cerceve, o: Kabart, kose: Kose) {
  const [a, b, d, e] = o.kutu,
    w = d - a + 1,
    h = e - b + 1,
    uz = uzaklik(alfa, a, b, w, h),
    nx = Math.ceil(w / o.ad),
    ny = Math.ceil(h / o.ad),
    N = nx + 1,
    U = (i: number) => a + Math.min(w, i * o.ad),
    Vv = (j: number) => b + Math.min(h, j * o.ad);
  let en = 1;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) en = Math.max(en, uz(U(i), Vv(j)));
  // yuvarlak kesit: kenarda dik başlar, ortada düzleşir
  const R = Math.min(en, o.kalin),
    ham = new Float32Array(N * (ny + 1)),
    t = new Float32Array(N * (ny + 1));
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const q = Math.min(R, uz(U(i), Vv(j)));
      ham[j * N + i] = Math.sqrt(q * (2 * R - q));
    }
  // sırt çizgileri yumuşar; dış köşeler 0 kalır
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const k = j * N + i;
      if (!ham[k]) continue;
      let s = ham[k] * 2,
        n = 2;
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const I = i + di,
          J = j + dj;
        if (I < 0 || J < 0 || I > nx || J > ny) continue;
        s += ham[J * N + I];
        n++;
      }
      t[k] = s / n;
    }
  const al = (i: number, j: number) => t[Math.max(0, Math.min(ny, j)) * N + Math.max(0, Math.min(nx, i))],
    orta = o.tepe === undefined ? null : c.yer((a + d) / 2, o.tepe),
    /** yon: 1 ön, −1 arka; ic: iç kabuk (kenarı çizimin içine çekilir, ön yüzün kesik kenarındaki boşluğu kapatır) */
    onbellek = new Map<number, [V, V, V]>(),
    nokta = (i: number, j: number, yon: number, ic: boolean): [V, V, V] => {
      const k = (j * N + i) * 4 + (yon > 0 ? 2 : 0) + (ic ? 1 : 0);
      let q = onbellek.get(k);
      if (!q) onbellek.set(k, (q = hesapla(i, j, yon, ic)));
      return q;
    },
    hesapla = (i: number, j: number, yon: number, ic: boolean): [V, V, V] => {
      let u = U(i),
        v = Vv(j),
        kal = t[j * N + i] * (ic ? 0.94 : 1);
      if (ic && uz(u, v) < IC) {
        // en yakın, dış hattın içinde kalan nokta; ince yerde çizginin ortası
        let iyi = -1,
          [u1, v1] = [u, v];
        for (let y = -o.ad - 3; y <= o.ad + 3; y++)
          for (let x = -o.ad - 3; x <= o.ad + 3; x++) {
            const p = Math.min(IC, uz(u + x, v + y)) * 100 - Math.hypot(x, y);
            if (p > iyi) [iyi, u1, v1] = [p, u + x, v + y];
          }
        [u, v, kal] = [u1, v1, 0];
      }
      const p = c.yer(u, v),
        k = (yon * kal) / c.olcek - (orta ? Math.max(0, p[1] - orta[1]) * c.bak[1] : 0),
        gx = (al(i + 1, j) - al(i - 1, j)) / (2 * o.ad),
        gy = (al(i, j + 1) - al(i, j - 1)) / (2 * o.ad),
        n = [0, 1, 2].map((q) => c.bak[q] * yon - gx * c.sag[q] + gy * c.yukari[q]),
        L = Math.hypot(n[0], n[1], n[2]);
      let px = [u, v];
      if (yon < 0 && o.arka === 'kenar') {
        // ensede yüz olmasın: kenara yakın rengi alır
        const s = u < (a + d) / 2 ? -1 : 1;
        let q = u;
        while (uz(q + s, v) > IC) q += s;
        px = [q, v];
      }
      return [[p[0] + c.bak[0] * k, p[1] + c.bak[1] * k, p[2] + c.bak[2] * k], px, n.map((q) => q / L)];
    },
    hucre = (i: number, j: number, yon: number, ic: boolean) => {
      const q = [
        nokta(i, j + 1, yon, ic),
        nokta(i + 1, j + 1, yon, ic),
        nokta(i + 1, j, yon, ic),
        nokta(i, j, yon, ic),
      ];
      for (const k of yon > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) kose(...q[k]);
    };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      let var_ = false;
      for (let u = U(i); u < U(i + 1) && !var_; u += 2)
        for (let v = Vv(j); v < Vv(j + 1); v += 2) if (alfa(u, v) > 40) var_ = true;
      if (!var_) continue;
      hucre(i, j, 1, false);
      if (!o.arka || o.arka === 'yok') continue;
      hucre(i, j, -1, true);
      // kenar gözleri: ön kabuk
      if (
        [
          [i, j],
          [i + 1, j],
          [i, j + 1],
          [i + 1, j + 1],
        ].some(([x, y]) => uz(U(x), Vv(y)) < IC)
      )
        hucre(i, j, 1, true);
    }
}

/** aynı köşeleri birleştirir: ekran kartı her köşeyi bir kez işler */
export function dizinle(g: T.BufferGeometry): T.BufferGeometry {
  if (g.index) return g;
  const ad = Object.keys(g.attributes),
    A = ad.map((k) => g.attributes[k] as T.BufferAttribute),
    n = A[0].count,
    yer = new Map<string, number>(),
    ix: number[] = [],
    al: number[] = [];
  for (let i = 0; i < n; i++) {
    let k = '';
    for (const a of A) for (let q = 0; q < a.itemSize; q++) k += Math.round(a.array[i * a.itemSize + q] * 8192) + ',';
    let y = yer.get(k);
    if (y === undefined) {
      yer.set(k, (y = al.length));
      al.push(i);
    }
    ix.push(y);
  }
  const o = new T.BufferGeometry();
  // eni sıfıra inmiş üçgenler atılır
  o.setIndex(
    ix.filter((_, i) => {
      const [a, b, c] = [0, 1, 2].map((q) => ix[i - (i % 3) + q]);
      return a !== b && b !== c && a !== c;
    }),
  );
  A.forEach((a, j) => {
    const d = new Float32Array(al.length * a.itemSize);
    al.forEach((i, y) => {
      for (let q = 0; q < a.itemSize; q++) d[y * a.itemSize + q] = a.array[i * a.itemSize + q];
    });
    o.setAttribute(ad[j], new T.BufferAttribute(d, a.itemSize));
  });
  return o;
}

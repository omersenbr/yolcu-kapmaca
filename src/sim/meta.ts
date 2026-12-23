/* ================= KALICI İLERLEME: şoför seviyesi (XP) ve kademeli başarımlar =================
   Ömür boyu sayaçlar yk-meta’da. Sayılar ECO.meta, metinler DLG.meta. Rastgele sayı çekmez.
   Ödüller kariyer cüzdanına gider (ekran: src/ui/meta.ts). */
import { ECO } from './content';
import { kayitDegisince, load, save } from './storage';

export interface Meta {
  xp: number;
  /** sayaç adı → değer (en yüksek tutulanlar: komboEn, rekor) */
  s: Record<string, number>;
  /** başarım id → alınmış kademe sayısı (0–3) */
  al: Record<string, number>;
}
const KEY = 'yk-meta';
let M: Meta | null = null;
export function meta(): Meta {
  if (M) return M;
  try {
    M = JSON.parse(load(KEY, 'null'));
  } catch (e) {
    M = null;
  }
  if (!M || typeof M.xp !== 'number') M = { xp: 0, s: {}, al: {} };
  return M;
}
kayitDegisince(() => (M = null));
const persist = () => save(KEY, JSON.stringify(meta()));

/** seviye n’e (1’den) ulaşmak için toplam XP */
export const xpFor = (n: number) => (n <= 1 ? 0 : Math.round(ECO.meta.taban * Math.pow(n - 1, ECO.meta.us)));
export function level(xp = meta().xp) {
  let n = 1;
  while (xp >= xpFor(n + 1)) n++;
  return { n, cur: xp - xpFor(n), need: xpFor(n + 1) - xpFor(n) };
}

export interface Gain {
  /** atlanılan seviyeler */
  levels: number[];
  /** yeni hazır olan başarımlar: [id, kademe 0–2] */
  ready: [string, number][];
}
/** sayaç artır (max: o sayaç için en yüksek değeri tut) */
export function bump(name: string, by = 1, max = false): Gain {
  const m = meta();
  const before = readySet();
  const lv = level().n;
  if (max) m.s[name] = Math.max(m.s[name] || 0, by);
  else m.s[name] = (m.s[name] || 0) + by;
  const x = (ECO.meta.xp as Record<string, number>)[name];
  if (x && !max) m.xp += x * by;
  persist();
  const lv2 = level().n;
  const levels: number[] = [];
  for (let i = lv + 1; i <= lv2; i++) levels.push(i);
  const ready = readyList().filter(([id, k]) => !before.has(id + k));
  return { levels, ready };
}
export function addXp(n: number): number[] {
  const lv = level().n;
  meta().xp += Math.round(n);
  persist();
  const out: number[] = [];
  for (let i = lv + 1; i <= level().n; i++) out.push(i);
  return out;
}

type Def = { id: string; sayac: string; hedef: number[]; odul: { tl?: number; usd?: number }[] };
export const defs = (): Def[] => ECO.meta.basarimlar;
/** başarımın durumu: alınmış kademe, sıradaki hedef, ilerleme, hazır mı */
export function state(d: Def) {
  const m = meta();
  const k = m.al[d.id] || 0;
  const v = m.s[d.sayac] || 0;
  const done = k >= d.hedef.length;
  const hedef = d.hedef[Math.min(k, d.hedef.length - 1)];
  return { k, v, hedef, done, ready: !done && v >= hedef, odul: d.odul[Math.min(k, d.odul.length - 1)] };
}
export function readyList(): [string, number][] {
  return defs()
    .map((d) => [d, state(d)] as const)
    .filter(([, s]) => s.ready)
    .map(([d, s]) => [d.id, s.k] as [string, number]);
}
const readySet = () => new Set(readyList().map(([id, k]) => id + k));
/** ödülü al: kademeyi ilerletir, ödülü döndürür (cüzdana ekleme çağıranda) */
export function claim(id: string) {
  const d = defs().find((x) => x.id === id);
  if (!d) return null;
  const s = state(d);
  if (!s.ready) return null;
  meta().al[id] = s.k + 1;
  persist();
  return { kademe: s.k, odul: s.odul };
}
/** seviye ödülü: her seviyede ₺, her usdHer seviyede bir dolar, 10’un katlarında büyük dolar */
export function levelReward(n: number) {
  const R = ECO.meta.seviyeOdul;
  return { tl: R.tl * n, usd: n % 10 === 0 ? R.usdBuyuk : n % R.usdHer === 0 ? R.usd * (n / R.usdHer) : 0 };
}

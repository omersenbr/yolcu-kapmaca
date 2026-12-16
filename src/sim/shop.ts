/* ================= MAĞAZA: sahip olunan eşyalar, fiyatlar, günün fırsatı, günlük sandık =================
   Cüzdan kariyerin cüzdanıdır: ₺ kasa, $ turist doları. Fiyatlar data/ekonomi.json → magaza, adlar
   data/dialoglar.json → shop. Ekrandan bağımsız (ekran: src/ui/shop.ts). */
import { DLG, ECO } from './content';
import { load, save } from './storage';
import { ORN, WPN } from './state';
import type { Career } from './career';

export type Kind = 'sus' | 'kavga' | 'korna';
export interface Item {
  id: string;
  t: string;
  kind: Kind;
  tl?: number;
  usd?: number;
  n: string;
}

const OWN = 'yk-sahip';
const FREE = ['none', 'standart'];
let owned: Set<string> | null = null;

function own(): Set<string> {
  if (owned) return owned;
  let a: string[] = [];
  try {
    a = JSON.parse(load(OWN, '[]'));
  } catch (e) {
    a = [];
  }
  owned = new Set(a.concat(FREE));
  // önceki sürümde bedava takılmış olan eşya elden alınmaz
  const before = owned.size;
  owned.add(ORN);
  owned.add(WPN);
  owned.add(horn());
  if (owned.size !== before) persist();
  return owned;
}
const persist = () => save(OWN, JSON.stringify([...(owned || [])].filter((x) => !FREE.includes(x))));

export const isOwned = (id: string) => own().has(id);
export function grant(id: string) {
  own().add(id);
  persist();
}

/* ---- korna ---- */
export const horn = () => load('yk-korna', 'standart');
export const setHorn = (id: string) => save('yk-korna', id);

/* ---- katalog ---- */
export function catalog(kind?: Kind): Item[] {
  const P = ECO.magaza.esyalar;
  const mk = (i: { id: string; t: string }, k: Kind): Item => ({ id: i.id, t: i.t, kind: k, ...(P[i.id] || { n: 'siradan' }) });
  const all = [
    ...DLG.shop.ornaments.map((i) => mk(i, 'sus')),
    ...DLG.shop.weapons.map((i) => mk(i, 'kavga')),
    ...DLG.shop.horns.map((i) => mk(i, 'korna')),
  ];
  return kind ? all.filter((i) => i.kind === kind) : all;
}
export const itemById = (id: string) => catalog().find((i) => i.id === id);
export const forSale = (i: Item) => !!(i.tl || i.usd);

/** gün anahtarı: yerel takvim günü */
export const dayKey = (now: number) => {
  const d = new Date(now);
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
};

/** günün fırsatı: o gün henüz alınmamış eşyalardan biri, gün boyu aynı */
export function dealId(now: number): string | null {
  const pool = catalog().filter((i) => forSale(i) && !isOwned(i.id));
  if (!pool.length) return null;
  let h = dayKey(now);
  h = (h * 2654435761) >>> 0;
  return pool[h % pool.length].id;
}
export function price(i: Item, now: number) {
  const off = dealId(now) === i.id ? ECO.magaza.firsatIndirim : 0;
  const f = (v?: number) => (v ? Math.round((v * (100 - off)) / 100) : 0);
  return { tl: f(i.tl), usd: f(i.usd), off };
}
export function canBuy(c: Career | null, i: Item, now: number) {
  if (!c || isOwned(i.id) || !forSale(i)) return false;
  const p = price(i, now);
  return c.kasa >= p.tl && c.dolar >= p.usd;
}
export function buy(c: Career, i: Item, now: number) {
  if (!canBuy(c, i, now)) return false;
  const p = price(i, now);
  c.kasa -= p.tl;
  c.dolar -= p.usd;
  grant(i.id);
  return true;
}

/* ---- günlük sandık ---- */
export const chestReady = (now: number) => +load('yk-sandik', '0') !== dayKey(now);
export type Chest = { tur: 'tl' | 'usd' | 'esya'; tutar?: number; id?: string };
/** r: 0–1 arası üç rastgele sayı veren işlev (testte sabitlenebilir) */
export function openChest(c: Career, now: number, r: () => number): Chest | null {
  if (!chestReady(now)) return null;
  save('yk-sandik', String(dayKey(now)));
  const S = ECO.magaza.sandik,
    w = S.agirlik;
  const between = (a: number[]) => Math.round(a[0] + r() * (a[1] - a[0]));
  let x = r() * (w.tl + w.usd + w.esya);
  const pool = catalog().filter((i) => forSale(i) && !isOwned(i.id) && i.n !== 'efsane');
  if (x >= w.tl + w.usd && pool.length) {
    const it = pool[Math.floor(r() * pool.length)];
    grant(it.id);
    return { tur: 'esya', id: it.id };
  }
  if (x >= w.tl) {
    const t = between(S.usd);
    c.dolar += t;
    return { tur: 'usd', tutar: t };
  }
  const t = Math.round(between(S.tl) / 100) * 100;
  c.kasa += t;
  return { tur: 'tl', tutar: t };
}

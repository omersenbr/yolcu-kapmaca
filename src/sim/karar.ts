/* ================= GÜNÜN KARARI (kariyer): vardiya başında seçilen kart =================
   Kartlar ekonomi.json → gununKarari, metinler dialoglar.json → gununKarari. Seçilen kart G.karar’da durur;
   çarpanları vardiya çarpanlarına (career.ts → shiftMods → mods()) katılır. */
import type { Career, Role } from './career';
import { ECO } from './content';
import { spawnPaxAt } from './events';
import { isRoad, tch } from './grid';
import { G, mods } from './state';

export interface Karar {
  id: string;
  maliyet: number;
  benzin?: number;
  yildiz?: number;
  ucret?: number;
  suphe?: number;
  durakci?: number;
  bahsis?: number;
  ceza?: number;
  yakinYolcuSn?: number;
}
export const kararlar = (role: Role): Karar[] => ECO.gununKarari[role];
export const kararDef = (role: Role, id?: string | null): Karar | undefined =>
  id ? kararlar(role).find((k) => k.id === id) : undefined;
/** peşin bedeli kariyer kasasından öder; para yetmezse false */
export function kararOde(c: Career, role: Role, id: string): boolean {
  const k = kararDef(role, id);
  if (!k || c.kasa < k.maliyet) return false;
  c.kasa -= k.maliyet;
  return true;
}
/** kartın vardiya çarpanlarına etkisi */
export const kararMods = (role: Role, id?: string | null) => {
  const k = kararDef(role, id);
  return {
    ucret: k?.ucret ?? 1,
    benzin: k?.benzin ?? 1,
    yildizEk: k?.yildiz ?? 0,
    supheEk: k?.suphe ?? 0,
    durakciMul: k?.durakci ?? 1,
    bahsisMul: k?.bahsis ?? 1,
    yakinYolcuSn: k?.yakinYolcuSn ?? 0,
  };
};
/** Avukat Sigortası: vardiyada ilk bağlanmayı karşılar; ödenecek cezayı döndürür (yoksa 0) */
export function sigorta(): number {
  if (!G || G.karar !== 'avukat' || G.sigortaBitti) return 0;
  G.sigortaBitti = true;
  return kararDef('tag', 'avukat').ceza;
}
/** Uygulama Boost: oyuncunun yakınında düzenli olarak ek yolcu */
export function yakinYolcuTick(w: number) {
  const sn = mods().yakinYolcuSn;
  if (!sn || (G.boostT = (G.boostT ?? sn) - w) > 0) return;
  G.boostT = sn;
  const Y = ECO.gununKarari.yakinYolcu,
    P = G.player,
    uzak = (x: number, y: number) => Math.abs(x - P.x) + Math.abs(y - P.y);
  if (G.pax.filter((p) => p.state === 'wait' && uzak(p.x, p.y) <= Y.max).length >= Y.enFazla) return;
  const px = Math.round(P.x),
    py = Math.round(P.y),
    kare: number[][] = [];
  for (let y = py - Y.max; y <= py + Y.max; y++)
    for (let x = px - Y.max; x <= px + Y.max; x++)
      if (uzak(x, y) >= Y.min && uzak(x, y) <= Y.max && isRoad(x, y) && 'cs'.includes(tch(x, y))) kare.push([x, y]);
  if (kare.length) spawnPaxAt(kare, null, null);
}

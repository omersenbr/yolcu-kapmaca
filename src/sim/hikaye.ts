/* ================= MÜDAVİM HİKÂYELERİ (yalnız kariyer): her müdavimin 4 bölümü, her binişte sıradaki =================
   Vardiyada G.mudavimBolum kariyer kaydının kopyasıdır; ilerleme G.stats.bolum’da toplanır, endShift kayda yazar.
   Metinler dialoglar.json → mudavimHikaye, sayılar ekonomi.json → mudavim.hikaye. Kart: src/dialog/rideEvents.ts. */
import { DLG, ECO } from './content';
import { kasa, ozet } from './fis';
import { relation } from './ridelife';
import { G } from './state';
import type { Pax } from './types';

export interface Secenek {
  t: string;
  cevap: string;
  iliski: number;
  bahsis: number;
}
export interface Bolum {
  acilis: string;
  soru: string;
  secenekler: Secenek[];
}
export const BOLUM_SAYISI = 4;
export const hikayeOf = (id: string): { hatira: { ad: string; d: string }; manset: string[]; bolumler: Bolum[] } =>
  DLG.mudavimHikaye[id];
/** kaç bölüm tamamlandı (0–4) */
export const bolumNo = (id: string): number => (G && G.mudavimBolum && G.mudavimBolum[id]) || 0;

/** yolcu müdavimse, küs değilse ve hikâyesi bitmediyse bu yolculukta sıradaki bölüm açılır (yolculukta bir kez) */
export function hikayeHazir(p: Pax): boolean {
  const H = ECO.mudavim.hikaye;
  return (
    !!G.career &&
    !G.proto &&
    !!p.mudavim &&
    !p.hikaye &&
    (p.driven || 0) >= H.mesafe &&
    !!hikayeOf(p.mudavim) &&
    bolumNo(p.mudavim) < BOLUM_SAYISI &&
    relation(p.mudavim) >= H.enAzIliski
  );
}

/** seçim yapıldı: ilişki ve bahşiş işlenir, bölüm ilerler. Dönen: 4. bölüm bittiyse tek seferlik ikramiye, yoksa 0 */
export function bolumBitir(p: Pax, s: Secenek): number {
  const id = p.mudavim,
    S = G.stats,
    n = bolumNo(id) + 1;
  p.hikaye = true;
  S.mudavim[id] = (S.mudavim[id] || 0) + s.iliski;
  if (s.bahsis) kasa('bahsis', s.bahsis);
  G.mudavimBolum[id] = n;
  (S.bolum ||= {})[id] = n;
  if (n < BOLUM_SAYISI) return 0;
  const odul = ECO.mudavim.hikaye.ikramiye;
  kasa('bahsis', odul);
  ozet('hikayeSon');
  G.hikayeManset = id; // gün sonunda bu hikâyenin manşeti basılır (ui/ceremony.ts)
  return odul;
}

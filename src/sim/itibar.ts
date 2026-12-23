/* ================= SEMT İTİBARI (yalnız kariyer): semt adı → −100..+100 =================
   Vardiyada G.itibar kariyer kaydının kopyasıdır; değişimler G.stats.itibar’da toplanır, endShift kayda ekler.
   Sayılar ekonomi.json → itibar, metinler dialoglar.json → itibar. */
import { bus } from './bus';
import { DLG, ECO } from './content';
import { G } from './state';
import { T, clamp } from './util';

const I = () => ECO.itibar;
export const itibarOf = (semt: string): number => (G && G.career && G.itibar && G.itibar[semt]) || 0;
export const sevilen = (semt: string) => itibarOf(semt) >= I().iyiEsik;
export const kustu = (semt: string) => itibarOf(semt) <= I().kotuEsik;

export function itibarDegis(semt: string, tur: 'teslim' | 'ihlal') {
  if (!G || !G.career || !G.itibar || !G.stats || !semt || semt === 'Köprü') return;
  // aynı olayın halkaları (durak ihlali → kavga → şikayet) tek ihlal sayılır
  if (tur === 'ihlal') {
    if (G.ihlalSemt === semt && G.clock - G.ihlalT < I().ihlalAraSn) return;
    G.ihlalSemt = semt;
    G.ihlalT = G.clock;
  }
  const once = itibarOf(semt),
    yeni = clamp(once + I()[tur], -100, 100),
    S = (G.stats.itibar ||= {});
  G.itibar[semt] = yeni;
  S[semt] = (S[semt] || 0) + yeni - once;
  // eşik geçildi: oyuncu etkiyi bir kez duysun
  const M = DLG.itibar,
    msg = once < I().iyiEsik && yeni >= I().iyiEsik ? M.iyi : once > I().kotuEsik && yeni <= I().kotuEsik ? M.kotu : '';
  if (msg) setTimeout(() => bus.toast(T(msg, { semt }), msg === M.kotu), 2600);
}

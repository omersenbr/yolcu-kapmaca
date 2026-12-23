/* ================= TELSİZ BANDI: oyunu durdurmayan tek satırlık anons ve muhabbet =================
   Taktik anonslar simülasyondan bus.telsiz(tur) ile gelir (yolcu dalgası, trafik, gece, hava); boş zamanda
   role göre muhabbet döner. Metinler dialoglar.json → telsizMuhabbet, sayılar ekonomi.json → telsiz.
   Kendi rastgele üreteci var; prototip modunda (yk-prototip=1) kapalıdır. */
import { $ } from '../core/dom';
import { DLG, ECO } from '../sim/content';
import { G } from '../sim/state';
import { T } from '../sim/util';
import { sfx } from '../audio/sound';

let seed = Date.now() & 0x7fffffff;
const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
let acik = 0, // bant kaç saniye daha görünecek
  sonraki = 0, // sıradaki muhabbete kalan süre
  bekleyen: { metin: string; t: number } | null = null;
/** torba: havuz bitmeden aynı söz gelmez */
const torba: Record<string, string[]> = {};
function cek(ad: string, havuz: string[]): string {
  if (!torba[ad] || !torba[ad].length) torba[ad] = havuz.slice();
  return torba[ad].splice(Math.floor(rand() * torba[ad].length) % torba[ad].length, 1)[0];
}
const C = () => ECO.telsiz;
const ara = () => C().araMin + rand() * (C().araMax - C().araMin);

function goster(metin: string) {
  const el = $('telsiz'),
    p = $('telsizTxt') as HTMLElement;
  p.textContent = metin;
  el.hidden = false;
  $('stage').classList.add('telsizli');
  // uzun mekân adlarında yazı biraz küçülür, satır taşmaz
  p.style.fontSize = '';
  for (let f = 13; f > 9.5 && p.scrollWidth > p.clientWidth; f -= 0.5) p.style.fontSize = f + 'px';
  acik = C().gosterSn;
  sfx('telsiz');
}
function gizle() {
  acik = 0;
  $('telsiz').hidden = true;
  $('stage').classList.remove('telsizli');
}
/** taktik anons: sahne açıksa kapanınca söylenir, bu arada bayatlarsa atlanır */
export function telsiz(tur: string, v: Record<string, any> = {}) {
  if (!G || G.proto) return;
  const M = DLG.telsizMuhabbet.taktik[tur];
  if (M) bekleyen = { metin: T(cek('t:' + tur, M), v), t: C().bekleSn };
}
/** yeni oyun: günün havası duyurulur, muhabbet biraz sonra başlar */
export function telsizReset() {
  gizle();
  bekleyen = null;
  sonraki = C().ilkSn;
  if (G && G.hava) telsiz(G.hava);
}
export function telsizFrame(dt: number) {
  if (!G || G.over || G.proto) {
    if (acik) gizle();
    return;
  }
  if (acik > 0 && ((acik -= dt) <= 0 || !$('comic').hidden)) gizle();
  if (bekleyen && (bekleyen.t -= dt) <= 0) bekleyen = null;
  if (G.busy || G.paused || acik > 0) return;
  if (bekleyen) {
    goster(bekleyen.metin);
    bekleyen = null;
    sonraki = Math.max(sonraki, C().anonsSonrasiSn); // anonsun hemen ardından muhabbet gelmesin
    return;
  }
  if ((sonraki -= dt) > 0) return;
  // bildirim, yardım çağrısı ya da öğretici ekrandayken söz araya girmez
  if ($('toast').classList.contains('show') || !$('radio').hidden || !$('tutor').hidden) return;
  goster(cek(G.role, DLG.telsizMuhabbet[G.role]));
  sonraki = ara();
}

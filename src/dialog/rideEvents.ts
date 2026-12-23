/* ================= YOLCULUK İÇİ OLAYLAR (kariyer): yolcuyla küçük bir seçim kartı =================
   Olaylar data/dialoglar.json → yolculukOlaylari. Seçim bahşişi ve yolcunun vereceği yıldızı etkiler. */
import { bus } from '../sim/bus';
import { DLG } from '../sim/content';
import { G, hourNow } from '../sim/state';
import { evOpen } from '../sim/events';
import { T, rnd } from '../sim/util';
import { LOOK } from '../sim/passengers';
import type { Pax } from '../sim/types';
import { ask, closePanel, openPanel, say, setCast } from './comic';
import { baseVars } from './engine';
import { face } from './portraits';
import { kasa } from '../sim/fis';

/** olay seçimi: rol ve saat tutmalı; turiste yalnızca turist sürümü olan olay çıkar; ağırlık (agirlik, varsayılan 1)
 *  küçük olan absürt olaylar nadir gelir; prof varsa yalnızca o yolcu tiplerine, fem varsa yalnızca o cinsiyete çıkar */
function pickEvent(p: Pax) {
  const h = hourNow(),
    list = DLG.yolculukOlaylari.filter(
      (o) =>
        (o.rol === 'any' || o.rol === G.role) &&
        evOpen(o, h) &&
        (!p.look.tourist || o.turist) &&
        !(o.turistOzel && !p.look.tourist) &&
        (!o.prof || o.prof.includes(p.look.prof)) &&
        (o.fem === undefined || !!p.look.fem === o.fem),
    );
  let sum = 0;
  for (const o of list) sum += o.agirlik ?? 1;
  let r = Math.random() * sum;
  for (const o of list) if ((r -= o.agirlik ?? 1) < 0) return o;
  return list[list.length - 1] || rnd(DLG.yolculukOlaylari);
}
export async function rideEvent(p: Pax) {
  const o = pickEvent(p),
    v = baseVars(p),
    me = G.role === 'tag' ? LOOK.tag : LOOK.taxi1,
    L = p.look;
  bus.stat('olay');
  openPanel('pax', DLG.kariyer.olayBaslik, [
    { svg: face(me, 'neutral'), name: DLG.sahne.ad.sen },
    { svg: face(L, 'neutral'), name: L.name },
  ]);
  // turist kırık Türkçe-İngilizce konuşur (olayın turist sürümü)
  const tr = L.tourist && (o as any).turist ? (o as any).turist : null;
  const ch = await ask(
    L.name,
    T(tr ? tr.soru : o.soru, v),
    o.secenekler.map((x) => ({ t: T(x.t, v), x })),
  );
  const xi = ch.x ? o.secenekler.indexOf(ch.x) : o.secenekler.length - 1,
    x = o.secenekler[xi];
  p.puanEk = (p.puanEk || 0) + x.puan;
  if (x.bahsis) kasa('bahsis', x.bahsis);
  if (x.masraf) kasa('masraf', -x.masraf);
  setCast([
    { svg: face(me, x.puan >= 0 ? 'smile' : 'nervous'), name: DLG.sahne.ad.sen },
    { svg: face(L, x.puan >= 0 ? 'smile' : 'angry'), name: L.name },
  ]);
  const ek =
    (x.bahsis ? ' ' + T(DLG.kariyer.olayBahsis, { bahsis: x.bahsis }) : '') +
    (x.masraf ? ' ' + T(DLG.kariyer.olayMasraf, { masraf: x.masraf }) : '');
  await say(L.name, T(tr ? tr.cevap[xi] : x.cevap, v) + ek);
  closePanel();
}

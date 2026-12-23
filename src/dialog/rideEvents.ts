/* ================= YOLCULUK İÇİ OLAYLAR (kariyer): yolcuyla küçük bir seçim kartı =================
   Olaylar data/dialoglar.json → yolculukOlaylari. Seçim bahşişi ve yolcunun vereceği yıldızı etkiler. */
import { bus } from '../sim/bus';
import { DLG, ECO } from '../sim/content';
import { G, TL, hourNow } from '../sim/state';
import { evOpen } from '../sim/events';
import { T, rnd } from '../sim/util';
import { LOOK } from '../sim/passengers';
import type { Pax } from '../sim/types';
import { ask, closePanel, openPanel, say, setCast } from './comic';
import { baseVars } from './engine';
import { face } from './portraits';
import { kasa } from '../sim/fis';
import { deliver } from '../sim/game';
import { iadeBasla, okut, posSonuc } from '../sim/mikro';
import type { SonraOlay } from '../sim/mikro';
import { bolumBitir, bolumNo, hikayeOf } from '../sim/hikaye';
import { taximeter } from '../sim/passengers';
import { nav } from '../ui/navmap';

/** olay seçimi: rol ve saat tutmalı; turiste yalnızca turist sürümü olan olay çıkar; ağırlık (agirlik, varsayılan 1)
 *  küçük olan absürt olaylar nadir gelir; prof varsa yalnızca o yolcu tiplerine, fem varsa yalnızca o cinsiyete çıkar */
function pickEvent(p: Pax) {
  const h = hourNow(),
    list = DLG.yolculukOlaylari.filter(
      (o) =>
        !o.etiket && // etiketliler teslim sonrası mikro olaylardır (aşağıda)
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

/* ================= MÜDAVİM HİKÂYESİ (sim/hikaye.ts): müdavim önce anlatır, sonra sorar ================= */
export async function hikayeOlay(p: Pax) {
  const id = p.mudavim,
    D = DLG.mudavimHikaye,
    H = hikayeOf(id),
    no = bolumNo(id),
    b = H.bolumler[no],
    v = baseVars(p),
    L = p.look,
    kim = (m: string, y: string) => [
      { svg: face(ben(), m), name: DLG.sahne.ad.sen },
      { svg: face(L, y), name: L.name },
    ];
  bus.stat('hikaye');
  openPanel('pax', T(D.baslik, { ad: L.name, n: no + 1 }), kim('neutral', 'neutral'));
  await say(L.name, T(b.acilis, v));
  const ch = await ask(
      L.name,
      T(b.soru, v),
      b.secenekler.map((x) => ({ t: T(x.t, v), x })),
    ),
    x = ch.x || b.secenekler[b.secenekler.length - 1],
    odul = bolumBitir(p, x);
  setCast(x.iliski >= 0 ? kim('smile', 'smile') : kim('nervous', 'angry'));
  await say(L.name, T(x.cevap, v) + (x.bahsis ? ' ' + T(DLG.kariyer.olayBahsis, { bahsis: x.bahsis }) : ''));
  closePanel();
  if (odul) {
    bus.juice('hatira');
    bus.toast(T(D.kazandin, { hatira: H.hatira.ad, ad: L.name, odul: odul.toLocaleString('tr-TR') }));
  } else bus.toast(D.devam);
}

/* ================= MİKRO OLAYLAR (sim/mikro.ts): etiketli kartlar, teslimin hemen öncesi ve sonrası ================= */
const etiketli = (etiket: string) => rnd(DLG.yolculukOlaylari.filter((o) => o.etiket === etiket));
const ben = () => (G.role === 'tag' ? LOOK.tag : LOOK.taxi1);

/** yolcu indi, arka koltukta bir şey kaldı: geri götür ya da okut */
export async function sonraOlay(s: SonraOlay) {
  const o = etiketli('unutulan'),
    M = DLG.mikro,
    v = baseVars(s.p);
  openPanel('pax', M.unutulanBaslik, [{ svg: face(ben(), 'shock'), name: M.sen }]);
  const ch = await ask(
    M.sen,
    T(o.soru, v),
    o.secenekler.map((x) => ({ t: T(x.t, v), k: x.k })),
  );
  closePanel();
  if (ch.k === 'iade') {
    iadeBasla(s);
    nav.mark = [G.iade.x, G.iade.y]; // pembe yol; süre bitince ya da varınca kalkar (ui/navmap.ts)
    nav.iade = true;
  } else okut(s);
}
/** ödeme krizi: 5 saniyelik karar, ardından teslim kaldığı yerden sürer */
export async function posKrizi(p: Pax) {
  const o = etiketli('pos'),
    M = DLG.mikro,
    v = baseVars(p),
    L = p.look;
  const kim = (m: string, y: string) => [
    { svg: face(ben(), m), name: M.sen },
    { svg: face(L, y), name: L.name },
  ];
  openPanel('pax', M.posBaslik, kim('neutral', 'nervous'));
  const ch = await ask(
    L.name,
    T(o.soru, v),
    o.secenekler.map((x) => ({ t: T(x.t, v), x })),
    null,
    ECO.mikro.pos.sure,
  );
  const ucret = G.role === 'tag' ? Math.round(p.fare * TL().fare) : taximeter(Math.round(p.driven || 0), p.cross),
    { iyi, ek } = posSonuc(p, ch.timeout ? 'sure' : ch.x.k, ucret);
  setCast(iyi && !ch.timeout ? kim('smile', 'smile') : kim('nervous', 'angry'));
  await say(
    L.name,
    T(ch.timeout ? (o as any).sure : iyi ? ch.x.cevap : ch.x.cevapKotu, v) +
      (ek ? T(ek > 0 ? M.ek : M.kayip, { n: Math.abs(ek) }) : ''),
  );
  closePanel();
  if (G.player.carry === p) deliver(G.player);
}

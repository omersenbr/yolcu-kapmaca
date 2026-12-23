/* ================= MİKRO OLAYLAR: unutulan eşya (teslimden sonra) ve ödeme krizi (teslim anında) =================
   Kartlar dialoglar.json → yolculukOlaylari (etiket: unutulan / pos), panel src/dialog/rideEvents.ts.
   Sayılar ekonomi.json → mikro. Kariyerde, hızlı günde ve odada çalışır; prototip modunda kapalı. */
import { onPlayer, startChase } from './ai';
import { bus } from './bus';
import { DLG, ECO } from './content';
import { kasa, ozet } from './fis';
import { cinematic, fx } from './game';
import { ROADS, isRoad } from './grid';
import { yildizDegis } from './ridelife';
import { G, mods, sans } from './state';
import type { Ent, Pax } from './types';
import { T, dist } from './util';

const M = () => ECO.mikro;
/** yolcu ücreti çarpanıyla büyüyen tutar (en yakın 10 ₺) */
const olcek = (n: number) => Math.round((n * mods().fareMul) / 10) * 10;
const uygunYolcu = (p: Pax) => !G.proto && !p.look.tourist && !p.look.sting && !p.scam;
/** indikten sonra kart açacak eşya; puanNo: bu yolculuğun G.stats.puanlar içindeki yeri */
export interface SonraOlay {
  p: Pax;
  t: number;
  bekle: number;
  puanNo: number;
}
export interface Iade {
  x: number;
  y: number;
  t: number;
  toplam: number;
  olay: SonraOlay;
}

/** teslim oldu (rideDone): yolcu düşük ihtimalle arabada bir şey unuttu */
export function mikroTeslim(p: Pax, sikayet: boolean) {
  const U = M().unutulan;
  if (!uygunYolcu(p) || sikayet || G.sonraOlay || G.iade || G.lastRide || sans() >= U.ihtimal) return;
  G.sonraOlay = {
    p,
    t: U.min + sans() * (U.max - U.min),
    bekle: U.bekle,
    puanNo: G.stats ? G.stats.puanlar.length : -1,
  };
}
/** ödeme anı: yolcu inmeden önce kriz çıktıysa sahne açılır, teslim sahnenin sonunda yapılır */
export function posKrizi(p: Pax): boolean {
  if (!uygunYolcu(p) || p.posBakildi || p.fixed || G.busy) return false;
  p.posBakildi = true;
  if (G.ents.some(onPlayer) || sans() >= M().pos.ihtimal) return false;
  cinematic(G.player.x, G.player.y, 0.3, 'posKrizi', p);
  return true;
}
/** ödeme kararı: k seçeneğin anahtarı (iban | ustu | tartis | sure); ek ₺ ve iyi mi kötü mü bitti */
export function posSonuc(p: Pax, k: string, ucret: number): { iyi: boolean; ek: number } {
  const s = M().pos.secenek[k] || M().pos.secenek.sure,
    iyi = !s.kotu || sans() < s.sans,
    r = iyi ? s.iyi : s.kotu,
    ek = Math.round(ucret * r.oran);
  p.puanEk = (p.puanEk || 0) + r.puan;
  if (ek > 0) kasa('bahsis', ek);
  else if (ek < 0) kasa('masraf', ek);
  return { iyi, ek };
}

/** her kare (w: dünya zamanı) */
export function mikroTick(w: number) {
  const o = G.sonraOlay as SonraOlay | null;
  if (o && !G.busy) {
    o.t -= w;
    // peşinde biri varken kart açılmaz; uzun sürerse eşya unutulur gider
    if (o.t <= 0) {
      if (!G.ents.some(onPlayer) && !G.player.carry) {
        G.sonraOlay = null;
        cinematic(G.player.x, G.player.y, 0.3, 'sonraOlay', o);
      } else if (o.t < -o.bekle) G.sonraOlay = null;
    }
  }
  const i = G.iade as Iade | null;
  if (!i || G.busy) return;
  i.t -= w;
  if (dist(G.player, i) < 0.8) {
    G.iade = null;
    const n = olcek(M().unutulan.iadeBahsis),
      soz = DLG.mikro.iadeOldu as string[];
    kasa('bahsis', n);
    ozet('esyaIade');
    yildizDegis(i.olay.puanNo, 5, 'esyaIade');
    fx(i.x, i.y, '+₺' + n, '#2f9e44');
    bus.juice('iade');
    bus.toast(T(soz[Math.floor(sans() * soz.length)], { yolcu: i.olay.p.look.name, bahsis: n }));
    bus.hud();
  } else if (i.t <= 0) {
    G.iade = null;
    bus.toast(T(DLG.mikro.iadeGec, { yolcu: i.olay.p.look.name }), true);
  }
}
/** “Geri dönüp ver”: yolcu indiği yerde kısa süre bekler */
export function iadeBasla(o: SonraOlay) {
  const sn = M().unutulan.iadeSn;
  G.iade = { x: o.p.dx, y: o.p.dy, t: sn, toplam: sn, olay: o };
  bus.toast(T(DLG.mikro.iadeBasla, { yolcu: o.p.look.name, sn }));
}
/** “Okut”: anında nakit; bazen polis peşe düşer */
export function okut(o: SonraOlay) {
  const U = M().unutulan,
    n = olcek(U.okutNakit),
    polis = sans() < U.polisSans && polisTakibi();
  kasa('bahsis', n);
  yildizDegis(o.puanNo, null, 'esyaOkut', U.yildizCeza);
  fx(G.player.x, G.player.y, '+₺' + n, '#2f9e44');
  bus.toast(T(polis ? DLG.mikro.okutPolis : DLG.mikro.okutTemiz, { nakit: n }), polis);
  bus.hud();
}
/** en yakın devriye peşe düşer; uzaktaysa ekran dışında yakın bir yola alınır */
export function polisTakibi(): boolean {
  const U = M().unutulan,
    P = G.player;
  let e: Ent = null;
  for (const q of G.ents)
    if (q.kind === 'police' && !q.isPlayer && !q.seat && !q.chase && (!e || dist(q, P) < dist(e, P))) e = q;
  if (!e) return false;
  if (dist(e, P) > U.polisUzaklik + 2) {
    const yol = ROADS.filter(
        (r) => Math.abs(dist({ x: r[0], y: r[1] }, P) - U.polisUzaklik) < 1.5 && isRoad(r[0], r[1]),
      ),
      t = yol[Math.floor(sans() * yol.length)];
    if (!t) return false;
    Object.assign(e, { x: t[0], y: t[1], tx: t[0], ty: t[1], moving: false });
  }
  startChase(e, P);
  e.lostT = -U.takipSn;
  G.suc = 'esya';
  return true;
}

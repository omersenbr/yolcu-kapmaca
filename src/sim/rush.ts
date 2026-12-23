/* ================= ACİL YOLCU ve KIL PAYI (prototipte yok) =================
   Acil yolcu: binenlerin bir kısmı acele eder; süre içinde teslim edilirse ikramiye. Süre dünya zamanıyla
   akar (sahne ve duraklatmada durur). Kıl payı: nitro açıkken başka araca değmeden yanından geçmek.
   Sayılar ECO.acil, metinler DLG.acil. */
import { DLG, ECO } from './content';
import { DF, G } from './state';
import { T, dist, rnd } from './util';
import { bus } from './bus';
import { fx } from './game';
import type { Pax } from './types';
import { kasa, ozet } from './fis';

const A = () => ECO.acil;
const vars = (p: Pax, extra: Record<string, any> = {}) => ({
  yolcu: p.look.name,
  hedef: p.dest,
  sabi: DLG.surucuHitap.sabi,
  ...extra,
});

/** oyuncuya binen yolcu: belki acil */
export function maybeRush(p: Pax) {
  if (G.proto || !p.m || p.m < A().minMesafe || p.look.sting || Math.random() >= A().ihtimal) return;
  const lim = (((p.m / 4.5) * 1.5 + 6) * DF().patience * A().sure) / DF().world;
  G.acil = { p, left: lim, total: lim, done: false };
  const sebep = T(rnd(DLG.acil.sebepler), vars(p));
  setTimeout(() => bus.toast(T(DLG.acil.bindi, vars(p, { sebep, sn: Math.round(lim) }))), 700);
}

/** her kare (dünya zamanı w) */
export function rushTick(w: number) {
  const R = G.acil;
  if (!R) return;
  if (G.player.carry !== R.p) {
    G.acil = null; // yolcu indi ya da başka sahneyle gitti
    return;
  }
  if (R.done) return;
  R.left -= w;
  if (R.left <= 0) {
    R.left = 0;
    R.done = true;
    bus.juice('acilKacti');
    bus.toast(T(rnd(DLG.acil.kacti), vars(R.p)), true);
  }
}

/** teslimde: süre içindeyse ikramiye */
export function rushDeliver(p: Pax) {
  const R = G.acil;
  if (!R || R.p !== p) return;
  G.acil = null;
  if (R.done) {
    p.puanEk = (p.puanEk || 0) - A().gecPuan;
    setTimeout(() => bus.toast(T(rnd(DLG.acil.gec), vars(p))), 1200);
    return;
  }
  const ik = Math.round(A().taban + (p.m || 0) * A().kareBasi + R.left * A().saniyeBasi);
  kasa('bahsis', ik);
  ozet('acilTeslim');
  p.puanEk = (p.puanEk || 0) + 1;
  fx(G.player.x, G.player.y - 0.6, '+₺' + ik, '#2f9e44');
  bus.juice('acil');
  bus.stat('acil');
  setTimeout(() => bus.toast(T(rnd(DLG.acil.yetisti), vars(p, { ikramiye: ik }))), 1100);
}

/** nitro açıkken yanından sıyırarak geçilen araç başına küçük ödül */
export function nearMiss() {
  if (G.proto || G.nitro <= 0 || G.busy) return;
  const P = G.player,
    K = A().kilPayi;
  for (const e of G.ents) {
    if (e === P || e.isPlayer) continue;
    const d = dist(e, P);
    if (d > K.mesafe || d < K.yakin || (e.nm && e.nm > G.clock)) continue;
    e.nm = G.clock + K.bekle;
    kasa('bahsis', K.tl);
    fx(e.x, e.y, rnd(DLG.acil.kilPayi) + ' +₺' + K.tl, '#e08a00');
    bus.stat('kilPayi');
  }
}

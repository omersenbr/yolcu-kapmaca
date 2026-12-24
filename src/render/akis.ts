/* ================= AKICI ARAÇLAR (yalnız çizim) =================
   Oyun mantığı kare kare gider ve köşede yönü bir anda değiştirir. Çizimde konuma küçük bir sapma eklenir: hız
   birden değişince eski hız sürer, sapma yay gibi söner. Köşe yuvarlanır, kalkış ve duruş yumuşar; düz yolda
   sapma sıfırdır, yani araç geriden gelmez. Kare çizilince gerçek konumlar geri konur (akisBitir). */
import { G } from '../sim/state';
import { ECO } from '../sim/content';
import { TS, cam } from './view';

interface Akis {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** sapma ve hızı */
  ox: number;
  oy: number;
  ux: number;
  uy: number;
  /** ortalama hız, stop lambası (0–1), durma süresi */
  hiz: number;
  fren: number;
  dur: number;
  kare: number;
}
const akislar = new WeakMap<object, Akis>(),
  gercek: [any, number, number][] = [],
  MENZIL = 26, // kameradan bu kadar kare uzağa kadar
  SERT = 15, // yayın sertliği
  EN_HIZ = 13; // bundan hızlı yer değişimi sıçramadır (köşe kaydırma)
let kareNo = 0;
/** kritik sönümlü yay: [sapma, hız] → dt sonra */
export function yay(o: number, u: number, w: number, dt: number): [number, number] {
  const j = u + w * o,
    e = Math.exp(-w * dt);
  return [(o + j * dt) * e, (u - w * j * dt) * e];
}
export function akisBasla(dt: number) {
  kareNo++;
  if (!G || G.proto) return;
  const cx = cam.x / TS,
    cy = cam.y / TS;
  for (const e of G.ents) {
    if (!e.isPlayer && (Math.abs(e.x - cx) > MENZIL || Math.abs(e.y - cy) > MENZIL)) continue;
    let q = akislar.get(e);
    if (!q || q.kare !== kareNo - 1 || Math.abs(e.x - q.x) + Math.abs(e.y - q.y) > 1.2) {
      const v = NaN; // ilk karede hız bilinmez
      q = { x: e.x, y: e.y, vx: v, vy: v, ox: 0, oy: 0, ux: 0, uy: 0, hiz: 0, fren: 0, dur: 9, kare: 0 };
      akislar.set(e, q);
    } else if (!G.paused && dt > 0) {
      let vx = (e.x - q.x) / dt,
        vy = (e.y - q.y) / dt;
      if (q.vx === q.vx) {
        if (Math.hypot(vx, vy) > EN_HIZ) {
          q.ox -= e.x - q.x - q.vx * dt;
          q.oy -= e.y - q.y - q.vy * dt;
          vx = q.vx;
          vy = q.vy;
        }
        q.ux += q.vx - vx;
        q.uy += q.vy - vy;
      }
      [q.ox, q.ux] = yay(q.ox, q.ux, SERT, dt);
      [q.oy, q.uy] = yay(q.oy, q.uy, SERT, dt);
      const v = Math.hypot(vx, vy);
      q.dur = v < 0.05 ? q.dur + dt : 0;
      const bas = (v < q.hiz * 0.6 && q.hiz > 0.6) || (e.isPlayer ? G.brake : q.dur > 0 && q.dur < 4);
      q.hiz += (v - q.hiz) * (1 - Math.exp(-5 * dt));
      q.fren += ((bas ? 1 : 0) - q.fren) * (1 - Math.exp(-(bas ? 22 : 9) * dt));
      if (q.fren < 0.02) q.fren = 0;
      q.vx = vx;
      q.vy = vy;
      q.x = e.x;
      q.y = e.y;
    }
    q.kare = kareNo;
    gercek.push([e, e.x, e.y]);
    e.x += q.ox;
    e.y += q.oy;
  }
}
export function akisBitir() {
  for (const [e, x, y] of gercek) {
    e.x = x;
    e.y = y;
  }
  gercek.length = 0;
}
/** stop lambasının yanma oranı */
export const frenIsigi = (e: object) => akislar.get(e)?.fren || 0;

/** yolcu binince ya da inince süspansiyon yaylanması: [en, boy] çarpanı (yayT: sim/game.ts) */
export function yaylanma(e: any): [number, number] {
  const T = ECO.surusHissi.yaySn;
  if (!e.isPlayer || !(e.yayT > 0) || !T) return [1, 1];
  const u = 1 - e.yayT / T, // 0 → 1: çöker, geri teper, oturur
    k = Math.sin(u * Math.PI * 2) * (1 - u * 0.5);
  return [1 + 0.08 * k, 1 - 0.14 * k];
}

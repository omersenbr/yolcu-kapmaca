/* ================= SÜRÜŞ EFEKTLERİ: dönüş önizleme oku, fren lambası, lastik izi, nitro hız çizgileri =================
   Çizimler harita pikselinde (px) yapılır; üstten görünümde doğrudan, 2.5D’de yere serili dönüşümle basılır.
   Rastgele sayı kullanılmaz; prototip modunda (yk-prototip=1) hepsi kapalıdır. Sayılar ekonomi.json → surusHissi. */
import { reduce } from '../core/dom';
import { ECO } from '../sim/content';
import { isRoad } from '../sim/grid';
import { want, wantT } from '../sim/movement';
import { G } from '../sim/state';
import { hsh } from '../sim/util';
import { DPR, TS, VH, VW, ctx, px } from './view';

const INK = '#1B1A17';
const H = () => ECO.surusHissi;

/* ---- kamera: nitroda çok hafif uzaklaşma ---- */
export const nitroZoom = () => (G && !G.proto && G.nitro > 0 && !G.cine && !G.paused && !reduce ? 1 - H().nitroUzaklasma : 1);

/* ---- bekleyen yön ---- */
/** okun yeri ve yönü; bekleyen yön yoksa null. donus: kavşakta kıvrılan ok, değilse aracın yanında düz ok */
export function turnHint(): { x: number; y: number; from: number[]; to: number[]; donus: boolean } | null {
  if (!G || G.proto || G.over || G.busy || G.paused || !want) return null;
  const P = G.player,
    d = P.dir,
    bekler = G.thr < 1; // DUR’da ya da kalkışta yön saklanır (movement.ts → decide)
  if (!d || (d[0] === want[0] && d[1] === want[1])) return null;
  if (!bekler && G.clock - wantT >= 0.9) return null;
  if (G.brake) return { x: P.x + want[0] * 0.95, y: P.y + want[1] * 0.95, from: want, to: want, donus: false };
  let x = P.moving ? P.tx : Math.round(P.x),
    y = P.moving ? P.ty : Math.round(P.y);
  const ters = d[0] === -want[0] && d[1] === -want[1];
  for (let i = 0; !ters && i < H().okKare; i++) {
    if (isRoad(x + want[0], y + want[1])) return { x, y, from: d, to: want, donus: true };
    if (!isRoad(x + d[0], y + d[1])) break;
    x += d[0];
    y += d[1];
  }
  // yakında o yöne yol yok: ok aracın önünde bekler
  return { x: P.x + d[0] * 1.1, y: P.y + d[1] * 1.1, from: want, to: want, donus: false };
}
export function drawTurnArrow(t: number) {
  const h = turnHint();
  if (!h) return;
  const { from: a, to: b } = h,
    X = px(h.x),
    Y = px(h.y),
    n = TS * (0.05 + 0.05 * Math.sin(t * 9)), // hafif ileri geri
    ux = TS * 0.62,
    kol = TS * 0.3, // okun gövdesi buraya kadar
    uc = ux + n,
    w = TS * 0.3;
  const govde = () => {
    ctx.beginPath();
    ctx.moveTo(X - a[0] * ux, Y - a[1] * ux);
    if (h.donus) ctx.quadraticCurveTo(X, Y, X + b[0] * (kol + n), Y + b[1] * (kol + n));
    else ctx.lineTo(X + b[0] * (kol + n), Y + b[1] * (kol + n));
  };
  const ucgen = () => {
    const kx = X + b[0] * (kol - TS * 0.04 + n),
      ky = Y + b[1] * (kol - TS * 0.04 + n);
    ctx.beginPath();
    ctx.moveTo(X + b[0] * uc, Y + b[1] * uc);
    ctx.lineTo(kx - b[1] * w, ky + b[0] * w);
    ctx.lineTo(kx + b[1] * w, ky - b[0] * w);
    ctx.closePath();
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // önce mürekkep, sonra düz renk
  ctx.strokeStyle = ctx.fillStyle = INK;
  ctx.lineWidth = TS * 0.34;
  govde();
  ctx.stroke();
  ctx.lineWidth = TS * 0.15;
  ucgen();
  ctx.stroke();
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#ffe11f';
  ctx.lineWidth = TS * 0.19;
  govde();
  ctx.stroke();
  ucgen();
  ctx.fill();
  ctx.restore();
}

/* ---- fren ---- */
/** arka lambalar: fren basılıyken yanar (aracın arkası d yönünün tersi) */
export function drawBrakeLights() {
  if (!G || G.proto || !G.brake || G.over) return;
  const P = G.player,
    d = P.dir || [0, -1];
  ctx.save();
  for (const s of [-1, 1]) {
    const x = px(P.x) - d[0] * TS * 0.46 - d[1] * TS * 0.15 * s,
      y = px(P.y) - d[1] * TS * 0.46 + d[0] * TS * 0.15 * s;
    ctx.fillStyle = 'rgba(255,45,45,.35)';
    ctx.beginPath();
    ctx.arc(x - d[0] * TS * 0.06, y - d[1] * TS * 0.06, TS * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff3b30';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, TS * 0.03);
    ctx.beginPath();
    ctx.arc(x, y, TS * 0.075, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
/** yoldaki lastik izleri (durma anında bırakılır, kısa sürede solar) */
let izler: { x: number; y: number; d: number[]; t: number }[] = [];
export function lastikIzi() {
  const P = G.player;
  izler.push({ x: P.x, y: P.y, d: P.dir || [0, -1], t: H().lastikIziSn });
}
export function surusFxTick(dt: number) {
  if (!izler.length) return;
  for (const z of izler) z.t -= dt;
  izler = izler.filter((z) => z.t > 0);
}
export const izSifirla = () => (izler = []);
export const izSayisi = () => izler.length;
export function drawSkids() {
  if (!izler.length) return;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = INK;
  ctx.lineWidth = TS * 0.09;
  for (const z of izler) {
    ctx.globalAlpha = 0.75 * Math.min(1, z.t / H().lastikIziSn);
    for (const s of [-1, 1]) {
      const x = px(z.x) - z.d[1] * TS * 0.17 * s,
        y = px(z.y) + z.d[0] * TS * 0.17 * s;
      ctx.beginPath();
      ctx.moveTo(x - z.d[0] * TS * 0.3, y - z.d[1] * TS * 0.3);
      ctx.lineTo(x - z.d[0] * TS * 1.15, y - z.d[1] * TS * 1.15);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ---- nitro: ekranın iki yanında çizgi roman hız çizgileri (ekran koordinatı) ---- */
export function drawSpeedLines(t: number) {
  if (!G || G.proto || G.nitro <= 0 || G.cine || G.paused || reduce) return;
  ctx.save();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const n = 9,
    f = Math.floor(t * 14), // saniyede 14 çizim: elle çizilmiş gibi titrer
    k = Math.min(1, G.nitro / 0.35); // biterken kısalır
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  for (const s of [0, 1])
    for (let i = 0; i < n; i++) {
      const r1 = hsh(f * 3 + i * 7 + s * 31, i + 5),
        r2 = hsh(i * 13 + s * 17, f + 11);
      const y = ((i + r1) / n) * VH,
        L = VW * (0.07 + 0.13 * r2) * k,
        kal = 3 + 6 * r1,
        egim = (y - VH * 0.6) * 0.1, // çizgiler araca doğru toplanır
        x0 = s ? VW + 3 : -3,
        x1 = s ? VW - L : L;
      ctx.fillStyle = i % 3 ? '#fffaf0' : INK;
      ctx.beginPath();
      ctx.moveTo(x0, y - kal);
      ctx.lineTo(x1, y - egim);
      ctx.lineTo(x0, y + kal);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  ctx.restore();
}

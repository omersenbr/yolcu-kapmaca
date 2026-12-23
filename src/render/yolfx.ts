/* ================= YOL VE ARAÇ İŞARETLERİ: kilit trafik şeridi, plaka taraması, gizli mod, kir ve duman =================
   surusfx.ts gibi harita pikselinde (px) çizilir: üstten görünümde doğrudan, 2.5D’de yere serili dönüşümle.
   Rastgele sayı kullanılmaz; prototip modunda G.jams ve sayaçlar boş olduğu için hiçbiri görünmez. */
import { reduce } from '../core/dom';
import { hasarli, kirli } from '../sim/bakim';
import { G } from '../sim/state';
import { hsh } from '../sim/util';
import type { Jam } from '../sim/trafik';
import { gizli, taranan } from '../sim/yetenek';
import type { Ent } from '../sim/types';
import { TS, ctx, px } from './view';

const INK = '#1B1A17';

/** kilit trafik: yolun üstünde kırmızı dolgu, iki yanında akan kırmızı-turuncu kesik şerit */
export function drawJams(t: number) {
  if (!G || !G.jams || !G.jams.length) return;
  const at = reduce ? 0 : t;
  ctx.save();
  ctx.lineCap = 'butt';
  for (const j of G.jams as Jam[]) {
    const a = j.kareler[0],
      b = j.kareler[j.kareler.length - 1],
      d = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])],
      x0 = px(a[0]) - d[0] * TS * 0.45,
      y0 = px(a[1]) - d[1] * TS * 0.45,
      x1 = px(b[0]) + d[0] * TS * 0.45,
      y1 = px(b[1]) + d[1] * TS * 0.45,
      solma = Math.min(1, j.t / 2, (j.toplam - j.t) / 1.2);
    const cizgi = (o: number) => {
      ctx.beginPath();
      ctx.moveTo(x0 - d[1] * o, y0 + d[0] * o);
      ctx.lineTo(x1 - d[1] * o, y1 + d[0] * o);
      ctx.stroke();
    };
    ctx.setLineDash([]);
    ctx.globalAlpha = solma * (0.24 + 0.1 * Math.sin(at * 3));
    ctx.strokeStyle = '#e03131';
    ctx.lineWidth = TS * 0.8;
    cizgi(0);
    ctx.globalAlpha = solma;
    for (const s of [-1, 1]) {
      ctx.setLineDash([]);
      ctx.strokeStyle = INK;
      ctx.lineWidth = TS * 0.17;
      cizgi(s * TS * 0.42);
      ctx.lineWidth = TS * 0.1;
      ctx.strokeStyle = '#ff922b';
      cizgi(s * TS * 0.42);
      ctx.strokeStyle = '#e03131';
      ctx.setLineDash([TS * 0.32, TS * 0.32]);
      ctx.lineDashOffset = -at * TS * 0.5;
      cizgi(s * TS * 0.42);
    }
  }
  ctx.restore();
}

/** plaka tarama: işaretlenen araçların çevresinde parlak köşeli çerçeve */
export function drawTarama(t: number, inView: (x: number, y: number) => boolean) {
  if (!G || !(G.taramaT > 0)) return;
  const r = TS * (0.78 + (reduce ? 0 : 0.06 * Math.sin(t * 9))),
    u = r * 0.5;
  for (const e of G.ents as Ent[]) {
    if (!taranan(e) || !inView(e.x, e.y)) continue;
    const x = px(e.x),
      y = px(e.y),
      yol = new Path2D();
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        yol.moveTo(x + sx * r, y + sy * (r - u));
        yol.lineTo(x + sx * r, y + sy * r);
        yol.lineTo(x + sx * (r - u), y + sy * r);
      }
    ctx.save();
    ctx.lineJoin = 'miter';
    ctx.strokeStyle = INK;
    ctx.lineWidth = TS * 0.26;
    ctx.stroke(yol);
    ctx.strokeStyle = e.kind === 'tag' ? '#4ff0ff' : '#ffe14d';
    ctx.lineWidth = TS * 0.14;
    ctx.stroke(yol);
    ctx.restore();
  }
}

/** gizli modda oyuncunun aracı yarı saydam çizilir */
export const gizliAlfa = (e: Ent) => (e.isPlayer && gizli() ? 0.45 : 1);
/** oyuncunun aracının altı: çamur lekeleri (kir) ve gizli modun koyu kesik çerçevesi; yan: lekelerin aracın yanına uzaklığı */
export function drawAracAlti(t: number, yan = 0.36) {
  if (!G) return;
  const P = G.player,
    x = px(P.x),
    y = px(P.y),
    d = P.dir || [0, -1];
  ctx.save();
  if (G.career && kirli(G.bakim)) {
    // lekeler araca bağlıdır: konumları sabit, araçla döner
    for (let i = 0; i < 9; i++) {
      const u = (hsh(i, 3) - 0.5) * 1.5,
        v = (i % 2 ? 1 : -1) * (yan + hsh(i, 7) * 0.2),
        r = TS * (0.06 + hsh(i, 11) * 0.08);
      ctx.fillStyle = i % 3 ? '#7a5230' : '#5c3b20';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(x + (d[0] * u - d[1] * v) * TS, y + (d[1] * u + d[0] * v) * TS, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (gizli()) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = TS * 0.12;
    ctx.globalAlpha = 0.85;
    ctx.setLineDash([TS * 0.26, TS * 0.16]);
    ctx.lineDashOffset = reduce ? 0 : -t * TS * 0.7;
    ctx.beginPath();
    ctx.arc(x, y, TS * 0.74, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
/** hasarlı araçta kaputtan aralıklı çıkan küçük duman halkaları; (vx, vy) kaputun haritadaki yeri, ekrana dik çizilir */
export function drawDuman(t: number, vx: number, vy: number) {
  if (!G || !G.career || !hasarli(G.bakim)) return;
  const x = px(vx),
    y = px(vy);
  ctx.save();
  for (let i = 0; i < 3; i++) {
    // 2,4 saniyelik döngünün ilk yarısında üç halka art arda yükselir
    const k = ((((reduce ? 0.8 : t) - i * 0.28) % 2.4) + 2.4) % 2.4;
    if (k > 1.3) continue;
    const a = k / 1.3,
      r = TS * (0.09 + a * 0.15);
    ctx.globalAlpha = 0.95 * (1 - a * a);
    ctx.beginPath();
    ctx.arc(x + Math.sin(i * 2.1 + a * 3) * TS * 0.12, y - TS * (0.12 + a * 0.75), r, 0, Math.PI * 2);
    ctx.fillStyle = '#d9d4c8';
    ctx.fill();
    ctx.lineWidth = TS * 0.05;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  ctx.restore();
}

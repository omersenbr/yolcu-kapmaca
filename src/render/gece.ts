/* ================= GECE IŞIKLARI VE ŞEHİR AMBİYANSI: farlar, köprü ışıkları, yanan pencereler, martı, meşale, çay =================
   Hepsi basit şekillerdir (görsel yüklenmez, gölge ve bulanıklık yok); aynı renktekiler tek yolda toplanıp bir kez
   boyanır. Ekranda aynı anda en çok 3 martı, 4 meşale, 1 çay bardağı olur (ekonomi.json → gece). Rastgele sayı
   çekmez, prototip modunda kapalıdır. İki görünümde de çalışır: çizici, kare koordinatını ekrana çeviren Kit’i verir. */
import { reduce } from '../core/dom';
import { ECO } from '../sim/content';
import { MAP, TT, isTunnel } from '../sim/grid';
import { VENUE_FANS } from '../sim/passengers';
import { G } from '../sim/state';
import { dist, hsh } from '../sim/util';
import { TS, ctx, px } from './view';

const INK = '#1B1A17';
const E = () => ECO.gece;
export interface Kit {
  /** kare koordinatı + yükseklik (kare) → çizim noktası */
  p(x: number, y: number, z: number): [number, number];
  /** bir karenin çizimdeki boyu */
  S: number;
  inView(x: number, y: number): boolean;
}
export const geceMi = (night: number) => !!G && !G.proto && night > E().esik;

/* ---- far konileri: zemin düzleminde (px), araçların altında; binalar önlerini doğal olarak kapatır ---- */
export function drawFarlar(night: number, inView: Kit['inView']) {
  if (!geceMi(night)) return;
  // iki düz ton: geniş soluk koni ve içinde keskin çekirdek
  for (const [en, boy, al] of [
    [0.6, 1, 0.6],
    [0.3, 0.72, 0.85],
  ]) {
    ctx.beginPath();
    for (const e of G.ents) {
      if (!inView(e.x, e.y) || isTunnel(Math.round(e.x), Math.round(e.y))) continue;
      const d = e.dir || [0, -1],
        L = TS * (e.isPlayer ? 2.7 : 2) * boy,
        a = TS * 0.36,
        w0 = TS * 0.15,
        w1 = TS * en,
        x = px(e.x),
        y = px(e.y);
      ctx.moveTo(x + d[0] * a - d[1] * w0, y + d[1] * a + d[0] * w0);
      ctx.lineTo(x + d[0] * L - d[1] * w1, y + d[1] * L + d[0] * w1);
      ctx.lineTo(x + d[0] * L + d[1] * w1, y + d[1] * L - d[0] * w1);
      ctx.lineTo(x + d[0] * a + d[1] * w0, y + d[1] * a - d[0] * w0);
      ctx.closePath();
    }
    ctx.fillStyle = `rgba(255,238,140,${al * night})`;
    ctx.fill();
  }
}

/* ---- ışık noktaları: her renk tek yolda; büyük soluk hale + küçük parlak çekirdek ---- */
export function isikNoktalari(n: [number, number][], r: number, renk: string, night: number) {
  if (!n.length) return;
  ctx.fillStyle = renk;
  for (const [k, al] of [
    [2.4, 0.28],
    [1, 1],
  ]) {
    ctx.globalAlpha = al * night;
    ctx.beginPath();
    for (const [x, y] of n) {
      ctx.moveTo(x + r * k, y);
      ctx.arc(x, y, r * k, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
/** köprü ışıklarının rengi: sıcak sarı, kırmızı, mavi; yavaşça yürür */
export const LED = ['#ffd23f', '#ff5a4d', '#5cb8ff'];
export const ledAdim = (t: number) => (reduce ? 0 : Math.floor(t * 1.6));

/* ---- yanan pencereler ---- */
/** bu binada gece ışık yanıyor mu (yere göre sabit) */
export const binaYanar = (x: number, y: number) => hsh(Math.round(x * 3) + 41, Math.round(y * 3) + 23) < E().bina;
/** camın bu binada yanıp yanmadığı ve rengi: 0 sönük, 1 sıcak sarı, 2 televizyon mavisi */
export function camRengi(x: number, y: number, k: number): 0 | 1 | 2 {
  const h = hsh(Math.round(x * 3) + 17 * k + 5, Math.round(y * 3) + 31 * k + 9);
  return h > 0.5 ? 0 : h < 0.05 ? 2 : 1;
}
/** cam: [orta x, orta y, en, boy, cephe eğimi] ekran pikseli */
export function camlar(liste: number[][], renk: string, night: number) {
  if (!liste.length) return;
  ctx.globalAlpha = 0.92 * night;
  ctx.fillStyle = renk;
  ctx.beginPath();
  for (const [x, y, w, h, e] of liste) {
    ctx.moveTo(x - w / 2, y - h / 2 + e);
    ctx.lineTo(x + w / 2, y - h / 2 - e);
    ctx.lineTo(x + w / 2, y + h / 2 - e);
    ctx.lineTo(x - w / 2, y + h / 2 + e);
    ctx.closePath();
  }
  ctx.fill();
  ctx.globalAlpha = 1;
}

/* ---- martılar: açık suyun üstünde geniş daireler ---- */
const SUZ = 2.4; // dairenin yarıçapı (kare)
let sular: [number, number][] | null = null,
  sularHar: unknown = null;
/** çevresi tamamen su olan noktalar (yaklaşık 9 karede bir) */
function suNoktalari() {
  if (sular && sularHar === TT) return sular;
  sular = [];
  sularHar = TT;
  const su = (x: number, y: number) => !!TT[y] && TT[y][x] === '~',
    acik = (x: number, y: number) => {
      for (const [a, b] of [
        [0, 0],
        [3, 0],
        [-3, 0],
        [0, 3],
        [0, -3],
        [2, 2],
        [-2, 2],
        [2, -2],
        [-2, -2],
      ])
        if (!su(x + a, y + b)) return false;
      return true;
    };
  const B = 9;
  for (let r = 0; r < TT.length; r += B)
    for (let c = 0; c < TT[0].length; c += B)
      ara: for (let j = 0; j < B; j++)
        for (let i = 0; i < B; i++)
          if (acik(c + i, r + j)) {
            sular.push([c + i, r + j]);
            break ara;
          }
  return sular;
}
export interface Marti {
  x: number;
  y: number;
  /** uçtuğu yön (yerdeki açı) */
  yon: number;
  /** kanat çırpışı, −1…1 */
  cirp: number;
}
/** ekrandaki martılar (3D görünüm kendi modeliyle çizer) */
export function martiYerleri(t: number, inView: Kit['inView']): Marti[] {
  const o: Marti[] = [];
  if (!G || G.proto) return o;
  for (const [cx, cy] of suNoktalari()) {
    if (o.length >= E().marti) break;
    if (!inView(cx, cy)) continue;
    const f = hsh(cx, cy) * 6.28,
      s = hsh(cy, cx) < 0.5 ? 1 : -1,
      a = f + (reduce ? 0 : t * 0.32 * s);
    o.push({
      x: cx + Math.cos(a) * SUZ,
      y: cy + Math.sin(a) * SUZ,
      yon: a + (s * Math.PI) / 2,
      // çoğunlukla süzülür, ara sıra birkaç kez kanat çırpar
      cirp: reduce ? 0 : Math.max(0, Math.sin(t * 0.7 + f) - 0.55) * Math.sin(t * 9 + f) * 0.9,
    });
  }
  return o;
}
function martilar(t: number, K: Kit) {
  const S = K.S;
  for (const { x, y, cirp } of martiYerleri(t, K.inView)) {
    const [gx, gy] = K.p(x, y, 0),
      [mx, my] = K.p(x, y, 2.4),
      w = S * 0.46,
      ust = -S * (0.16 + cirp * 0.3);
    ctx.fillStyle = 'rgba(15,35,60,.2)';
    ctx.beginPath();
    ctx.ellipse(gx, gy, w * 0.75, S * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
    // kanatlar: iki yay, altı düz; gövde küçük damla
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.quadraticCurveTo(mx - w * 0.45, my + ust * 1.5, mx - w, my + ust * 0.4);
    ctx.quadraticCurveTo(mx - w * 0.4, my + ust * 0.35, mx, my + S * 0.09);
    ctx.quadraticCurveTo(mx + w * 0.4, my + ust * 0.35, mx + w, my + ust * 0.4);
    ctx.quadraticCurveTo(mx + w * 0.45, my + ust * 1.5, mx, my);
    ctx.fillStyle = '#fdfbf4';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, S * 0.03);
    ctx.lineJoin = 'round';
    ctx.stroke();
    // kanat uçları koyu
    ctx.lineWidth = Math.max(1.5, S * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const s of [-1, 1]) {
      ctx.moveTo(mx + s * w, my + ust * 0.4);
      ctx.lineTo(mx + s * w * 0.82, my + ust * 0.62);
    }
    ctx.stroke();
  }
}

/* ---- maç dalgası sürerken stadyumun çevresinde takım rengi meşale dumanı ---- */
const TAKIM: Record<string, [string, string]> = {
  gs: ['#d8332a', '#f7b71d'],
  fb: ['#23459a', '#ffd21f'],
  bjk: ['#34322e', '#f7f4ea'],
  bsk: ['#ee7a1c', '#24416b'],
  milli: ['#d8332a', '#f7f4ea'],
};
function mesaleler(t: number, K: Kit) {
  const W = G.wave;
  if (!W || !/Maç|Derbi/.test(W.t)) return;
  const renk = TAKIM[VENUE_FANS[W.semt]],
    alan = MAP.simge_alanlari && MAP.simge_alanlari[W.semt];
  if (!renk || !alan) return;
  const [ax, ay, aw, ah] = alan,
    S = K.S,
    yer = [
      [ax - 0.2, ay + ah * 0.7],
      [ax + aw - 0.8, ay + ah - 0.6],
      [ax + aw * 0.4, ay + ah - 0.4],
      [ax + aw - 0.6, ay + ah * 0.25],
    ];
  for (let i = 0; i < Math.min(yer.length, E().mesale); i++) {
    const [x, y] = yer[i];
    if (!K.inView(x, y)) continue;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, S * 0.025);
    ctx.fillStyle = renk[i % 2];
    // dört duman topu yükselir, büyür, solar
    for (let k = 3; k >= 0; k--) {
      const u = ((reduce ? 0 : t * 0.35) + k / 4 + i * 0.21) % 1,
        [X, Y] = K.p(x, y, 0.35 + u * 1.7);
      ctx.globalAlpha = 0.85 * Math.min(1, (1 - u) * 1.8);
      ctx.beginPath();
      ctx.arc(X + Math.sin(u * 5 + i) * S * 0.16, Y, S * (0.13 + u * 0.3), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const [X, Y] = K.p(x, y, 0.25);
    ctx.fillStyle = '#ffdf5a';
    ctx.beginPath();
    ctx.arc(X, Y, S * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

/* ---- beklerken çay: DUR’dayken ya da kendi durağının (mahallesinin) önünde dururken ---- */
let durX = 0,
  durY = 0,
  durT = 0;
export function cayVar(): boolean {
  const P = G.player;
  if (P.x !== durX || P.y !== durY || G.clock < durT) {
    durX = P.x;
    durY = P.y;
    durT = G.clock;
  }
  if (G.clock - durT < E().caySn || G.busy || G.cine || G.out || G.over) return false;
  const ev = G.stand && G.role === 'taxi' ? { x: G.stand.homes[0][0], y: G.stand.homes[0][1] } : G.home;
  return !!G.brake || (!!ev && dist(P, ev) <= 3.6);
}
function cay(t: number, K: Kit) {
  if (!cayVar()) return;
  const S = K.S,
    [X, Y0] = K.p(G.player.x, G.player.y, 1.75),
    Y = Y0 + (reduce ? 0 : Math.sin(t * 2) * S * 0.03),
    h = S * 0.44;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.4, S * 0.045);
  // tabak
  ctx.fillStyle = '#fdfbf4';
  ctx.beginPath();
  ctx.ellipse(X, Y + h * 0.5, h * 0.52, h * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // ince belli bardak
  const bardak = (ust: number) => {
    ctx.beginPath();
    ctx.moveTo(X - h * 0.3, Y - h * ust);
    ctx.quadraticCurveTo(X - h * 0.1, Y - h * 0.02, X - h * 0.25, Y + h * 0.28);
    ctx.quadraticCurveTo(X - h * 0.22, Y + h * 0.46, X, Y + h * 0.46);
    ctx.quadraticCurveTo(X + h * 0.22, Y + h * 0.46, X + h * 0.25, Y + h * 0.28);
    ctx.quadraticCurveTo(X + h * 0.1, Y - h * 0.02, X + h * 0.3, Y - h * ust);
    ctx.closePath();
  };
  bardak(0.5);
  ctx.fillStyle = '#fdfbf4';
  ctx.fill();
  bardak(0.32);
  ctx.fillStyle = '#c2401c';
  ctx.fill();
  bardak(0.5);
  ctx.stroke();
  // buhar: iki kıvrım
  ctx.strokeStyle = '#fdfbf4';
  ctx.lineWidth = Math.max(1.4, S * 0.05);
  for (const s of [-1, 1]) {
    const u = reduce ? 0.4 : (t * 0.6 + (s > 0 ? 0.5 : 0)) % 1,
      by = Y - h * (0.6 + u * 0.35);
    ctx.globalAlpha = Math.sin(u * Math.PI) * 0.95;
    ctx.beginPath();
    ctx.moveTo(X + s * h * 0.13, by);
    ctx.quadraticCurveTo(X + s * h * 0.13 + h * 0.12, by - h * 0.13, X + s * h * 0.13, by - h * 0.25);
    ctx.quadraticCurveTo(X + s * h * 0.13 - h * 0.12, by - h * 0.37, X + s * h * 0.13, by - h * 0.48);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** şehir ambiyansı: ışık katmanından sonra, işaretlerden önce çizilir */
export function drawAmbiyans(t: number, K: Kit, marti = true) {
  if (!G || G.proto) return;
  if (marti) martilar(t, K);
  mesaleler(t, K);
  cay(t, K);
}

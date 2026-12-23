/* ================= DÖVÜŞÇÜ İSKELETİ: kesme parça (cutout) animasyon =================
   Her dövüşçü bir iskelettir: kalça, gövde, boyun, kafa; kol ve bacaklar iki kemikli, uçları (el ve ayak)
   hedef noktaya ters kinematikle (IK) uzanır. Pozlar el/ayak hedefleri ve gövde eğimiyle tanımlanır,
   aralarında yumuşak geçiş yapılır. Çizim mürekkep konturlu düz renk (dergi karikatürü); kafa olarak
   karakter portresi kesilip takılır. İleride Gemini’den gelecek vücut parçası çizimleri aynı kemiklere
   giydirilecek (docs/gorsel-dovus.md). Birimler: “u” (yaklaşık yarım metre), y yukarı eksi. */

import { MANIFEST } from '../sim/content';
import { assetUrl } from '../core/assets';

export interface Pose {
  /** gövde öne eğimi (radyan, + öne) */
  lean: number;
  /** kalça çökmesi (u, + aşağı) */
  drop: number;
  /** kafa eğimi */
  tilt: number;
  /** ön ve arka el hedefi (omuza göre, yüz yönünde +x) */
  hf: [number, number];
  hb: [number, number];
  /** ön ve arka ayak hedefi (kalçanın yerdeki izdüşümüne göre) */
  ff: [number, number];
  fb: [number, number];
  /** yere düşme (0 ayakta, 1 sırt üstü yerde) */
  fall: number;
  /** eldeki silahın açısı (radyan, sağa bakan çerçevede: 0 ileri, −π/2 yukarı) */
  wa: number;
}

const P = (
  lean: number,
  drop: number,
  tilt: number,
  hf: number[],
  hb: number[],
  ff: number[],
  fb: number[],
  fall = 0,
  wa = -2,
): Pose => ({
  lean,
  drop,
  tilt,
  hf: hf as [number, number],
  hb: hb as [number, number],
  ff: ff as [number, number],
  fb: fb as [number, number],
  fall,
  wa,
});

/** poz kitaplığı (sağa bakan dövüşçü için) */
export const POSES: Record<string, Pose> = {
  // gard: ön el çenenin önünde, arka el göğsün önünde (yüzü örtmez)
  idle: P(0.1, 0.06, 0, [0.42, -0.2], [0.34, -0.08], [0.33, 0], [-0.3, 0], 0, -2),
  walk1: P(0.12, 0.04, 0, [0.42, -0.18], [0.34, -0.06], [0.36, 0], [-0.12, -0.04], 0, -2.05),
  walk2: P(0.12, 0.08, 0, [0.4, -0.2], [0.32, -0.08], [0.14, -0.04], [-0.32, 0], 0, -1.95),
  jab: P(0.22, 0.06, 0.05, [0.66, -0.26], [0.32, -0.08], [0.34, 0], [-0.26, 0], 0, 0.1),
  cross: P(0.3, 0.08, 0.05, [0.3, -0.16], [0.7, -0.26], [0.36, 0], [-0.22, 0], 0, -1.3),
  kickUp: P(-0.1, 0.02, -0.05, [0.3, -0.24], [0.1, -0.1], [0.18, -0.28], [-0.18, 0], 0, -1.9),
  kick: P(-0.22, 0, -0.1, [0.24, -0.22], [0.02, -0.06], [0.78, -0.62], [-0.2, 0], 0, -1.6),
  block: P(0.06, 0.12, 0.12, [0.34, -0.4], [0.36, -0.3], [0.3, 0], [-0.32, 0], 0, -1.45),
  windup: P(-0.16, 0.08, -0.08, [0.22, -0.34], [-0.3, -0.26], [0.3, 0], [-0.26, 0], 0, -2.8),
  heavy: P(0.38, 0.12, 0.1, [0.16, -0.16], [0.74, -0.32], [0.44, 0], [-0.3, 0], 0, 0.35),
  hurt: P(-0.38, 0.1, -0.3, [0.14, 0.04], [-0.1, 0.02], [0.24, 0], [-0.3, 0], 0, -2.5),
  stun: P(-0.05, 0.14, 0.2, [0.12, 0.1], [0.02, 0.12], [0.2, 0], [-0.2, 0], 0, 1.2),
  dash: P(-0.18, 0.12, -0.05, [0.32, -0.26], [0.2, -0.12], [0.12, -0.06], [-0.08, 0], 0, -2.2),
  win: P(-0.05, 0, -0.15, [0.12, -0.66], [-0.1, -0.64], [0.22, 0], [-0.22, 0], 0, -1.6),
  down: P(0, 0, -0.2, [0.1, 0.2], [-0.2, 0.1], [0.3, 0], [-0.3, 0], 1, 2.2),
  special: P(0.42, 0.14, 0.1, [0.78, -0.4], [0.5, -0.36], [0.5, 0], [-0.32, 0], 0, 0.5),
};

export function lerpPose(a: Pose, b: Pose, k: number): Pose {
  const l = (x: number, y: number) => x + (y - x) * k;
  const l2 = (x: number[], y: number[]): [number, number] => [l(x[0], y[0]), l(x[1], y[1])];
  return {
    lean: l(a.lean, b.lean),
    drop: l(a.drop, b.drop),
    tilt: l(a.tilt, b.tilt),
    hf: l2(a.hf, b.hf),
    hb: l2(a.hb, b.hb),
    ff: l2(a.ff, b.ff),
    fb: l2(a.fb, b.fb),
    fall: l(a.fall, b.fall),
    wa: l(a.wa, b.wa),
  };
}
export const clonePose = (p: Pose) => lerpPose(p, p, 0);

/* ---- iskelet ölçüleri ---- */
export interface Build {
  /** gövde kalınlığı (göbek) 0–1 */
  belly: number;
  /** boy çarpanı */
  h: number;
  shirt: string;
  pants: string;
  skin: string;
  shoe: string;
  /** eldiven rengi (boks eldiveni) */
  glove?: string;
}
const THIGH = 0.43,
  SHIN = 0.43,
  HIPH = 0.84,
  TORSO = 0.5,
  /** dövüş duruşu: dizler hep biraz kırık */
  CROUCH = 0.09,
  UARM = 0.3,
  FARM = 0.3,
  HEAD = 0.66;

type V = [number, number];
/** iki kemikli ters kinematik: kökten hedefe, dirsek/diz bend yönünde (+1/−1) */
function ik(base: V, target: V, a: number, b: number, bend: number): V {
  let dx = target[0] - base[0],
    dy = target[1] - base[1];
  let d = Math.hypot(dx, dy);
  const max = a + b - 0.001;
  if (d > max) {
    dx *= max / d;
    dy *= max / d;
    d = max;
  }
  d = Math.max(d, Math.abs(a - b) + 0.001);
  const ang = Math.atan2(dy, dx);
  const c = Math.acos(Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d))));
  const t = ang + c * bend;
  return [base[0] + Math.cos(t) * a, base[1] + Math.sin(t) * a];
}

/** iskeletin dünya koordinatları (x yer konumu, f yüz yönü 1/−1) */
export function skeleton(x: number, f: number, p: Pose, bd: Build, bob = 0) {
  const s = bd.h;
  const hip: V = [x, -(HIPH - p.drop - CROUCH * (1 - p.fall) - bob) * s];
  const neck: V = [hip[0] + Math.sin(p.lean) * TORSO * s * f, hip[1] - Math.cos(p.lean) * TORSO * s];
  const sh: V = [neck[0] - Math.sin(p.lean) * 0.07 * s * f, neck[1] + 0.07 * s];
  const handF: V = [sh[0] + p.hf[0] * s * f, sh[1] + p.hf[1] * s];
  const handB: V = [sh[0] + (p.hb[0] - 0.05) * s * f, sh[1] + p.hb[1] * s];
  const footF: V = [x + p.ff[0] * s * f, Math.min(0, p.ff[1] * s)];
  const footB: V = [x + p.fb[0] * s * f, Math.min(0, p.fb[1] * s)];
  // dirsek aşağı ve geriye, diz öne kırılır
  const elF = ik(sh, handF, UARM * s, FARM * s, f > 0 ? 1 : -1);
  const elB = ik([sh[0] - 0.05 * s * f, sh[1]], handB, UARM * s, FARM * s, f > 0 ? 1 : -1);
  const knF = ik(hip, footF, THIGH * s, SHIN * s, f > 0 ? -1 : 1);
  const knB = ik(hip, footB, THIGH * s, SHIN * s, f > 0 ? -1 : 1);
  return { hip, neck, sh, handF, handB, footF, footB, elF, elB, knF, knB, s };
}
export type Skel = ReturnType<typeof skeleton>;

/* ---- çizim ---- */
const INK = '#141414';
function limb(ctx: CanvasRenderingContext2D, a: V, b: V, w: number, col: string) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = w + 0.07;
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.stroke();
}
function blob(ctx: CanvasRenderingContext2D, c: V, rx: number, ry: number, col: string, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(c[0], c[1], rx, ry, rot, 0, Math.PI * 2);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

export interface DrawOpts {
  head: HTMLCanvasElement | HTMLImageElement | null;
  /** elde silah görseli (beyzbol sopası, Haydar) */
  weapon?: HTMLImageElement | null;
  /** silah türü (bat, haydar, tespih, gloves): elde nasıl tutulacağı manifest → items.weaponGeo */
  wkind?: string;
  /** vuruş anında kırmızı parlama 0–1 */
  flash?: number;
  /** telgraf: 1 sarı, 2 kırmızı */
  tel?: number;
  /** arka plandaki bekleyenler için soluk */
  dim?: number;
  /** parça çizimleri (assets/fighters); yoksa düz renkli geçici çizim */
  skin?: Skin | null;
  /** parça çizimli gövdeye portre kafa (ör. gizli taksici) */
  portraitHead?: boolean;
}

/* ---- parça çizimleri: Gemini sayfasından kesilen kafa, gövde, kol, bacak (scripts/cut_fighter_parts.py) ----
   Kol ve bacaklar zincir olarak çizilir (üst kol + ön kol + yumruk, uyluk + baldır + ayakkabı, ön bacak + pelvis):
   parçaların kendi mürekkep konturu yüklemede aşındırılarak silinir, zincir ekran dışı bir tuvalde birleştirilir,
   eklemlere yuvarlak kapak konur ve birleşik siluetin çevresine tek kontur çekilir. Böylece diz, dirsek ve
   kalçada dikiş görünmez; eklem genişlikleri de komşu parçaya eşitlenir. */
interface Part {
  img: HTMLImageElement;
  /** konturu silinmiş dolgu (zincir parçaları) */
  fill: HTMLCanvasElement | null;
  /** arka kol ve bacak için bir ton koyu dolgu */
  dark: HTMLCanvasElement | null;
  uc: [number, number][];
  w: number;
  h: number;
  /** eklem noktalarındaki genişlik (piksel) ve renk */
  jw: [number, number];
  jc: [string, string];
  /** en alttaki dolu satır (ayakkabının tabanı) */
  bot: number;
}
export type Skin = Record<string, Part>;
const skins = new Map<string, Promise<Skin | null>>();
const SKIN_PARTS = ['head', 'torso', 'pelvis', 'uarm', 'farm', 'fist', 'thigh', 'shin', 'shoe'];
const CHAIN = new Set(['uarm', 'farm', 'fist', 'thigh', 'shin', 'shoe', 'pelvis']);
const DARK = new Set(['uarm', 'farm', 'fist', 'thigh', 'shin', 'shoe']);
/** parça görsellerindeki mürekkep kalınlığı (piksel) ve dünyadaki karşılığı (u) */
const ERODE = 8,
  ERODE_PELVIS = 10,
  INKW = 0.0135;
function canvasOf(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function darken(src: CanvasImageSource, w: number, h: number) {
  const c = canvasOf(w, h);
  const x = c.getContext('2d')!;
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = 'rgba(20,16,30,0.12)';
  x.fillRect(0, 0, w, h);
  return c;
}
/** dış mürekkep konturunu sil: görseli kaydırılmış kopyalarıyla kesiştir (aşındırma) */
function erode(img: HTMLImageElement, r: number) {
  const c = canvasOf(img.naturalWidth, img.naturalHeight);
  const x = c.getContext('2d')!;
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = 'destination-in';
  for (const rr of [r, r * 0.6])
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      x.drawImage(img, Math.cos(a) * rr, Math.sin(a) * rr);
    }
  return c;
}
/** eklem satırındaki dolu genişlik ve ortadaki renk */
function jointInfo(img: HTMLImageElement, fill: HTMLCanvasElement, uc: [number, number][]) {
  const w = img.naturalWidth,
    h = img.naturalHeight;
  const a = canvasOf(w, h).getContext('2d', { willReadFrequently: true })!;
  a.drawImage(img, 0, 0);
  const A = a.getImageData(0, 0, w, h).data;
  const F = fill.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const jw: number[] = [],
    jc: string[] = [];
  uc.forEach(([ux, uy], i) => {
    // eklem noktasından parçanın içine doğru biraz kaydırılmış satır
    const y = Math.round(Math.min(h - 1, Math.max(0, uy + (i ? -12 : 12))));
    let x0 = -1,
      x1 = -1;
    for (let x = 0; x < w; x++)
      if (A[(y * w + x) * 4 + 3] > 128) {
        if (x0 < 0) x0 = x;
        x1 = x;
      }
    jw.push(x0 < 0 ? w * 0.6 : x1 - x0);
    let r = 0,
      g = 0,
      b = 0,
      n = 0;
    const cx = x0 < 0 ? Math.round(ux) : Math.round((x0 + x1) / 2);
    for (let dy = -6; dy <= 6; dy += 2)
      for (let dx = -10; dx <= 10; dx += 2) {
        const px = cx + dx,
          py = y + dy;
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const k = (py * w + px) * 4;
        if (F[k + 3] < 200) continue;
        r += F[k];
        g += F[k + 1];
        b += F[k + 2];
        n++;
      }
    jc.push(n ? `rgb(${(r / n) | 0},${(g / n) | 0},${(b / n) | 0})` : 'rgba(0,0,0,0)');
  });
  let bot = h - 1;
  while (bot > 0 && ![...Array(w).keys()].some((x) => A[(bot * w + x) * 4 + 3] > 128)) bot--;
  return { jw: jw as [number, number], jc: jc as [string, string], bot };
}
/** karakterin parça çizimlerini yükle (manifest → fighters.<k>); eksikse null */
export function loadSkin(key: string): Promise<Skin | null> {
  const got = skins.get(key);
  if (got) return got;
  const F = MANIFEST && MANIFEST.fighters && MANIFEST.fighters[key];
  const pr: Promise<Skin | null> = !F
    ? Promise.resolve(null)
    : Promise.all(
        SKIN_PARTS.map(
          (n) =>
            new Promise<[string, Part] | null>((res) => {
              const e = F[n];
              if (!e) return res(null);
              const img = new Image();
              img.onload = () => {
                const W = img.naturalWidth,
                  H = img.naturalHeight;
                const fill = CHAIN.has(n) ? erode(img, n === 'pelvis' ? ERODE_PELVIS : ERODE) : null;
                // pelvis görseli kısa şort gibi paçalarıyla iner; kasıktan yuvarlak kes, bacaklar kalçadan çıksın
                if (n === 'pelvis' && fill) {
                  const x = fill.getContext('2d')!;
                  x.globalCompositeOperation = 'destination-in';
                  x.beginPath();
                  x.ellipse(W / 2, H * 0.28, W * 0.56, H * 0.4, 0, 0, Math.PI * 2);
                  x.fill();
                }
                const ji = fill ? jointInfo(img, fill, e.uc) : { jw: [W, W] as [number, number], jc: ['', ''] as [string, string], bot: H };
                const dark = DARK.has(n) ? darken(fill || img, W, H) : null;
                res([n, { img, fill, dark, uc: e.uc, w: e.w, h: e.h, jw: ji.jw, jc: ji.jc, bot: ji.bot }]);
              };
              img.onerror = () => res(null);
              img.src = assetUrl(e.file);
            }),
        ),
      ).then((l) => (l.every(Boolean) ? (Object.fromEntries(l as [string, Part][]) as Skin) : null));
  skins.set(key, pr);
  return pr;
}

const src = (pt: Part, dark: boolean, chain: boolean): CanvasImageSource =>
  dark && pt.dark ? pt.dark : chain && pt.fill ? pt.fill : pt.img;

/** parçayı iki eklem noktası A→B arasına oturt (görselin uc[0]→uc[1] ekseni kemiğe hizalanır);
 *  pw: kemiğe dik yöndeki ek ölçek (eklem genişliği eşitleme) */
function seg(ctx: CanvasRenderingContext2D, pt: Part, A: V, B: V, dark = false, pw = 1, chain = false) {
  const [p1, p2] = pt.uc;
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  const l = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1;
  const k = L / l;
  ctx.save();
  ctx.translate(A[0], A[1]);
  ctx.rotate(Math.atan2(B[1] - A[1], B[0] - A[0]));
  ctx.scale(k, k * pw);
  ctx.rotate(-Math.atan2(p2[1] - p1[1], p2[0] - p1[0]));
  ctx.drawImage(src(pt, dark, chain), -p1[0], -p1[1]);
  ctx.restore();
}
/** parçayı bir noktaya, verilen genişlikte ve açıda oturt (uc[0] noktaya gelir) */
function pin(
  ctx: CanvasRenderingContext2D,
  pt: Part,
  at: V,
  width: number,
  rot: number,
  dark = false,
  anchor = pt.uc[0],
  chain = false,
) {
  const sc = width / pt.w;
  ctx.save();
  ctx.translate(at[0], at[1]);
  ctx.rotate(rot);
  ctx.scale(sc, sc);
  ctx.drawImage(src(pt, dark, chain), -anchor[0], -anchor[1]);
  ctx.restore();
}
/** iki parçanın eklemdeki genişliğini ortak değere çeker: [üst pw, alt pw, ortak genişlik (u)] */
function match(up: Part, lo: Part, A: V, J: V, B: V): [number, number, number] {
  const lu = Math.hypot(up.uc[1][0] - up.uc[0][0], up.uc[1][1] - up.uc[0][1]) || 1;
  const ll = Math.hypot(lo.uc[1][0] - lo.uc[0][0], lo.uc[1][1] - lo.uc[0][1]) || 1;
  const wu = (up.jw[1] * Math.hypot(J[0] - A[0], J[1] - A[1])) / lu;
  const wl = (lo.jw[0] * Math.hypot(B[0] - J[0], B[1] - J[1])) / ll;
  const t = (wu + wl) / 2;
  const cl = (v: number) => Math.min(1.3, Math.max(0.75, v));
  return [cl(t / (wu || t)), cl(t / (wl || t)), t];
}

/* zincir tuvalleri (yeniden kullanılır) */
let CA: HTMLCanvasElement | null = null,
  CB: HTMLCanvasElement | null = null;
// kontur baskı sayısı: telefonda daha az (ince konturda fark görünmez)
const STAMPS = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 6 : 10;
const STAMP = Array.from({ length: STAMPS }, (_, i) => {
  const a = (i / STAMPS) * Math.PI * 2;
  return [Math.cos(a), Math.sin(a)];
});
/* bütün gövdenin tek katman olarak çizildiği tuval (vuruş parlaması, soluk arka plan karakteri) */
let CL: HTMLCanvasElement | null = null;
/** bir parça zincirini konturu silinmiş parçalarla ekran dışında çiz, birleşik siluete tek kontur çek */
function chain(ctx: CanvasRenderingContext2D, pts: V[], pad: number, draw: (c: CanvasRenderingContext2D) => void) {
  const M = ctx.getTransform();
  const sc = Math.hypot(M.a, M.b);
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const [px, py] of pts)
    for (const [dx, dy] of [
      [-pad, -pad],
      [pad, -pad],
      [-pad, pad],
      [pad, pad],
    ]) {
      const X = M.a * (px + dx) + M.c * (py + dy) + M.e,
        Y = M.b * (px + dx) + M.d * (py + dy) + M.f;
      x0 = Math.min(x0, X);
      y0 = Math.min(y0, Y);
      x1 = Math.max(x1, X);
      y1 = Math.max(y1, Y);
    }
  const ow = Math.max(1.2, INKW * sc);
  const bx = Math.floor(x0 - ow - 2),
    by = Math.floor(y0 - ow - 2);
  const w = Math.ceil(x1 + ow + 2) - bx,
    h = Math.ceil(y1 + ow + 2) - by;
  if (!(w > 0 && h > 0) || w * h > 4e6) {
    draw(ctx);
    return;
  }
  if (!CA) CA = canvasOf(w, h);
  if (!CB) CB = canvasOf(w, h);
  for (const c of [CA, CB])
    if (c.width < w || c.height < h) {
      c.width = Math.max(c.width, w);
      c.height = Math.max(c.height, h);
    }
  const a = CA.getContext('2d')!,
    b = CB.getContext('2d')!;
  a.setTransform(1, 0, 0, 1, 0, 0);
  a.clearRect(0, 0, CA.width, CA.height);
  a.setTransform(M.a, M.b, M.c, M.d, M.e - bx, M.f - by);
  draw(a);
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.globalCompositeOperation = 'source-over';
  b.clearRect(0, 0, CB.width, CB.height);
  for (const [dx, dy] of STAMP) b.drawImage(CA, 0, 0, w, h, dx * ow, dy * ow, w, h);
  b.globalCompositeOperation = 'source-in';
  b.fillStyle = INK;
  b.fillRect(0, 0, w, h);
  b.globalCompositeOperation = 'source-over';
  b.drawImage(CA, 0, 0, w, h, 0, 0, w, h);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(CB, 0, 0, w, h, bx, by, w, h);
  ctx.restore();
}
/** eklem kapağı: iki parçanın birleştiği yere konturlu olmayan yuvarlak dolgu */
function cap(c: CanvasRenderingContext2D, at: V, r: number, col: string, dark: boolean) {
  c.beginPath();
  c.arc(at[0], at[1], r, 0, Math.PI * 2);
  c.fillStyle = col;
  c.fill();
  if (dark) {
    c.fillStyle = 'rgba(20,16,30,0.12)';
    c.fill();
  }
}

/* ---- eldeki silah ---- */
interface WGeo {
  grip: [number, number];
  tip: [number, number];
  len: number;
}
const wgeo = (kind?: string): WGeo | null => {
  const G = MANIFEST && MANIFEST.items && (MANIFEST.items.weaponGeo as Record<string, WGeo> | undefined);
  return (kind && G && G[kind]) || null;
};
/** yumruk ekseni: ön kol yönünü izler ama hiç geriye bakmaz, baş aşağı dönmez */
const fistAng = (a: number) => Math.atan2(Math.sin(a), Math.max(Math.cos(a), 0.35));
/** pozdaki silah açısı; tespih elden sarkar, vuruşta öne savrulur */
const weaponAng = (kind: string | undefined, p: Pose) => (kind === 'tespih' ? 1.57 - 0.7 * (p.wa + 2) : p.wa);
/** silahı ele oturt: görselin tutma noktası ele gelir, tutma→uç ekseni ang yönüne döner */
function holdWeapon(c: CanvasRenderingContext2D, img: CanvasImageSource, g: WGeo, hand: V, ang: number, s: number) {
  const [gx, gy] = g.grip,
    [tx, ty] = g.tip;
  const k = (g.len * s) / (Math.hypot(tx - gx, ty - gy) || 1);
  c.save();
  c.translate(hand[0], hand[1]);
  c.rotate(ang - Math.atan2(ty - gy, tx - gx));
  c.scale(k, k);
  c.drawImage(img, -gx, -gy);
  c.restore();
}

/** parça çizimli dövüşçü: sağa bakan yerel çerçevede çizilir, sola bakan aynalanır */
function drawSkinned(
  ctx: CanvasRenderingContext2D,
  x: number,
  f: number,
  p: Pose,
  bd: Build,
  o: DrawOpts,
  bob: number,
) {
  const K = o.skin!;
  const k = skeleton(0, 1, p, bd, bob);
  const s = k.s;
  ctx.save();
  ctx.translate(x, 0);
  ctx.scale(f, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.fall ? -0.5 * s * p.fall : 0, 0.02, 0.5 * s + p.fall * 0.5, 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  if (p.fall > 0) {
    ctx.translate(-0.1, 0);
    ctx.rotate(-p.fall * (Math.PI / 2) * 0.96);
    ctx.translate(0.1, -p.fall * 0.12);
  }
  // arka plandaki karakterde zincir konturu çekilmez: parçalar kendi konturuyla, doğrudan basılır
  const zincir = !o.dim;
  const parca = (g: CanvasRenderingContext2D, pts: V[], pad: number, draw: (c: CanvasRenderingContext2D) => void) =>
    zincir ? chain(g, pts, pad, draw) : draw(g);
  const pelvisAt: V = [k.hip[0], k.hip[1] + 0.03 * s];
  const leg = (c: CanvasRenderingContext2D, hipP: V, kn: V, ft: V, dark: boolean) => {
    const ank: V = [ft[0], ft[1] - 0.06 * s];
    const shinA = Math.atan2(ank[1] - kn[1], ank[0] - kn[0]);
    const [pt, ps, kw] = match(K.thigh, K.shin, hipP, kn, ank);
    // ayakkabı tabanı yere basar: bilek, tabanın 0,06 s üstünde
    const SW = 0.34 * s;
    const sa: [number, number] = [K.shoe.uc[0][0], K.shoe.bot - (0.06 * s * K.shoe.w) / SW];
    pin(c, K.shoe, ank, SW, (shinA - Math.PI / 2) * 0.6, dark, sa, zincir);
    seg(c, K.shin, kn, ank, dark, ps, zincir);
    if (zincir) cap(c, kn, kw * 0.47, K.shin.jc[0], dark);
    seg(c, K.thigh, hipP, kn, dark, pt, zincir);
  };
  const wg = o.weapon && o.wkind ? wgeo(o.wkind) : null;
  const gloves = !!(wg && o.wkind === 'gloves');
  const wA = weaponAng(o.wkind, p);
  const wBack = Math.cos(wA) < -0.2;
  const wTip: V = wg ? [k.handF[0] + Math.cos(wA) * wg.len * s, k.handF[1] + Math.sin(wA) * wg.len * s] : k.handF;
  const arm = (c: CanvasRenderingContext2D, sh: V, el: V, hd: V, dark: boolean, fistW: number, front: boolean) => {
    const [pu, pf, ew] = match(K.uarm, K.farm, sh, el, hd);
    seg(c, K.uarm, sh, el, dark, pu, zincir);
    if (zincir) cap(c, el, ew * 0.47, K.farm.jc[0], dark);
    seg(c, K.farm, el, hd, dark, pf, zincir);
    const fa = fistAng(Math.atan2(hd[1] - el[1], hd[0] - el[0]));
    // silah yumruğun arkasında: sap elde, yumruk sapı kavrar (geriye bakan silah başın arkasında ayrıca çizilir)
    if (front && wg && !gloves && !wBack) holdWeapon(c, o.weapon!, wg, hd, wA, s);
    if (gloves) {
      // boks eldiveni: bilek elde, eldiven yumruk yönünde
      const back: V = [hd[0] - Math.cos(fa) * 0.06 * s, hd[1] - Math.sin(fa) * 0.06 * s];
      holdWeapon(c, o.weapon!, wg!, back, fa, s);
      return;
    }
    if (bd.glove) {
      fist(c, hd, s, dark ? shade(bd.glove, -0.15) : bd.glove, true);
      return;
    }
    const d: V = [Math.cos(fa) * fistW * 0.3, Math.sin(fa) * fistW * 0.3];
    seg(c, K.fist, [hd[0] - d[0], hd[1] - d[1]], [hd[0] + d[0], hd[1] + d[1]], dark, 1, zincir);
  };
  const shB: V = [k.sh[0] - 0.05 * s, k.sh[1]];
  const body = (g: CanvasRenderingContext2D) => {
    // arka kol ve bacak (koyu), ön bacak + pelvis, gövde, kafa, ön kol
    parca(g, [shB, k.elB, k.handB], 0.24 * s, (c) => arm(c, shB, k.elB, k.handB, true, 0.24 * s, false));
    parca(g, [k.hip, k.knB, k.footB], 0.3 * s, (c) => leg(c, k.hip, k.knB, k.footB, true));
    parca(g, [k.hip, k.knF, k.footF, pelvisAt], 0.3 * s, (c) => {
      leg(c, k.hip, k.knF, k.footF, false);
      pin(c, K.pelvis, pelvisAt, 0.44 * s, p.lean * 0.4, false, [K.pelvis.w / 2, K.pelvis.h * 0.3], zincir);
    });
    seg(g, K.torso, [k.neck[0], k.neck[1] - 0.03 * s], [k.hip[0], k.hip[1] + 0.02 * s]);
    if (wg && !gloves && wBack) holdWeapon(g, o.weapon!, wg, k.handF, wA, s);
    const hs = HEAD * s;
    const tilt = p.tilt + p.lean * 0.35;
    if (o.portraitHead && o.head) {
      g.save();
      g.translate(k.neck[0] + Math.sin(p.lean) * 0.04, k.neck[1] - hs * 0.4);
      g.rotate(tilt);
      g.scale(-1, 1);
      g.drawImage(o.head, -hs / 2, -hs / 2, hs, hs);
      g.restore();
    } else pin(g, K.head, [k.neck[0] + 0.02 * s, k.neck[1] + 0.02 * s], (hs * 1.12 * K.head.w) / K.head.h, tilt);
    parca(g, [k.sh, k.elF, k.handF, wTip], 0.26 * s, (c) => arm(c, k.sh, k.elF, k.handF, false, 0.26 * s, true));
  };
  const flash = o.flash && o.flash > 0 ? o.flash : 0;
  if (!flash && !o.dim) body(ctx);
  else {
    // gövde tek katmanda çizilir, sonra parlama ya da solukluk bir kez uygulanır
    const W = ctx.canvas.width,
      H = ctx.canvas.height,
      M = ctx.getTransform();
    if (!CL) CL = canvasOf(W, H);
    if (CL.width !== W || CL.height !== H) {
      CL.width = W;
      CL.height = H;
    }
    const g = CL.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.setTransform(M);
    body(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (flash) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = `rgba(255,255,255,${0.55 * flash})`;
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (o.dim) ctx.globalAlpha = 1 - o.dim * 0.35;
    ctx.drawImage(CL, 0, 0);
  }
  ctx.restore();
  const hy = k.neck[1] - HEAD * s * 0.95;
  return { k, head: [x + f * k.neck[0], hy] as V };
}

/** dövüşçüyü çiz (ctx dünya ölçeğinde: 1 birim = 1u) */
export function drawFighter(
  ctx: CanvasRenderingContext2D,
  x: number,
  f: number,
  p: Pose,
  bd: Build,
  o: DrawOpts,
  bob = 0,
) {
  if (o.skin) return drawSkinned(ctx, x, f, p, bd, o, bob);
  const k = skeleton(x, f, p, bd, bob);
  const s = k.s;
  ctx.save();
  // gölge
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + (p.fall ? -0.5 * f * s * p.fall : 0), 0.02, 0.5 * s + p.fall * 0.5, 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  // yere düşüş: bütün gövde ayak ucunda geriye devrilir
  if (p.fall > 0) {
    ctx.translate(x - 0.1 * f, 0);
    ctx.rotate(-f * p.fall * (Math.PI / 2) * 0.96);
    ctx.translate(-(x - 0.1 * f), -p.fall * 0.12);
  }
  if (o.dim) ctx.globalAlpha = 1 - o.dim * 0.35;
  const armW = 0.16 * s,
    legW = 0.22 * s;
  // arka kol ve bacak (bir ton koyu)
  limb(ctx, k.hip, k.knB, legW, shade(bd.pants, -0.18));
  limb(ctx, k.knB, k.footB, legW * 0.92, shade(bd.pants, -0.18));
  shoe(ctx, k.footB, f, s, shade(bd.shoe, -0.1));
  limb(ctx, k.sh, k.elB, armW, shade(bd.shirt, -0.18));
  limb(ctx, k.elB, k.handB, armW * 0.88, shade(bd.skin, -0.12));
  fist(ctx, k.handB, s, bd.glove ? shade(bd.glove, -0.15) : shade(bd.skin, -0.12), !!bd.glove);
  // pelvis: iki bacağı birleştiren pantolon parçası
  blob(ctx, [k.hip[0], k.hip[1] + 0.02 * s], 0.2 * s, 0.13 * s, bd.pants);
  // gövde
  torso(ctx, k, f, bd);
  // ön bacak
  limb(ctx, k.hip, k.knF, legW, bd.pants);
  limb(ctx, k.knF, k.footF, legW * 0.92, bd.pants);
  shoe(ctx, k.footF, f, s, bd.shoe);
  // kafa
  const hs = HEAD * s;
  const hx = k.neck[0] + Math.sin(p.lean) * 0.04 * f,
    hy = k.neck[1] - hs * 0.4;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(f * (p.tilt + p.lean * 0.35));
  if (o.head) {
    ctx.scale(-f, 1); // portreler hafif sola bakar; yüz yönüne çevrilir
    ctx.drawImage(o.head, -hs / 2, -hs / 2, hs, hs);
  } else blob(ctx, [0, 0], hs * 0.4, hs * 0.46, bd.skin);
  ctx.restore();
  // ön kol (en üstte)
  limb(ctx, k.sh, k.elF, armW, bd.shirt);
  limb(ctx, k.elF, k.handF, armW * 0.88, bd.skin);
  const fw = o.weapon && o.wkind !== 'gloves' ? wgeo(o.wkind) : null;
  if (fw) {
    // dünya çerçevesi: sola bakanda açı aynalanır
    const wa = weaponAng(o.wkind, p);
    holdWeapon(ctx, o.weapon!, fw, k.handF, f > 0 ? wa : Math.PI - wa, s);
  }
  fist(ctx, k.handF, s, bd.glove || bd.skin, !!bd.glove);
  // vuruş parlaması
  if (o.flash && o.flash > 0) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(255,255,255,${0.65 * o.flash})`;
    ctx.fillRect(x - 2, -3, 4, 3.2);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
  return { k, head: [hx, hy - hs * 0.55] as V };
}

function torso(ctx: CanvasRenderingContext2D, k: Skel, f: number, bd: Build) {
  const s = k.s;
  const { hip, neck } = k;
  const dx = neck[0] - hip[0],
    dy = neck[1] - hip[1];
  const len = Math.hypot(dx, dy),
    ux = dx / len,
    uy = dy / len;
  const nx = -uy,
    ny = ux; // gövdeye dik
  const wHip = 0.22 * s,
    wSh = 0.29 * s,
    belly = (0.06 + bd.belly * 0.16) * s;
  const pt = (t: number, side: number, w: number): V => [
    hip[0] + dx * t + nx * side * w,
    hip[1] + dy * t + ny * side * w,
  ];
  // göbek öne (yüz yönüne) taşar
  const fs = nx * f > 0 ? 1 : -1;
  ctx.beginPath();
  const a = pt(0, 1, wHip),
    b = pt(1, 1, wSh),
    c = pt(1, -1, wSh),
    d = pt(0, -1, wHip);
  ctx.moveTo(a[0], a[1]);
  const m1 = pt(0.45, 1, wHip + (fs > 0 ? belly : 0.02 * s));
  ctx.quadraticCurveTo(m1[0], m1[1], b[0], b[1]);
  ctx.quadraticCurveTo(neck[0] + ux * 0.06 * s, neck[1] + uy * 0.06 * s, c[0], c[1]);
  const m2 = pt(0.45, -1, wHip + (fs < 0 ? belly : 0.02 * s));
  ctx.quadraticCurveTo(m2[0], m2[1], d[0], d[1]);
  ctx.closePath();
  ctx.fillStyle = bd.shirt;
  ctx.fill();
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // kemer ve yaka: karikatür ayrıntısı
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  const e1 = pt(0.06, 1, wHip),
    e2 = pt(0.06, -1, wHip);
  ctx.moveTo(e1[0], e1[1]);
  ctx.lineTo(e2[0], e2[1]);
  ctx.stroke();
  ctx.beginPath();
  const c1 = pt(0.92, 0.35, wSh),
    c2 = pt(0.8, 0, wSh),
    c3 = pt(0.92, -0.35, wSh);
  ctx.moveTo(c1[0], c1[1]);
  ctx.lineTo(c2[0], c2[1]);
  ctx.lineTo(c3[0], c3[1]);
  ctx.stroke();
  // kırışık gölgesi (tek çizgi tram hissi)
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  const g1 = pt(0.5, -0.6, wSh),
    g2 = pt(0.3, -0.3, wSh);
  ctx.moveTo(g1[0], g1[1]);
  ctx.lineTo(g2[0], g2[1]);
  ctx.stroke();
}
function fist(ctx: CanvasRenderingContext2D, c: V, s: number, col: string, glove: boolean) {
  blob(ctx, c, (glove ? 0.13 : 0.09) * s, (glove ? 0.12 : 0.085) * s, col);
}
function shoe(ctx: CanvasRenderingContext2D, c: V, f: number, s: number, col: string) {
  blob(ctx, [c[0] + 0.07 * s * f, c[1] - 0.04 * s], 0.14 * s, 0.065 * s, col);
}
/** renk açma/koyulaştırma (#rrggbb) */
export function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  const t = k < 0 ? 0 : 255,
    a = Math.abs(k);
  r = Math.round(r + (t - r) * a);
  g = Math.round(g + (t - g) * a);
  b = Math.round(b + (t - b) * a);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

/* ---- portreden kafa kesme: köşe renginden taşma doldurma, mürekkep çizgisinde durur ---- */
const heads = new Map<string, HTMLCanvasElement>();
export function cutHead(url: string): Promise<HTMLCanvasElement> {
  const got = heads.get(url);
  if (got) return Promise.resolve(got);
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => {
      const w = im.naturalWidth,
        h = im.naturalHeight;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true })!;
      x.drawImage(im, 0, 0);
      try {
        const d = x.getImageData(0, 0, w, h);
        const px = d.data;
        const bg = [px[0], px[1], px[2]];
        const near = (i: number) =>
          Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]) < 60;
        const seen = new Uint8Array(w * h);
        const st: number[] = [];
        for (let i = 0; i < w; i++) st.push(i, (h - 1) * w + i);
        for (let j = 0; j < h; j++) st.push(j * w, j * w + w - 1);
        while (st.length) {
          const q = st.pop()!;
          if (seen[q]) continue;
          seen[q] = 1;
          if (!near(q * 4)) continue;
          px[q * 4 + 3] = 0;
          const qx = q % w,
            qy = (q / w) | 0;
          if (qx > 0) st.push(q - 1);
          if (qx < w - 1) st.push(q + 1);
          if (qy > 0) st.push(q - w);
          if (qy < h - 1) st.push(q + w);
        }
        x.putImageData(d, 0, 0);
      } catch (e) {
        /* ayıklanamadı: olduğu gibi */
      }
      heads.set(url, c);
      res(c);
    };
    im.onerror = () => res(document.createElement('canvas'));
    im.src = url;
  });
}

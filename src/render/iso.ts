/* ================= 2.5D (İZOMETRİK) ÇİZİM =================
   Oyun mantığı aynı; yalnızca görünüm değişir. Eldeki üstten görseller kodda 2.5D’ye uyarlanır:
   - Zemin: üstten harita parçaları (yollar, simge yapılar, etiketler) döndürülüp eğilerek yere serilir.
   - Binalar: üstten çatı görseli kutunun tepesine oturur, duvarlar ve pencere şeritleri kodla çizilir.
   - Araçlar: üstten araç görseli üst üste katmanlanarak hacim kazanır (“sprite stacking”).
   - İnsanlar, radar, kavga bulutu: ekrana dik duran figürler.
   Kamera aracın yönünü izler (ayar: src/render/isoView.ts). */
import { img, ready } from '../core/assets';
import { ECO, MANIFEST } from '../sim/content';
import { G, ORN } from '../sim/state';
import { findPath } from '../sim/pathfinding';
import { clamp, hsh } from '../sim/util';
import { COLS, LMK, MAP, RADARS, ROWS, isTunnel } from '../sim/grid';
import {
  CHT,
  CHX,
  CHY,
  buildMap,
  collectSprites,
  mapChunk,
  mapChunks,
  pal,
  painterOpts,
  setChunkCap,
  sprCell,
} from '../map/painter';
import { carOpts, drawAlarm, drawCar, drawCarryBadge, pickCarSpr } from './cars';
import { drawPax, paxOpts } from './people';
import { drawRemotes, drawRoom } from './remotes';
import { smoothRemotes } from '../net/mp';
import {
  drawCheckCones,
  drawCloud,
  drawFerry,
  drawFx,
  drawHomeStand,
  drawMarks,
  drawMini,
  drawNitro,
  drawRadar,
  drawWaves,
  drawWeather,
  light,
} from './render';
import { DPR, TS, VH, VW, cam, ctx, playerScr, px, rr, setCtx } from './view';
import { heading, isoCfg, lmState } from './isoView';
import { LED, binaYanar, camRengi, camlar, drawAmbiyans, drawFarlar, geceMi, isikNoktalari, ledAdim } from './gece';
import { drawAracAlti, drawDuman, drawJams, drawTarama, gizliAlfa } from './yolfx';
import { drawBrakeLights, drawSkids, drawSpeedLines, drawTurnArrow, nitroZoom } from './surusfx';
import { MARK, MARK_INK, nav, setViewAngle } from '../ui/navmap';

const INK = '#141414';
/** kamera açısı (radyan) ve o karedeki ölçek */
let ang = isoCfg.aci * (Math.PI / 180),
  S = 40,
  K = 0.66,
  HZ = 0.75,
  CX = 0,
  CY = 0,
  SN = 0,
  CS = 1;
const Y0 = () => VH * 0.62;
/** kare koordinatı (araçlardaki gibi: kare ortası tam sayı) + yükseklik → ekran */
function proj(vx: number, vy: number, z: number): [number, number] {
  const dx = vx - CX,
    dy = vy - CY;
  return [VW / 2 + S * (dx * CS + dy * SN), Y0() + S * K * (-dx * SN + dy * CS) - z * S * HZ];
}
const depth = (vx: number, vy: number) => -(vx - CX) * SN + (vy - CY) * CS;
/** zemin düzlemi: bundan sonra üstten çizim kodu (px, TS) olduğu gibi çalışır; z kadar yukarıda */
function ground(z = 0) {
  const s = (S / TS) * DPR,
    a = s * CS,
    b = -s * K * SN,
    c = s * SN,
    d = s * K * CS,
    wx = px(CX),
    wy = px(CY);
  ctx.setTransform(a, b, c, d, (VW / 2) * DPR - (a * wx + c * wy), (Y0() - z * S * HZ) * DPR - (b * wx + d * wy));
}
/** ekrana dik figür: (vx, vy) karesinin ortası ekrandaki yerine oturur, çizim üstten koddaki gibi yapılır */
function upright(vx: number, vy: number, z: number, fn: () => void) {
  const [X, Y] = proj(vx, vy, z),
    s = S / TS;
  ctx.setTransform(DPR * s, 0, 0, DPR * s, DPR * (X - px(vx) * s), DPR * (Y - px(vy) * s));
  fn();
}
const screen = () => ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

/* ---- binalar: harita parçası başına bir kez hesaplanır ---- */
interface Cell {
  /** yere serili parça (bahçe, park, sokak tezgâhı): yalnızca 2.5D çizimi varken ayakta çizilir */
  flat?: boolean;
  /** sol üst köşe ve kenar (kare; köşe koordinatı: kare ortası = tam sayı + 0) */
  x: number;
  y: number;
  w: number;
  h: number;
  cat: string;
  i: number;
  /** atlas hücresinin kullanılacak kısmı (0–1) */
  u: number;
  v: number;
  uw: number;
  /** dış duvarlar: kuzey, doğu, güney, batı */
  walls: boolean[];
  /** 3×3 bloğun bütünü (2.5D çizim varsa parçaların yerine çizilir) ve parçaları */
  whole?: boolean;
  part?: boolean;
}
interface Tree {
  x: number;
  y: number;
  s: number;
  i: number;
}
const HEIGHT: Record<string, [number, number]> = {
  apartman: [1.0, 1.1],
  blok: [1.5, 1.7],
  kiremit: [0.55, 0.3],
  mahalle: [0.5, 0.3],
  yali: [0.6, 0.25],
};
const WALL: Record<string, string[]> = {
  apartman: ['#e9e2d0', '#d9d4c8', '#ecd9bd'],
  blok: ['#d5dbe0', '#c9d3da', '#e0dccf'],
  kiremit: ['#f1e3c8', '#ead2b0'],
  mahalle: ['#ead7bd', '#e3cfae', '#efe2cb'],
  yali: ['#f6f1e6', '#e9dcc4'],
};
export const INSET = 0.07;
/** yere serili atlaslar: 2.5D çizimleri sprites_iso.bahce / sprites_iso.sokak */
export const FLAT = ['bahce', 'sokak']; // atlas hücresinde çatının çevresindeki boşluk (gölge payı)
const chunkCells = new Map<number, { cells: Cell[]; trees: Tree[] }>();
function cellsOf(ci: number, cj: number) {
  const key = cj * CHX + ci;
  let c = chunkCells.get(key);
  if (c) return c;
  c = { cells: [], trees: [] };
  const c0 = ci * CHT,
    r0 = cj * CHT,
    c1 = c0 + CHT - 1,
    r1 = r0 + CHT - 1;
  for (const sl of collectSprites(c0, r0, c1, r1)) {
    // yerleşim kare köşesinden verilir (kare c’nin sol kenarı = c); araç koordinatına çevir (−0,5)
    const mx = sl.x + sl.s / 2,
      my = sl.y + sl.s / 2;
    if (mx < c0 || mx >= c0 + CHT || my < r0 || my >= r0 + CHT) continue; // komşu parçanın işi
    if (sl.cat === 'agac') {
      c.trees.push({ x: mx - 0.5, y: my - 0.5, s: sl.s, i: sl.i });
      continue;
    }
    if (FLAT.includes(sl.cat)) {
      // bahçe/park ve sokak tezgâhı: 2.5D çizimi varsa arsasıyla ayakta çizilir (yoksa zeminde düz kalır)
      c.cells.push({
        flat: true,
        x: sl.x + sl.s * INSET - 0.5,
        y: sl.y + sl.s * INSET - 0.5,
        w: sl.s * (1 - 2 * INSET),
        h: 0,
        cat: sl.cat,
        i: sl.i,
        u: 0,
        v: 0,
        uw: 1,
        walls: [false, false, false, false],
      });
      continue;
    }
    const H = HEIGHT[sl.cat];
    if (!H) continue;
    const hh = hsh(Math.floor(mx) * 7 + 3, Math.floor(my) * 11 + 5),
      h = H[0] + hh * H[1] + (sl.cat === 'blok' && hsh(Math.floor(my), Math.floor(mx)) > 0.8 ? 1.4 : 0);
    const n = sl.s > 1.7 ? 3 : 1,
      x0 = sl.x + sl.s * INSET,
      w = (sl.s * (1 - 2 * INSET)) / n,
      uw = (1 - 2 * INSET) / n;
    if (n > 1)
      c.cells.push({
        x: x0 - 0.5,
        y: sl.y + sl.s * INSET - 0.5,
        w: w * n,
        h,
        cat: sl.cat,
        i: sl.i,
        u: INSET,
        v: INSET,
        uw: 1 - 2 * INSET,
        walls: [true, true, true, true],
        whole: true,
      });
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++)
        c.cells.push({
          part: n > 1,
          x: x0 + i * w - 0.5,
          y: sl.y + sl.s * INSET + j * w - 0.5,
          w,
          h,
          cat: sl.cat,
          i: sl.i,
          u: INSET + i * uw,
          v: INSET + j * uw,
          uw,
          walls: [j === 0, i === n - 1, j === n - 1, i === 0],
        });
  }
  chunkCells.set(key, c);
  return c;
}
function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16),
    ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}
/** bina hücresi: görünen dış duvarlar (pencere şeritleriyle) + çatı görseli */
/** 2.5D çizimler yalnızca sabit kamerada ve çizildikleri açıda (45°) kullanılır */
const spriteMode = () => !isoCfg.takip && Math.abs(isoCfg.aci - 45) <= 4;
const isoSheet = (cat: string) => {
  const SI = MANIFEST.sprites_iso && MANIFEST.sprites_iso[cat];
  return SI && ready(img(SI.file)) ? SI : null;
};
/** bu hücre bu karede çizilmeli mi: blok çizimi varsa bütün, yoksa parçalar */
function cellActive(b: Cell) {
  if (b.flat) return spriteMode() && !!isoSheet(b.cat);
  if (!b.whole && !b.part) return true;
  const whole = spriteMode() && !!isoSheet(b.cat);
  return b.whole ? whole : !whole;
}
/* ---- yolu görünür tutmak: binalar basık, kapatan binalar saydam, arkada kalanlar siluetle ---- */
/** dikey basıklık: bina, simge yapı, ağaç (yalnızca yerden yukarı kalan kısım basılır) */
/** yolcuların neon rengi (şehirde, taksilerde ve parklarda olmayan bir renk) */
const NEON = '#ff2fd0';
const SQ_BINA = 0.6,
  SQ_SIMGE = 0.7,
  SQ_AGAC = 0.8;
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** görseli tabanı (yere oturan kısmı, ekranda foot yüksekliği) bozulmadan, üst kısmı sq oranında basık çizer; ekran kutusunu döner */
function drawSquashed(
  im: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  X: number,
  bottom: number,
  k: number,
  foot: number,
  sq: number,
  flip = false,
  draw = true,
): Box {
  const dw = sw * k,
    fs = Math.min(sh, foot / k), // tabanın kaynaktaki yüksekliği
    top = (sh - fs) * k * sq,
    box = { x0: X - dw / 2, y0: bottom - fs * k - top, x1: X + dw / 2, y1: bottom };
  if (!draw) return box;
  screen();
  if (flip) {
    ctx.translate(X, 0);
    ctx.scale(-1, 1);
    X = 0;
  }
  if (fs > 0.5) ctx.drawImage(im, sx, sy + sh - fs, sw, fs, X - dw / 2, bottom - fs * k, dw, fs * k + 0.5);
  ctx.drawImage(im, sx, sy, sw, sh - fs, X - dw / 2, box.y0, dw, top + 0.5);
  screen();
  return box;
}
/** binanın 2.5D çizimi: nesne genişliği haritadaki yerinin “dolu” oranı kadar, alt ucu yerin alt köşesinde.
    yerleşim bir kez hesaplanır (cellPlan): örtme denetimi kutusunu, çizim kendisini kullanır */
interface CellPlan {
  SI: any;
  ix: number;
  X: number;
  Y: number;
  plot: number;
  kaide: number;
  bottom: number;
  k: number;
}
function cellPlan(b: Cell): CellPlan | null {
  if (!spriteMode()) return null;
  const SI = isoSheet(b.cat);
  if (!SI) return null;
  // tür sayfası birden çok sayfadan oluşabilir (mahalle: tek ve iki katlı); yere göre karıştırılır
  // yeni (2. sürüm) çizimler çoğunlukta, eskiler arada bir: yere göre sabit seçim
  const h1 = hsh(Math.round(b.x * 3) + 11, Math.round(b.y * 5) + 7),
    h2 = hsh(Math.round(b.y * 7) + 3, Math.round(b.x * 3) + 19),
    nNew = SI.yeni || 0,
    ix =
      b.cat === 'bahce'
        ? b.i % SI.count // üstten görünümdeki bahçenin aynısı (sıra aynı)
        : nNew
          ? h2 < (SI.yeniPay ?? 0.75)
            ? (b.i + Math.floor(h1 * nNew)) % nNew
            : nNew + ((b.i + Math.floor(h1 * (SI.count - nNew))) % (SI.count - nNew))
          : (b.i + Math.floor(h1 * SI.count)) % SI.count,
    per = (v: any, d: number) => (Array.isArray(v) ? v[ix] : (v ?? d)),
    slot = b.w / (1 - 2 * INSET), // binanın haritadaki yeri (kare)
    plot = slot * Math.SQRT2 * S * per(SI.dolu, 0.96), // yerin ekrandaki genişliği
    k = plot / SI.w[ix],
    [X, Y] = proj(b.x + b.w / 2, b.y + b.w / 2, 0),
    kaide = plot * per(SI.kaide, 0.05),
    bottom = Y + plot * K * 0.5 + kaide;
  return { SI, ix, X, Y, plot, kaide, bottom, k };
}
/** draw=false: yalnızca ekran kutusu */
function drawPlan(b: Cell, { SI, ix, X, Y, plot, kaide, bottom, k }: CellPlan, draw = true): Box {
  if (b.flat && draw) {
    // bahçe/tezgâh zeminle aynı hizada: arsanın kaidesi yerin altında kalır (karenin alt kenarlarından aşağısı kesilir)
    screen();
    ctx.save();
    const hw = plot / 2 + 0.5,
      top = -VH;
    ctx.beginPath();
    ctx.moveTo(X - hw, Y);
    ctx.lineTo(X, Y + plot * K * 0.5 + 0.5);
    ctx.lineTo(X + hw, Y);
    ctx.lineTo(X + hw, top);
    ctx.lineTo(X - hw, top);
    ctx.closePath();
    ctx.clip();
    const box = drawSquashed(
      img(SI.file),
      (ix % SI.cols) * SI.cw,
      Math.floor(ix / SI.cols) * SI.ch,
      SI.cw,
      SI.ch - 2,
      X,
      bottom,
      k,
      plot * K + kaide,
      SQ_BINA,
      false,
      true,
    );
    ctx.restore();
    return box;
  }
  return drawSquashed(
    img(SI.file),
    (ix % SI.cols) * SI.cw,
    Math.floor(ix / SI.cols) * SI.ch,
    SI.cw,
    SI.ch - 2,
    X,
    bottom,
    k,
    plot * K + kaide,
    SQ_BINA,
    false,
    draw,
  );
}
function drawCell(b: Cell, night: number, plan = cellPlan(b)) {
  if (plan) {
    drawPlan(b, plan);
    // geliştirme: arsalı parçanın oturması gereken kareyi kırmızıyla göster (window.__arsa = true)
    if (import.meta.env.DEV && b.flat && (window as any).__arsa) {
      const sl = b.w / (1 - 2 * INSET),
        x0 = b.x - sl * INSET,
        y0 = b.y - sl * INSET;
      screen();
      ctx.strokeStyle = '#ff0000';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const [qx, qy] of [
        [x0, y0],
        [x0 + sl, y0],
        [x0 + sl, y0 + sl],
        [x0, y0 + sl],
      ]) {
        const [X, Y] = proj(qx, qy, 0);
        ctx.lineTo(X, Y);
      }
      ctx.closePath();
      ctx.stroke();
    }
    return;
  }
  const P: [number, number][] = [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x + b.w, b.y + b.w],
    [b.x, b.y + b.w],
  ];
  // kenar sırası: kuzey (0→1), doğu (1→2), güney (2→3), batı (3→0)
  const N: [number, number][] = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  const cols = WALL[b.cat],
    wall = cols[Math.floor(hsh(Math.round(b.x * 3), Math.round(b.y * 5)) * cols.length)];
  screen();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, S * 0.03);
  const floors = Math.max(1, Math.round(b.h / 0.42));
  for (let e = 0; e < 4; e++) {
    if (!b.walls[e]) continue;
    const [nx, ny] = N[e];
    if (-nx * SN + ny * CS <= 0.01) continue; // kameraya bakmıyor
    const side = nx * CS + ny * SN; // ışık soldan
    const a = P[e],
      c = P[(e + 1) % 4];
    const A0 = proj(a[0], a[1], 0),
      B0 = proj(c[0], c[1], 0),
      up = b.h * S * HZ;
    ctx.fillStyle = shade(wall, 0.8 - 0.18 * side);
    ctx.beginPath();
    ctx.moveTo(A0[0], A0[1]);
    ctx.lineTo(B0[0], B0[1]);
    ctx.lineTo(B0[0], B0[1] - up);
    ctx.lineTo(A0[0], A0[1] - up);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // pencere şeritleri: her kat için bir bant
    if (S > 22) {
      ctx.fillStyle = night > 0.5 ? '#ffd76a' : '#5b7186';
      ctx.beginPath();
      const ex = B0[0] - A0[0],
        ey = B0[1] - A0[1];
      for (let f = 0; f < floors; f++) {
        const z0 = ((f + 0.38) / floors) * up,
          z1 = ((f + 0.78) / floors) * up;
        ctx.moveTo(A0[0] + ex * 0.12, A0[1] + ey * 0.12 - z0);
        ctx.lineTo(A0[0] + ex * 0.88, A0[1] + ey * 0.88 - z0);
        ctx.lineTo(A0[0] + ex * 0.88, A0[1] + ey * 0.88 - z1);
        ctx.lineTo(A0[0] + ex * 0.12, A0[1] + ey * 0.12 - z1);
        ctx.closePath();
      }
      ctx.fill();
    }
  }
  // çatı: atlas hücresinin ilgili kısmı, bina yüksekliğinde zemin düzlemine paralel
  const cell = sprCell(b.cat, b.i);
  ground(b.h);
  const X = (b.x + 0.5) * TS,
    Y = (b.y + 0.5) * TS,
    W = b.w * TS;
  if (cell && ready(cell[0])) {
    const [im, sx, sy, sz] = cell;
    ctx.drawImage(im, sx + b.u * sz, sy + b.v * sz, b.uw * sz, b.uw * sz, X, Y, W + 0.5, W + 0.5);
  } else {
    ctx.fillStyle = pal.roofs[b.i % pal.roofs.length];
    ctx.fillRect(X, Y, W, W);
  }
}
function drawTree(tr: Tree) {
  const TI = spriteMode() && isoSheet('agac');
  if (TI) {
    const ix = tr.i % TI.count,
      k = (tr.s * S * 1.15) / Math.max(...TI.w),
      [X, Y] = proj(tr.x, tr.y, 0);
    screen();
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    ctx.beginPath();
    ctx.ellipse(X, Y, tr.s * S * 0.32, tr.s * S * 0.32 * K, 0, 0, Math.PI * 2);
    ctx.fill();
    drawSquashed(
      img(TI.file),
      (ix % TI.cols) * TI.cw,
      Math.floor(ix / TI.cols) * TI.ch,
      TI.cw,
      TI.ch - 2,
      X,
      Y,
      k,
      0,
      SQ_AGAC,
    );
    return;
  }
  const cell = sprCell('agac', tr.i);
  if (!cell || !ready(cell[0])) return;
  const [im, sx, sy, sz] = cell;
  // gövde
  screen();
  const b = proj(tr.x, tr.y, 0),
    tp = proj(tr.x, tr.y, 0.45);
  ctx.strokeStyle = '#6b4a2e';
  ctx.lineWidth = Math.max(2, S * 0.09);
  ctx.beginPath();
  ctx.moveTo(b[0], b[1]);
  ctx.lineTo(tp[0], tp[1]);
  ctx.stroke();
  // taç: aynı görsel üst üste, yukarı doğru küçülerek
  for (let l = 0; l < 4; l++) {
    const k = 1 - l * 0.14,
      s = tr.s * 0.9 * k * TS;
    ground(0.3 + l * 0.13);
    ctx.drawImage(im, sx, sy, sz, sz, px(tr.x) - s / 2, px(tr.y) - s / 2, s, s);
  }
}

/* ---- araçlar: 2.5D çizim (sabit kamera) ---- */
/** aracın 2.5D çizimi varsa onu çizer; yoksa (ya da kamera dönüyorsa) false döner ve katmanlı çizime düşülür */
function drawCarSprite(e, t: number): boolean {
  if (isoCfg.takip) return false; // dönen kamerada tek açılı çizim uymaz
  const CI = MANIFEST.cars_iso,
    A = CI && CI.araclar[e.spr];
  if (!A) return false;
  // aracın ekrandaki yönü: aşağı geliyorsa ön, yukarı gidiyorsa arka çizim; yatay yön aynalamayla
  const d = e.dir || [0, -1],
    sxv = d[0] * CS + d[1] * SN,
    syv = -d[0] * SN + d[1] * CS,
    front = syv > 0,
    C = front ? A.on : A.arka;
  if (!C) return false;
  const im = img(C.file);
  if (!ready(im)) return false;
  const flip = front ? sxv > 0 : sxv < 0; // ön çizim sol alta, arka çizim sağ üste bakar
  const x = px(e.x),
    y = px(e.y),
    blink = e.isPlayer && G.invuln > 0 && Math.floor(t * 10) % 2 === 0;
  // yerde: gölge, oyuncu halkası, yardım halkası
  ground(0);
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath();
  ctx.arc(x, y, TS * 0.46, 0, Math.PI * 2);
  ctx.fill();
  // oyuncunun aracında halka yok (gereksiz duruyordu); yalnızca yardıma gelen ekip arkadaşı işaretlenir
  if (G.assist === e) {
    ctx.strokeStyle = '#ff922b';
    ctx.lineWidth = Math.max(2, TS * 0.09);
    ctx.globalAlpha = blink ? 0.35 : 1;
    ctx.beginPath();
    ctx.arc(x, y, TS * 0.66, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  screen();
  const [X, Y] = proj(e.x, e.y, 0),
    k = (S * 1.3) / CI.refGenislik,
    w = C.w * k,
    h = C.h * k;
  ctx.globalAlpha = (isTunnel(Math.round(e.x), Math.round(e.y)) ? 0.5 : 1) * (blink ? 0.45 : 1) * gizliAlfa(e);
  if (flip) {
    ctx.translate(X, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(im, -w / 2, Y - h * 0.62, w, h);
    screen();
  } else ctx.drawImage(im, X - w / 2, Y - h * 0.62, w, h);
  ctx.globalAlpha = 1;
  // kovalayan polis: tepe lambası yanıp söner
  if (e.kind === 'police' && e.chase) {
    const on = Math.floor(t * 6) % 2 === 0;
    ctx.fillStyle =
      e.spr === 'sivil' ? (on ? '#1c7ed6' : 'rgba(28,126,214,.3)') : on ? 'rgba(255,59,59,.6)' : 'rgba(59,139,255,.6)';
    ctx.beginPath();
    ctx.arc(X, Y - h * 0.5, S * (e.spr === 'sivil' ? 0.08 : 0.22), 0, Math.PI * 2);
    ctx.fill();
  }
  if (e.isPlayer && ORN !== 'none') {
    const of = MANIFEST.items.ornaments[ORN],
      oi = of ? img(of) : null;
    if (ready(oi)) ctx.drawImage(oi, X - S * 0.25, Y - h * 0.62 - S * 0.25, S * 0.5, S * 0.5);
  }
  if (e.carry) upright(e.x, e.y, 0.35, () => drawCarryBadge(e));
  upright(e.x, e.y, 0.5, () => drawAlarm(e, t));
  return true;
}
/* ---- araçlar (yedek): üstten görsel katmanlanır ---- */
const LAYERS = 5,
  CAR_Z0 = 0.05,
  CAR_DZ = 0.05;
function drawCarIso(e, t: number) {
  if (!e.spr) e.spr = pickCarSpr(e);
  if (drawCarSprite(e, t)) return;
  const CSP = MANIFEST.cars[e.spr],
    AT = CSP && CSP.atlas,
    CIM = CSP ? img(AT ? AT.file : CSP.file) : null,
    inT = isTunnel(Math.round(e.x), Math.round(e.y));
  const x = px(e.x),
    y = px(e.y);
  // gölge
  ground(0);
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath();
  ctx.arc(x + TS * 0.06, y + TS * 0.06, TS * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = (inT ? 0.5 : 1) * gizliAlfa(e);
  if (CSP && ready(CIM)) {
    const d = e.dir || [0, -1],
      a = Math.atan2(d[1], d[0]) + Math.PI / 2,
      h = TS * 1.32,
      w = (h * CSP.w) / CSP.h;
    for (let l = 0; l < LAYERS - 1; l++) {
      ground(CAR_Z0 + l * CAR_DZ);
      ctx.translate(x, y);
      ctx.rotate(a);
      if (AT) ctx.drawImage(CIM, AT.x, AT.y, AT.w, AT.h, -w / 2, -h / 2, w, h);
      else ctx.drawImage(CIM, -w / 2, -h / 2, w, h);
    }
  }
  // en üst katman: üstten çizim kodunun kendisi (oyuncu halkası, yolcunun başı, siren, süs)
  ground(CAR_Z0 + (LAYERS - 1) * CAR_DZ);
  carOpts.flat = true;
  drawCar(e, t);
  carOpts.flat = false;
  ctx.globalAlpha = 1;
  upright(e.x, e.y, 0.5, () => drawAlarm(e, t));
}

/* ---- simge yapılar: ayakta duran 2.5D çizim, haritadaki alanına oturur ---- */
interface Lm {
  name: string;
  /** alan (kare köşe koordinatı) */
  x: number;
  y: number;
  w: number;
  h: number;
  /** başka bir yapının çizimini kullan */
  img?: string;
}
let LMS: Lm[] | null = null;
function landmarks(): Lm[] {
  if (LMS) return LMS;
  LMS = [];
  const L = MANIFEST.landmarks_iso && MANIFEST.landmarks_iso.yapilar;
  if (!L) return LMS;
  for (const [n, fp] of Object.entries((MAP && MAP.simge_alanlari) || {}) as [string, number[]][])
    if (L[n]) LMS.push({ name: n, x: fp[0], y: fp[1], w: fp[2], h: fp[3] });
  // Ataşehir finans merkezi Maslak’ın çizimini kullanır
  const at = MAP && MAP.simge_alanlari && MAP.simge_alanlari['Ataşehir finans merkezi'];
  if (at && L['Maslak gökdelenleri'])
    LMS.push({ name: 'Ataşehir finans merkezi', img: 'Maslak gökdelenleri', x: at[0], y: at[1], w: at[2], h: at[3] });
  const kk = LMK && LMK['Kız Kulesi'];
  if (kk && L['Kız Kulesi']) LMS.push({ name: 'Kız Kulesi', x: kk[0] - 1.2, y: kk[1] - 1.2, w: 3.4, h: 3.4 });
  // havalimanı terminali: pistlerin altında, üstten görünümdeki yerinde
  if (L['Havalimanı terminali'])
    for (const a of (MAP && MAP.havalimanlari) || []) {
      const [ax0, , ax1, ay1] = a,
        Wt = Math.min(6, (ax1 - ax0) * 0.5); // görselin tabanı kareye yakın: alan da öyle
      LMS.push({ name: 'Havalimanı terminali', x: (ax0 + ax1) / 2 - Wt / 2, y: ay1 - 5.5, w: Wt, h: 5.5 });
    }
  // Avrasya Tüneli ağızları 2.5D çizimle değil, zemindeki üstten çizimle kalır (suyun üstünde havada duruyordu)
  return LMS;
}
const lmReady = (n: string) => {
  if (n === 'Ataşehir finans merkezi') n = 'Maslak gökdelenleri';
  const L = MANIFEST.landmarks_iso && MANIFEST.landmarks_iso.yapilar[n];
  return L && ready(img(L.file)) ? L : null;
};
/** alanın ekrandaki eşkenar dörtgeni: sol, alt, sağ, üst köşeler (yoldan biraz içeride) */
function lmDiamond(m: Lm, inset = 0) {
  const x0 = m.x - 0.5 + inset,
    y0 = m.y - 0.5 + inset,
    x1 = m.x - 0.5 + m.w - inset,
    y1 = m.y - 0.5 + m.h - inset;
  const P = [proj(x0, y0, 0), proj(x1, y0, 0), proj(x1, y1, 0), proj(x0, y1, 0)];
  const left = P.reduce((a, b) => (b[0] < a[0] ? b : a)),
    right = P.reduce((a, b) => (b[0] > a[0] ? b : a)),
    bot = P.reduce((a, b) => (b[1] > a[1] ? b : a)),
    top = P.reduce((a, b) => (b[1] < a[1] ? b : a));
  return { P, left, right, bot, top };
}
/** simge alanının düz zemini: yolu izleyen ızgaraya oturan kaldırım plakası (zemin katmanında) */
function drawLmPlate(m: Lm) {
  if (!lmReady(m.name)) return;
  const { P } = lmDiamond(m, 0.04);
  screen();
  ctx.beginPath();
  P.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
  ctx.closePath();
  ctx.fillStyle = pal.plaza;
  ctx.fill();
  ctx.strokeStyle = 'rgba(27,26,23,.55)';
  ctx.lineWidth = Math.max(1, S * 0.04);
  ctx.stroke();
}
/** alanın içinde, ekrandaki taban kenarlarının oranı (sol→alt / alt→sağ) r olan en büyük ortalanmış parça */
function lmSub(m: Lm, r: number): Lm {
  const D = lmDiamond(m),
    dist = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]),
    cur = dist(D.left, D.bot) / dist(D.bot, D.right);
  let best = m,
    err = Math.abs(Math.log(cur / r));
  for (const ax of ['w', 'h'] as const)
    for (const f of [r / cur, cur / r]) {
      if (f >= 1) continue;
      const n = { ...m, [ax]: m[ax] * f } as Lm;
      if (ax === 'w') n.x = m.x + (m.w - n.w) / 2;
      else n.y = m.y + (m.h - n.h) / 2;
      const E = lmDiamond(n),
        e = Math.abs(Math.log(dist(E.left, E.bot) / dist(E.bot, E.right) / r));
      if (e < err - 1e-6) ((best = n), (err = e));
    }
  return best;
}
/* saydamlaşma hafızası: kapatma bitince hemen geri gelmez (kısa süre bekler, yavaşça belirir);
   böylece önündeki nokta bir girip bir çıkınca bina yanıp sönmez */
const fadeMem = new WeakMap<object, { a: number; until: number; t: number }>();
function fadeAlpha(o: object, hit: boolean, low: number, t: number) {
  let st = fadeMem.get(o);
  if (!st) fadeMem.set(o, (st = { a: 1, until: -1, t }));
  if (hit) st.until = t + 0.9;
  const target = t < st.until ? low : 1,
    dt = clamp(t - st.t, 0, 0.1);
  st.t = t;
  st.a += (target - st.a) * Math.min(1, dt * 7);
  if (Math.abs(st.a - target) < 0.01) st.a = target;
  return st.a;
}
/** 3x3 doğrusal denklem (Cramer) */
function solve3(M: number[][], v: number[]): number[] | null {
  const det = (A: number[][]) =>
    A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) -
    A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) +
    A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
  const D = det(M);
  if (Math.abs(D) < 1e-9) return null;
  return [0, 1, 2].map((c) => det(M.map((r, i) => r.map((x, j) => (j === c ? v[i] : x)))) / D);
}
/** simge yapı: görselin tabanı (sol, alt, sağ köşe) alanın eşkenar dörtgenine birebir oturur.
 *  Dönüşüm dikeyleri dik tutar (x' = a·x + c, y' = b·x + d·y + e); taban üstü SQ_SIMGE oranında basılır. */
interface LmPlan {
  file: string;
  W: number;
  H: number;
  yf: number;
  /** taban ve gövde dönüşümü */
  m1: number[];
  m2: number[];
  box: Box;
}
function lmPlan(m: Lm): LmPlan | null {
  const L = lmReady(m.name);
  if (!L) return null;
  const W = L.w,
    H = L.h;
  const [xl, yl, xb, yb, xr, yr] = L.taban || [0, H * 0.75, W / 2, H, W, H * 0.75];
  // iki seçenek: düz ya da aynalı; tabanın oranı alana daha uygun olanı
  let best: { a: number; b: number; c: number; d: number; e: number; score: number } | null = null;
  const ia = Math.hypot(xb - xl, yb - yl) || 1,
    ib = Math.hypot(xr - xb, yr - yb) || 1;
  let left: number[] = [0, 0],
    right: number[] = [0, 0];
  for (const flip of [false, true]) {
    const l = flip ? [W - xr, yr] : [xl, yl],
      r = flip ? [W - xl, yl] : [xr, yr],
      bo = flip ? [W - xb, yb] : [xb, yb];
    // alanın içinde görselin taban oranına uyan, ortalanmış parça (uzun alanda yamulmasın)
    const sub = lmSub(m, flip ? ib / ia : ia / ib),
      D = lmDiamond(sub, 0.12);
    const { left: dl, right: dr, bot: db } = D;
    let a = (dr[0] - dl[0]) / (r[0] - l[0] || 1),
      c = dl[0] - a * l[0];
    const sol = solve3(
      [
        [l[0], l[1], 1],
        [bo[0], bo[1], 1],
        [r[0], r[1], 1],
      ],
      [dl[1], db[1], dr[1]],
    );
    if (!sol) continue;
    let [b, d, e] = sol;
    const score = Math.abs(Math.log(Math.max(1e-3, d / a))) + Math.abs(b / a) + (1 - (sub.w * sub.h) / (m.w * m.h));
    if (flip) {
      // aynalı görselde kaynak x → W − x
      c = c + a * W;
      a = -a;
      e = e + b * W;
      b = -b;
    }
    if (!best || score < best.score) {
      best = { a, b, c, d, e, score };
      [left, right] = [dl, dr];
    }
  }
  if (!best) return null;
  let { a, b, c, d, e } = best;
  // aşırı bozulmayı sınırla (dikey ölçek yatayın yarısı ile 1,6 katı arasında)
  const ab = Math.abs(a);
  if (d < ab * 0.5 || d > ab * 1.6) {
    const d2 = clamp(d, ab * 0.5, ab * 1.6);
    e += (d - d2) * yb; // alt köşe yerinde kalsın
    d = d2;
  }
  // görselin tamamı (çatı çıkıntıları dahil) alanın genişliğine sığsın: alt köşe etrafında küçült
  {
    const bx = a * xb + c,
      by = b * xb + d * yb + e,
      x0 = Math.min(c, a * W + c),
      x1 = Math.max(c, a * W + c),
      f = Math.min(1, (bx - left[0]) / Math.max(1e-3, bx - x0), (right[0] - bx) / Math.max(1e-3, x1 - bx));
    if (f < 1) {
      a *= f;
      c = bx + f * (c - bx);
      b *= f;
      d *= f;
      e = by + f * (e - by);
    }
  }
  const yf = clamp(yl + yr - yb, 0, H), // taban dörtgeninin üst köşesi: bunun altı basılmaz
    sqd = d * SQ_SIMGE,
    eU = e + (d - sqd) * yf;
  // ekran kutusu (saydamlık için)
  const xs = [c, a * W + c],
    ys = [b * 0 + sqd * 0 + eU, b * W + eU, b * 0 + d * H + e, b * W + d * H + e];
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  return { file: L.file, W, H, yf, m1: [a, b, 0, d, c, e], m2: [a, b, 0, sqd, c, eU], box };
}
function drawLandmark({ file, W, H, yf, m1, m2 }: LmPlan) {
  const im = img(file),
    set = (q: number[]) => ctx.setTransform(DPR * q[0], DPR * q[1], DPR * q[2], DPR * q[3], DPR * q[4], DPR * q[5]);
  // taban kısmı: tam ölçek
  set(m1);
  if (H - yf > 0.5) ctx.drawImage(im, 0, yf, W, H - yf, 0, yf, W, H - yf);
  // gövde: dikeyde basık
  set(m2);
  ctx.drawImage(im, 0, 0, W, yf + 0.5, 0, 0, W, yf + 0.5);
  screen();
}

/* ---- köprüler: görselin iki ucu yolun iki ucuna oturur, zemin katmanında çizilir ---- */
/** köprüler: tabliye yolun karelerinin tam üstüne çizilir (araçlar yoldan doğrudan tabliyeye geçer);
 *  kuleler ve halatlar mürekkep çizgisiyle kodda çizilir, aralar boştur.
 *  tip: asma (iki kule, sarkık ana halat), yss (yüksek kuleler, eğik askılar + halat), duz (alçak, fenerli) */
export type BridgeDef = { name: string; a: number[]; b: number[]; tip: 'asma' | 'yss' | 'duz'; kule: number };
export const BRIDGES: BridgeDef[] = [
  { name: 'Yavuz Sultan Selim Köprüsü', a: [130.5, 40], b: [140.5, 40], tip: 'yss', kule: 6.5 },
  { name: 'FSM Köprüsü', a: [130.5, 76], b: [140.5, 76], tip: 'asma', kule: 4.2 },
  { name: '15 Temmuz Şehitler Köprüsü', a: [130.5, 116], b: [140.5, 116], tip: 'asma', kule: 4.6 },
  { name: 'Galata Köprüsü', a: [116, 145.5], b: [116, 152.5], tip: 'duz', kule: 0 },
];
export const bridgeReady = (_n: string) => true;
function bridgeGeom(br: BridgeDef) {
  const [ax, ay] = br.a,
    [bx, by] = br.b,
    len = Math.hypot(bx - ax, by - ay),
    ux = (bx - ax) / len,
    uy = (by - ay) / len,
    nx = -uy,
    ny = ux,
    W = 0.56; // tabliyenin yarı genişliği (kare)
  const at = (t: number, side: number, z: number) => proj(ax + ux * t + nx * side * W, ay + uy * t + ny * side * W, z);
  // hangi kenar kameraya yakın: derinliği büyük olan
  const mx = (ax + bx) / 2,
    my = (ay + by) / 2,
    near = depth(mx + nx, my + ny) > depth(mx - nx, my - ny) ? 1 : -1;
  return { len, at, near, mx, my };
}
function line(pts: [number, number][], w: number, col: string) {
  ctx.beginPath();
  pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.stroke();
}
function poly(pts: [number, number][], fill: string) {
  ctx.beginPath();
  pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, S * 0.035);
  ctx.stroke();
}
/** ana halatın yüksekliği (t: tabliye boyunca konum) */
export function cableZ(br: BridgeDef, len: number, t: number) {
  const t1 = len * 0.2,
    t2 = len * 0.8,
    H = br.kule - 0.15;
  if (t <= t1) return 0.25 + (H - 0.25) * (t / t1);
  if (t >= t2) return 0.25 + (H - 0.25) * ((len - t) / (len - t2));
  const u = (t - t1) / (t2 - t1); // ortada sarkar
  return 0.45 + (H - 0.45) * (2 * u - 1) ** 2;
}
/** bir kenarın kulesi, halatı ve askıları (side: ±1) */
function bridgeSide(br: BridgeDef, side: number) {
  const { len, at } = bridgeGeom(br),
    lw = Math.max(1, S * 0.035);
  screen();
  // korkuluk
  line([at(0, side, 0.16), at(len, side, 0.16)], Math.max(1, S * 0.05), INK);
  if (br.tip === 'duz') {
    // fenerler
    for (let t = 0.7; t < len; t += 1.6) {
      const p0 = at(t, side, 0.1),
        p1 = at(t, side, 0.9);
      line([p0, p1], Math.max(1, S * 0.05), INK);
      ctx.fillStyle = '#ffd36b';
      ctx.beginPath();
      ctx.arc(p1[0], p1[1], S * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    return;
  }
  const t1 = len * 0.2,
    t2 = len * 0.8,
    H = br.kule;
  // ana halat
  const cab: [number, number][] = [];
  for (let t = 0; t <= len + 1e-6; t += len / 40) cab.push(at(t, side, cableZ(br, len, t)));
  line(cab, Math.max(1.2, S * 0.06), INK);
  // askılar: dikey (asma) ya da kuleden yelpaze (yss)
  ctx.globalAlpha = 0.8;
  for (let t = 0.35; t < len; t += 0.45) {
    if (Math.abs(t - t1) < 0.2 || Math.abs(t - t2) < 0.2) continue;
    line([at(t, side, 0.16), at(t, side, cableZ(br, len, t))], Math.max(0.8, S * 0.02), INK);
  }
  if (br.tip === 'yss')
    for (const tk of [t1, t2])
      for (let i = 1; i <= 5; i++) {
        const d = i * 0.42;
        for (const sgn of [-1, 1]) {
          const t = tk + sgn * d;
          if (t > 0 && t < len)
            line([at(tk, side, H * (0.55 + i * 0.07)), at(t, side, 0.16)], Math.max(0.8, S * 0.022), INK);
        }
      }
  ctx.globalAlpha = 1;
  // kuleler: iki ayaklı dikdörtgen
  for (const tk of [t1, t2]) {
    const w = 0.13;
    poly([at(tk - w, side, 0), at(tk + w, side, 0), at(tk + w, side, H), at(tk - w, side, H)], pal.pillar);
  }
}
/** kulelerin iki ayağını birleştiren kirişler (yakın kenarla birlikte çizilir) */
function bridgeBeams(br: BridgeDef) {
  if (br.tip === 'duz') return;
  const { len, at } = bridgeGeom(br),
    H = br.kule;
  for (const tk of [len * 0.2, len * 0.8])
    for (const z of [H - 0.25, H * 0.55])
      poly([at(tk, -1, z), at(tk, 1, z), at(tk, 1, z - 0.22), at(tk, -1, z - 0.22)], pal.pillar);
}
/** tabliye: yolun üstünde, zemin katmanında */
function bridgeDeck(br: BridgeDef) {
  const { len, at, near } = bridgeGeom(br);
  screen();
  // yan yüz (kirişin kalınlığı) yakın kenarda
  poly(
    [at(0, near, 0), at(len, near, 0), at(len, near, -0.3), at(0, near, -0.3)],
    br.tip === 'duz' ? '#b9b2a2' : '#c8ccd0',
  );
  poly([at(0, -1, 0), at(len, -1, 0), at(len, 1, 0), at(0, 1, 0)], pal.road);
  // şerit çizgisi
  ctx.setLineDash([S * 0.3, S * 0.3]);
  line([at(0.2, 0, 0.01), at(len - 0.2, 0, 0.01)], Math.max(1, S * 0.04), pal.line);
  ctx.setLineDash([]);
}
function drawBridgeLow(br: BridgeDef) {
  bridgeDeck(br);
  bridgeSide(br, -bridgeGeom(br).near);
}
function drawBridgeHigh(br: BridgeDef) {
  bridgeSide(br, bridgeGeom(br).near);
  bridgeBeams(br);
  screen();
}

/** gece: ana halat boyunca sarı-kırmızı-mavi ışıklar (düz köprüde fenerler parlar); ışık katmanından sonra çizilir */
function bridgeLeds(t: number, night: number, R: number) {
  if (!geceMi(night)) return;
  const n: [number, number][][] = [[], [], []],
    ad = ledAdim(t);
  for (const br of BRIDGES) {
    const { len, at, mx, my } = bridgeGeom(br);
    if (Math.abs(mx - CX) > R + 12 || Math.abs(my - CY) > R + 12) continue;
    for (const side of [-1, 1]) {
      if (br.tip === 'duz') for (let u = 0.7; u < len; u += 1.6) n[0].push(at(u, side, 0.9));
      else {
        for (let i = 1; i < 26; i++) n[(i + ad) % 3].push(at((len * i) / 26, side, cableZ(br, len, (len * i) / 26)));
        // kule tepesinde uçak uyarı lambası
        for (const k of [0.2, 0.8]) n[1].push(at(len * k, side, br.kule + 0.1));
      }
    }
  }
  n.forEach((q, i) => isikNoktalari(q, Math.max(1.5, S * 0.055), LED[i], night));
}
/** gece: ışığı yanan binaların camları. onde: sırayla çizilen bina kutuları; camın önüne geçen bina varsa cam yanmaz */
interface Isikli {
  b: Cell;
  plan: CellPlan;
  sira: number;
}
function drawPencereler(isikli: Isikli[], onde: Box[], night: number) {
  const sari: number[][] = [],
    mavi: number[][] = [];
  for (const { b, plan, sira } of isikli) {
    const { SI, ix, X, plot, kaide, bottom, k } = plan,
      sh = SI.ch - 2,
      fs = Math.min(sh, (plot * K + kaide) / k),
      ust = bottom - fs * k - (sh - fs) * k * SQ_BINA;
    SI.pencere[ix].forEach(([wx, wy, w, h, c]: number[], i: number) => {
      const renk = camRengi(b.x, b.y, i);
      if (!renk) return;
      const x = X - (SI.cw * k) / 2 + wx * k,
        alt = wy >= sh - fs, // tabanda tam ölçek, gövdede basık (drawSquashed ile aynı)
        q = alt ? 1 : SQ_BINA,
        y = alt ? bottom - (sh - wy) * k : ust + wy * k * SQ_BINA;
      if (x < 0 || x > VW || y < 0 || y > VH) return;
      for (let j = sira + 1; j < onde.length; j++) {
        const o = onde[j],
          pay = (o.x1 - o.x0) * 0.16;
        if (x > o.x0 + pay && x < o.x1 - pay && y > o.y0 + (o.y1 - o.y0) * 0.08 && y < o.y1) return;
      }
      (renk === 1 ? sari : mavi).push([x, y, w * k, h * k * q, (c * w * k * q) / 4]);
    });
  }
  camlar(sari, '#ffd65c', night);
  camlar(mavi, '#a5dcff', night);
}

/** binanın arkasında kalan önemli nesnenin siluet işareti (binanın üstüne çizilir) */
interface Key {
  x: number;
  y: number;
  d: number;
  sx: number;
  sy: number;
  col: string;
  car?: number[] | null;
  /** yolcu: siluet yerine yerdeki halka ve pin çizilir */
  pax?: any;
  /** önündeki binayı saydamlaştırır mı */
  fade?: boolean;
}
/* ---- yolcunun neon hattı: figür ayrı tuvale çizilir, rengi neona boyanıp her yöne kaydırılarak
   arkasına basılır; böylece hat figürün kendi biçimini izler. Pahalı olduğu için sonuç yolcu başına
   önbelleğe alınır ve birkaç karede bir yenilenir (el sallama yine akıcı görünür). ---- */
const NEON_STEP = 6, // çizimi (sprite) olmayan figür kaç karede bir yenilenir
  NEON_DIRS = 8,
  NEON_MAX = 80; // önbellekteki en fazla yolcu
let neonOturum = 0,
  neonFrame = 0,
  neonSeq = 0,
  figCv: HTMLCanvasElement | null = null,
  tintCv: HTMLCanvasElement | null = null;
interface NeonEntry {
  cv: HTMLCanvasElement;
  f: number;
  s: number;
  W: number;
  H: number;
}
// anahtar: çizimli yolcuda görünüm (profil + sıra; aynı görünenler tek kaydı paylaşır), çizimsizde yolcunun kendisi
const neonCache = new Map<any, NeonEntry>();
function neonKey(p): string | null {
  const f = p.look.prof && MANIFEST.passengers.map[p.look.prof];
  return f && ready(img(f)) ? p.look.prof + '_' + (p.look.pidx || 0) + (p.look.tourist ? 't' : '') : null;
}
// yalnızca figür (etiketler neona girmez, ayrıca çizilir): kutu dar, kopyalama ucuz
const neonBox = () => ({ w: S * 1.9, h: S * 1.95, up: S * 0.5 });
const sized = (c: HTMLCanvasElement, W: number, H: number) => {
  if (c.width !== W || c.height !== H) {
    c.width = W;
    c.height = H;
  } else c.getContext('2d').clearRect(0, 0, W, H);
  return c.getContext('2d');
};
/** figürü figCv’ye, neon boyalı kopyasını tintCv’ye çizer (ekran konumundan bağımsız) */
function paxFigure(p, t, W: number, H: number) {
  const { w, h, up } = neonBox(),
    s = S / TS;
  if (!figCv) {
    figCv = document.createElement('canvas');
    tintCv = document.createElement('canvas');
  }
  const f = sized(figCv, W, H),
    main = ctx;
  // yolcunun ayak noktası tuvalde (w/2, h − up)
  f.setTransform(DPR * s, 0, 0, DPR * s, DPR * (w / 2 - px(p.x) * s), DPR * (h - up - px(p.y) * s));
  setCtx(f);
  paxOpts.part = 'figure';
  try {
    drawPax(p, t);
  } finally {
    paxOpts.part = 'all';
    setCtx(main);
  }
  const g = sized(tintCv, W, H);
  g.drawImage(figCv, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = NEON;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
}
const neonRad = () => Math.max(1.2, S * 0.035) * DPR; // ince hat
function stamp(g: CanvasRenderingContext2D, W: number, H: number) {
  const r = neonRad();
  for (let i = 0; i < NEON_DIRS; i++) {
    const a = (i / NEON_DIRS) * Math.PI * 2;
    g.drawImage(tintCv, 0, 0, W, H, Math.cos(a) * r, Math.sin(a) * r, W, H);
  }
}
/** yolcunun önbellekteki neon hatlı figürü (gerekirse yeniler) */
function neonEntry(p, t): NeonEntry {
  const { w, h } = neonBox(),
    W = Math.ceil(w * DPR),
    H = Math.ceil(h * DPR);
  const look = neonKey(p),
    key = look || p;
  let e = neonCache.get(key);
  // çizimli figür sabittir: yalnızca ölçek değişince yeniden üretilir (yakınlaşma sürerken eskisi esnetilir)
  if (e && e.s === S && (look || neonFrame - e.f < NEON_STEP)) return e;
  if (e && look && neonFrame - e.f < 12 && Math.abs(S / e.s - 1) < 0.15) return e;
  if (!e) {
    if (neonCache.size >= NEON_MAX) neonCache.delete(neonCache.keys().next().value);
    e = { cv: document.createElement('canvas'), f: 0, s: 0, W, H };
    neonCache.set(key, e);
  }
  // çizimli figür salınımsız kaydedilir, salınım basarken eklenir (blitNeon)
  paxFigure(look ? { ...p, ph: -t * 3 } : p, t, W, H);
  const g = sized(e.cv, W, H);
  stamp(g, W, H);
  g.drawImage(figCv, 0, 0);
  // ilk çizimde yenileme anı yolcuya göre kaydırılır: hepsi aynı karede yenilenip takılma yapmasın
  Object.assign(e, { f: e.s || look ? neonFrame : neonFrame - (neonSeq++ % NEON_STEP), s: S, W, H });
  return e;
}
function blitNeon(p, t: number, c: HTMLCanvasElement, W: number, H: number) {
  const [X, Y0] = proj(p.x, p.y, 0),
    { w, h, up } = neonBox(),
    Y = Y0 + (neonKey(p) ? Math.sin(t * 3 + p.ph) * S * 0.03 : 0);
  screen();
  ctx.drawImage(c, 0, 0, W, H, X - w / 2, Y - h + up, w, h);
}
/** bu karede basılan turist etiketlerinin yerleri: yan yana turistlerde tek etiket yeter */
let turistLab: number[][] = [];
/** bekleyen yolcu: yerdeki halka, neon hatlı figür */
function drawPaxNeon(p, t) {
  upright(p.x, p.y, 0, () => {
    paxOpts.part = 'halo';
    drawPax(p, t);
    paxOpts.part = 'all';
  });
  const e = neonEntry(p, t);
  blitNeon(p, t, e.cv, e.W, e.H);
  if (p.look.tourist) {
    const [X, Y] = proj(p.x, p.y, 0);
    if (turistLab.some(([a, b]) => Math.abs(a - X) < S * 1.9 && Math.abs(b - Y) < S * 0.45)) return;
    turistLab.push([X, Y]);
  }
  upright(p.x, p.y, 0, () => {
    paxOpts.part = 'labels';
    drawPax(p, t);
    paxOpts.part = 'all';
  });
}
/** bina arkasında kalan yolcu: figür çizilmez (çatıda duruyor gibi görünüyordu), durduğu yere neon halka ve küçük pin */
function drawPaxGhost(p, t, pin: boolean) {
  ground(0);
  const pulse = 0.5 + 0.5 * Math.sin(t * 6);
  ctx.beginPath();
  ctx.arc(px(p.x), px(p.y), TS * (0.36 + 0.06 * pulse), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,47,208,0.35)';
  ctx.fill();
  ctx.lineWidth = TS * 0.09;
  ctx.strokeStyle = '#141414';
  ctx.stroke();
  ctx.lineWidth = TS * 0.05;
  ctx.strokeStyle = NEON;
  ctx.stroke();
  if (!pin) return; // öndeki bina zaten saydamlaştı, yolcunun kendisi görünüyor
  // pin: ucu yolcunun durduğu noktada
  const [X, Y] = proj(p.x, p.y, 0),
    r = S * 0.17,
    cy = Y - S * 0.46;
  screen();
  ctx.beginPath();
  ctx.moveTo(X, Y);
  ctx.lineTo(X - r * 0.88, cy + r * 0.48);
  ctx.arc(X, cy, r, Math.PI - 0.5, Math.PI * 2 + 0.5);
  ctx.closePath();
  ctx.fillStyle = NEON;
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, S * 0.035);
  ctx.strokeStyle = '#141414';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X, cy, r * 0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
}
function drawSilhouette(k: Key, t: number) {
  if (k.pax) return drawPaxGhost(k.pax, t, !k.fade);
  const pulse = 0.75 + 0.25 * Math.sin(t * 6);
  ctx.lineJoin = 'round';
  if (k.car) {
    // araç: yere paralel yuvarlak gövde, rengiyle
    ground(0.18);
    const a = Math.atan2(k.car[1], k.car[0]);
    ctx.translate(px(k.x), px(k.y));
    ctx.rotate(a);
    const L = TS * 0.9,
      W = TS * 0.48;
    ctx.globalAlpha = 0.45 * pulse;
    ctx.fillStyle = k.col;
    rr(ctx, -L / 2, -W / 2, L, W, W * 0.35);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = TS * 0.09;
    ctx.strokeStyle = k.col;
    ctx.stroke();
    ctx.lineWidth = TS * 0.03;
    ctx.strokeStyle = '#141414';
    ctx.stroke();
  } else {
    // insan: baş ve gövde
    screen();
    const s = S * 0.36;
    ctx.globalAlpha = 0.55 * pulse;
    ctx.fillStyle = k.col;
    ctx.beginPath();
    ctx.ellipse(k.sx, k.sy - s * 0.75, s * 0.42, s * 0.62, 0, 0, Math.PI * 2);
    ctx.moveTo(k.sx + s * 0.3, k.sy - s * 1.75);
    ctx.arc(k.sx, k.sy - s * 1.75, s * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(2, S * 0.06);
    ctx.strokeStyle = k.col;
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#141414';
    ctx.stroke();
  }
  screen();
}

/* ---- navigasyon (GTA / Crazy Taxi gibi): yolda çizgi, aracın üstünde ok, varışta ışık sütunu ----
   Yol, çizim için ayrı bir genişlik öncelikli aramayla bulunur (oyunun rastgele sayılarına dokunmaz). */
const NAV = '#3cff7a',
  NAV_INK = '#0b5a23';
const navCache: { key: string; path: number[][] }[] = [];
export function routeTo(sx: number, sy: number, gx: number, gy: number): number[][] {
  const goal = '>' + gx + ',' + gy,
    key = sx + ',' + sy + goal;
  const hit = navCache.find((e) => e.key === key);
  if (hit) return hit.path;
  // rotada ilerlerken yeniden arama yok: aynı hedefin yolundan geçilen kareler atılır
  for (const e of navCache) {
    if (!e.key.endsWith(goal)) continue;
    for (let i = 1; i < Math.min(4, e.path.length); i++)
      if (e.path[i][0] === sx && e.path[i][1] === sy) {
        e.path = e.path.slice(i);
        e.key = key;
        return e.path;
      }
  }
  const navPath = findPath(sx, sy, gx, gy);
  navCache.unshift({ key, path: navPath });
  if (navCache.length > 3) navCache.pop();
  return navPath;
}
/** yolda rota çizgisi: mürekkep alt hat + parlak yeşil + akan oklar */
function drawRoute(path: number[][], t: number, col = NAV, ink = NAV_INK) {
  if (path.length < 2) return;
  const P = G.player;
  ground(0.02);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(px(P.x), px(P.y));
  for (let i = 1; i < path.length; i++) ctx.lineTo(px(path[i][0]), px(path[i][1]));
  ctx.strokeStyle = ink;
  ctx.lineWidth = TS * 0.36;
  ctx.stroke();
  ctx.strokeStyle = col;
  ctx.lineWidth = TS * 0.24;
  ctx.stroke();
  // akan şeritler: yön hissi
  ctx.setLineDash([TS * 0.25, TS * 0.55]);
  ctx.lineDashOffset = -t * TS * 2.4;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = TS * 0.1;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
}
/** aracın üstünde büyük ok: rotanın birkaç kare ilerisini gösterir */
function drawNavArrow(path: number[][], t: number, col = NAV) {
  const P = G.player;
  const tgt = path[Math.min(path.length - 1, 3)];
  if (!tgt) return;
  const a = Math.atan2(tgt[1] - P.y, tgt[0] - P.x);
  ground(1.15 + Math.sin(t * 5) * 0.08);
  ctx.translate(px(P.x), px(P.y));
  ctx.rotate(a);
  const L = TS * 1.6,
    W = TS * 1.0;
  ctx.beginPath();
  ctx.moveTo(L * 0.6, 0);
  ctx.lineTo(-L * 0.05, -W * 0.5);
  ctx.lineTo(-L * 0.05, -W * 0.2);
  ctx.lineTo(-L * 0.5, -W * 0.2);
  ctx.lineTo(-L * 0.5, W * 0.2);
  ctx.lineTo(-L * 0.05, W * 0.2);
  ctx.lineTo(-L * 0.05, W * 0.5);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = TS * 0.14;
  ctx.strokeStyle = '#141414';
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.fill();
  ctx.lineWidth = TS * 0.05;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}
/** varış yerinde ekranın tepesine uzanan ışık sütunu ve kalan mesafe (binaların üstünde çizilir) */
function drawDestBeam(dx: number, dy: number, left: number, t: number, col = NAV, ink = NAV_INK) {
  const [X, Y] = proj(dx, dy, 0);
  screen();
  const w = S * 0.55,
    pulse = 0.55 + 0.2 * Math.sin(t * 4);
  ctx.globalAlpha = pulse * 0.55;
  ctx.fillStyle = col;
  ctx.fillRect(X - w / 2, 0, w, Y);
  ctx.globalAlpha = pulse;
  ctx.fillRect(X - w * 0.14, 0, w * 0.28, Y);
  ctx.globalAlpha = 1;
  // yerde halka
  ground(0.01);
  ctx.strokeStyle = ink;
  ctx.lineWidth = TS * 0.16;
  ctx.beginPath();
  ctx.arc(px(dx), px(dy), TS * 0.75, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = col;
  ctx.lineWidth = TS * 0.1;
  ctx.stroke();
  // mesafe etiketi
  screen();
  if (left > 1) {
    const txt = left * 50 >= 1000 ? (left * 0.05).toFixed(1).replace('.', ',') + ' km' : left * 50 + ' m';
    const ly = Math.max(26, Math.min(Y - S * 1.6, VH - 40));
    ctx.font = `400 ${Math.round(S * 0.5)}px "Bangers","Archivo Black",system-ui,sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#141414';
    ctx.strokeText(txt, X, ly);
    ctx.fillStyle = col;
    ctx.fillText(txt, X, ly);
  }
}

/* ---- kare ---- */
export function renderIso(t: number, dt: number) {
  neonFrame++;
  if (G && G.sessionId !== neonOturum) {
    neonOturum = G.sessionId; // yeni oyun: eski yolcuların tuvalleri bırakılır
    neonCache.clear();
  }
  turistLab = [];
  screen();
  ctx.fillStyle = pal.water;
  ctx.fillRect(0, 0, VW, VH);
  // kamera: aracın biraz önüne bakar, yönünü yumuşakça izler; sorgu sahnesinde olaya yaklaşır
  const k = Math.min(1, dt * 7),
    yaw = (isoCfg.aci * Math.PI) / 180,
    head = G && isoCfg.takip ? heading() : 0;
  {
    const want = head + yaw,
      diff = ((want - ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    ang += diff * Math.min(1, dt * 1.8); // yavaş dönüş: ani savrulma olmasın
  }
  let tg = { x: COLS * TS * 0.55, y: ROWS * TS * 0.7 };
  if (G)
    tg = G.focus
      ? { x: px(G.focus.x), y: px(G.focus.y) }
      : { x: px(G.player.x) + Math.sin(head) * TS * 1.2, y: px(G.player.y) - Math.cos(head) * TS * 1.2 };
  {
    const hedef = (G ? G.zoomT : 1) * nitroZoom();
    cam.z += (hedef - cam.z) * k;
    if (Math.abs(hedef - cam.z) < 0.003) cam.z = hedef; // ölçek otursun: yolcu tuvalleri boşuna yenilenmesin
  }
  cam.x += (tg.x - cam.x) * k;
  cam.y += (tg.y - cam.y) * k;
  {
    // ayakta çizilen simge yapılar zemine basılmasın; görseller yüklendikçe harita parçaları yeniden çizilir
    const sig = spriteMode()
      ? landmarks().filter((m) => lmReady(m.name)).length +
        100 * BRIDGES.filter((b) => bridgeReady(b.name)).length +
        FLAT.reduce((a, c, k) => a + (isoSheet(c) ? 10000 << k : 0), 0)
      : -1;
    if (sig !== lmState.sig) {
      lmState.sig = sig;
      painterOpts.skipCat = sig >= 0 ? (c: string) => FLAT.includes(c) && !!isoSheet(c) : null;
      painterOpts.skipLm =
        sig >= 0 ? (n: string) => n !== 'Avrasya Tüneli girişi' && !!(lmReady(n) || bridgeReady(n)) : null;
      buildMap();
    }
  }
  K = isoCfg.egim;
  HZ = Math.sqrt(1 - K * K);
  S = TS * isoCfg.yakin * (1 + (cam.z - 1) * 0.5);
  CX = cam.x / TS - 0.5;
  CY = cam.y / TS - 0.5;
  SN = Math.sin(ang);
  CS = Math.cos(ang);
  setViewAngle(ang);
  ctx.imageSmoothingQuality = 'low';
  // görünen alanı saran çemberin yarıçapı (kare)
  const R = Math.hypot(VW / 2, Math.max(Y0(), VH - Y0()) / K) / S + 2;
  // zemin: üstten harita parçaları
  ground(0);
  if (mapChunks) {
    let built = 0;
    const tb = performance.now();
    const CW = CHT * TS,
      i0 = Math.max(0, Math.floor((CX - R) / CHT)),
      i1 = Math.min(CHX - 1, Math.floor((CX + R) / CHT)),
      j0 = Math.max(0, Math.floor((CY - R) / CHT)),
      j1 = Math.min(CHY - 1, Math.floor((CY + R) / CHT));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        // ekrana değmeyen parçalar atlanır (dönen görünümde çevreleyen karenin yarısından azı görünür)
        const [mx, my] = proj((i + 0.5) * CHT - 0.5, (j + 0.5) * CHT - 0.5, 0),
          rad = CHT * 0.71 * S;
        if (mx < -rad || mx > VW + rad || my < -rad * K || my > VH + rad * K) continue;
        let c = mapChunks[j * CHX + i];
        if (!c && (built === 0 || performance.now() - tb < 6)) {
          c = mapChunk(i, j);
          built++;
        } else if (c) mapChunk(i, j);
        if (c) ctx.drawImage(c, i * CW, j * CW, CW + 0.5, CW + 0.5);
      }
    setChunkCap((i1 - i0 + 3) * (j1 - j0 + 3) + 6);
  }
  // ekrana düşmeyen nesneler çizilmez (üstte yüksek binalar için pay)
  const inView = (x: number, y: number) => {
    const dx = x - CX,
      dy = y - CY,
      sx = VW / 2 + S * (dx * CS + dy * SN),
      sy = Y0() + S * K * (-dx * SN + dy * CS);
    return sx > -S * 2 && sx < VW + S * 2 && sy > -S && sy < VH + S * 4;
  };
  const ft = G ? G.clock : t;
  for (const [x0, span, y, sp, ph] of [
    [131.8, 8.4, 150, 0.22, 0],
    [131.8, 8.4, 96, 0.17, 2],
    [100, 40, 189, 0.12, 1],
    [140, 30, 194, 0.09, 2],
  ])
    drawFerry((x0 + ((Math.sin(ft * sp + ph) + 1) / 2) * span) * TS, y * TS, true, t);
  if (painterOpts.skipLm) {
    for (const m of landmarks()) drawLmPlate(m);
  }
  const L = light();
  const gece = geceMi(L.night) && spriteMode(),
    isikli: Isikli[] = [],
    onde: Box[] = [];
  // sıralı nesneler: [derinlik, çizim]
  const objs: [number, () => void][] = [];
  const pd = G ? depth(G.player.x, G.player.y) : 0,
    psx = G ? proj(G.player.x, G.player.y, 0)[0] : 0;
  // önemli noktalar: oyuncu ve önündeki yol, yolcular, araçlar, varış yeri. Bunları kapatan binalar
  // saydamlaşır, arkada kalanlar binanın üstüne siluetle çizilir
  const keys: Key[] = [];
  // fade: bu nokta önündeki binayı saydamlaştırır (oyuncu, yolu, varış, yakın yolcular);
  // diğerleri (uzak yolcular, öbür araçlar) binayı saydamlaştırmaz, yalnızca siluetle görünür
  const key = (x: number, y: number, col: string, car?: number[] | null, z = 0.25, pax?: any, fade = true) => {
    if (!inView(x, y)) return;
    const [sx, sy] = proj(x, y, z);
    keys.push({ x, y, d: depth(x, y), sx, sy, col, car, pax, fade });
  };
  if (G && spriteMode()) {
    const P = G.player,
      d = P.dir || [0, -1];
    // oyuncu: önündeki bina saydamlaşır; ayrıca sarı siluet çizilmez (sürekli yanıp gereksiz duruyordu)
    key(P.x, P.y, '', d);
    for (let n = 1; n <= 4; n++) key(P.x + d[0] * n, P.y + d[1] * n, '', undefined, 0); // gideceği yol
    if (P.carry) {
      key(P.carry.dx, P.carry.dy, '#2f9e44', undefined, 0);
      // rotanın yakın kısmını kapatan binalar da saydamlaşsın
      const r = routeTo(Math.round(P.x), Math.round(P.y), P.carry.dx, P.carry.dy);
      for (let i = 1; i < Math.min(r.length, 12); i++) key(r[i][0], r[i][1], '', undefined, 0);
    }
    const near = (x: number, y: number) => Math.abs(x - P.x) + Math.abs(y - P.y) < 9;
    for (const p of G.pax)
      if (p.state === 'wait' || p.state === 'talk') key(p.x, p.y, NEON, undefined, 0.25, p, near(p.x, p.y));
    for (const e of G.ents)
      if (!e.isPlayer)
        key(
          e.x,
          e.y,
          e.kind === 'police' ? '#1c7ed6' : e.kind === 'tag' ? '#ff922b' : '#ffc20e',
          e.dir || [1, 0],
          0.25,
          undefined,
          false,
        );
  }
  /** binanın ekran kutusu bir önemli noktayı kapatıyor mu (bina noktadan önde ve kutusu üstünde) */
  const covered: Set<Key> = new Set();
  const occludes = (bd: number, box: Box | null) => {
    if (!box) return false;
    let hit = false;
    for (const k of keys)
      if (
        bd > k.d + 0.25 &&
        k.sx > box.x0 + S * 0.1 &&
        k.sx < box.x1 - S * 0.1 &&
        k.sy > box.y0 &&
        k.sy < box.y1 - S * 0.15
      ) {
        if (k.fade) hit = true;
        if (k.col) covered.add(k);
      }
    return hit;
  };
  {
    const i0 = Math.max(0, Math.floor((CX - R) / CHT)),
      i1 = Math.min(CHX - 1, Math.floor((CX + R) / CHT)),
      j0 = Math.max(0, Math.floor((CY - R) / CHT)),
      j1 = Math.min(CHY - 1, Math.floor((CY + R) / CHT));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const [mx0, my0] = proj((i + 0.5) * CHT - 0.5, (j + 0.5) * CHT - 0.5, 0),
          rad0 = CHT * 0.71 * S;
        if (mx0 < -rad0 || mx0 > VW + rad0 || my0 < -rad0 * K || my0 > VH + rad0 * K + S * 4) continue;
        const c = cellsOf(i, j);
        for (const b of c.cells) {
          if (!cellActive(b)) continue;
          const mx = b.x + b.w / 2,
            my = b.y + b.w / 2;
          if (!inView(mx, my)) continue;
          const d = depth(mx, my);
          // kapatan binalar yarı saydam: çizimli binada ekran kutusuyla, kutu binada aracın önü
          // yerdeki arsalar (bahçe, tezgâh) kimseyi kapatmaz: saydamlaşmaz
          const plan = cellPlan(b),
            box = plan && keys.length && !b.flat ? drawPlan(b, plan, false) : null;
          const hide = b.flat
            ? false
            : box
              ? occludes(d, box)
              : G && d - pd > 0.3 && d - pd < 1.2 + b.h * 2.2 && Math.abs(proj(mx, my, 0)[0] - psx) < S * 0.9;
          objs.push([
            d,
            () => {
              const al = fadeAlpha(b, hide, 0.32, t);
              if (al < 1) screen();
              ctx.globalAlpha = al;
              drawCell(b, L.night, plan);
              ctx.globalAlpha = 1;
              if (gece && box) {
                onde.push(box);
                if (
                  al >= 1 &&
                  isikli.length < ECO.gece.enFazlaBina &&
                  plan.SI.pencere &&
                  plan.SI.pencere[plan.ix] &&
                  binaYanar(b.x, b.y)
                )
                  isikli.push({ b, plan, sira: onde.length - 1 });
              }
            },
          ]);
        }
        for (const tr of c.trees) if (inView(tr.x, tr.y)) objs.push([depth(tr.x, tr.y), () => drawTree(tr)]);
      }
    if (painterOpts.skipLm)
      for (const m of landmarks()) {
        const cx = m.x + m.w / 2 - 0.5,
          cy = m.y + m.h / 2 - 0.5;
        if (Math.abs(cx - CX) < R + 6 && Math.abs(cy - CY) < R + 6 && lmReady(m.name)) {
          const d = depth(cx, cy),
            plan = lmPlan(m),
            hide = occludes(d, plan && plan.box);
          objs.push([
            d,
            () => {
              ctx.globalAlpha = fadeAlpha(m, hide, 0.4, t);
              if (plan) drawLandmark(plan);
              if (gece && plan) onde.push(plan.box);
              ctx.globalAlpha = 1;
            },
          ]);
        }
      }
  }
  if (G) {
    ground(0);
    drawHomeStand();
    const C = G.player.carry,
      route = C ? routeTo(Math.round(G.player.x), Math.round(G.player.y), C.dx, C.dy) : [];
    if (C) drawRoute(route, t);
    else if (nav.mark)
      drawRoute(routeTo(Math.round(G.player.x), Math.round(G.player.y), nav.mark[0], nav.mark[1]), t, MARK, MARK_INK);
    drawWaves(t);
    // köprüler: tabliye ve uzak kenar zeminde; yakın kenar araçların önünde
    for (const br of BRIDGES) {
      const { mx, my } = bridgeGeom(br);
      if (Math.abs(mx - CX) > R + 12 || Math.abs(my - CY) > R + 12) continue;
      drawBridgeLow(br);
      const d = Math.max(depth(br.a[0], br.a[1]), depth(br.b[0], br.b[1])) + 0.3; // köprüdeki bütün araçların önünde
      objs.push([d, () => drawBridgeHigh(br)]);
    }
    ground(0);
    drawJams(t);
    drawSkids();
    drawFarlar(L.night, inView);
    for (const p of G.pax)
      if ((p.state === 'wait' || p.state === 'talk') && inView(p.x, p.y))
        objs.push([depth(p.x, p.y) + 0.05, () => drawPaxNeon(p, t)]);
    for (const q of RADARS)
      if (inView(q[0], q[1])) objs.push([depth(q[0], q[1]), () => upright(q[0], q[1], 0, () => drawRadar(q))]);
    for (const ck of G.checks)
      if (ck.shown > 0 && inView(ck.x, ck.y)) {
        ground(0);
        drawCheckCones(ck);
        const pol = {
          kind: 'police',
          isPlayer: false,
          x: ck.x,
          y: ck.y - 0.12,
          dir: [1, 0],
          carry: null,
          chase: false,
          revealed: 0,
          spr: 'police1',
        };
        objs.push([depth(pol.x, pol.y), () => drawCarIso(pol, t)]);
      }
    for (const e of G.ents) if (!e.isPlayer && inView(e.x, e.y)) objs.push([depth(e.x, e.y), () => drawCarIso(e, t)]);
    objs.push([
      pd,
      () => {
        // fren lambaları aracın arkasında: arka taraf kameradan uzaksa önce çizilir, araç örter
        const P = G.player,
          d = P.dir || [0, -1],
          arkaYakin = depth(P.x - d[0], P.y - d[1]) > depth(P.x, P.y);
        if (G.brake && !arkaYakin) {
          ground(0.2);
          drawBrakeLights();
        }
        ground(0.02);
        drawAracAlti(t, 0.44);
        drawCarIso(P, t);
        // kaput aracın önünde: duman halkaları ekrana dik yükselir
        const kx = P.x + d[0] * 0.42,
          ky = P.y + d[1] * 0.42;
        upright(kx, ky, 0.3, () => drawDuman(t, kx, ky));
        if (G.brake && arkaYakin) {
          ground(0.2);
          drawBrakeLights();
        }
        ground(0.12);
        drawNitro();
      },
    ]);
    for (const c of G.clouds) objs.push([depth(c.x, c.y) + 0.3, () => upright(c.x, c.y, 0.3, () => drawCloud(c, t))]);
  }
  objs.sort((a, b) => a[0] - b[0]);
  for (const o of objs) o[1]();
  ctx.globalAlpha = 1;
  for (const k of covered) drawSilhouette(k, t);
  if (G && G.player.carry && !G.cine) {
    const C = G.player.carry,
      route = routeTo(Math.round(G.player.x), Math.round(G.player.y), C.dx, C.dy);
    drawDestBeam(C.dx, C.dy, route.length - 1, t);
    drawNavArrow(route, t);
    screen();
  }
  if (G && nav.mark && !G.cine) {
    const m = nav.mark,
      route = routeTo(Math.round(G.player.x), Math.round(G.player.y), m[0], m[1]);
    drawDestBeam(m[0], m[1], G.player.carry ? 0 : route.length - 1, t, MARK, MARK_INK);
    if (!G.player.carry) drawNavArrow(route, t, MARK);
    screen();
  }
  if (G) {
    smoothRemotes(dt);
    ground(0.25);
    drawTarama(t, inView);
    drawRemotes(t, inView);
    // oda: bariyer ve halkalar yerde, ad etiketleri aracın üstünde ekrana dik
    drawRoom(t, inView, (vx, vy, fn) => {
      upright(vx, vy, 1.7, fn);
      ground(0.25);
    });
    // ışık: renkleri çarpma ile koyulaştır
    screen();
    if (L.tint) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = L.tint;
      ctx.fillRect(0, 0, VW, VH);
      ctx.restore();
    }
    if (gece) drawPencereler(isikli, onde, L.night);
    bridgeLeds(t, L.night, R);
    drawAmbiyans(t, { p: proj, S, inView });
    if (G.hava && G.hava !== 'acik') drawWeather(G.hava, t, 0, 0, VW, VH);
    if (!G.cine) {
      ground(0.05);
      drawTurnArrow(t);
      screen();
    }
    for (const f of G.fx) upright(f.x, f.y, 0.4, () => drawFx(f));
    screen();
    drawMarks((wx, wy) => proj(wx / TS - 0.5, wy / TS - 0.5, 0));
    drawSpeedLines(t);
    [playerScr.x, playerScr.y] = proj(G.player.x, G.player.y, 0.3);
  }
  screen();
  drawMini();
}

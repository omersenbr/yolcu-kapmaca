/* ================= NAVİGASYON HARİTASI: okunur mini harita + dokununca açılan tam şehir haritası =================
   Mini harita oyuncuyu ortalar, 2.5D kameranın açısıyla döner, yakın çevreyi gösterir.
   Yol sınıfları ayrı çizilir: ara sokak silik, cadde beyaz, otoyol/köprü sarı, tünel kesik çizgi.
   Tam haritada sürükle (kaydır), iki parmak ya da tekerlek (yakınlaştır), dokun (işaret koy / kaldır).
   İşaret yalnızca ekran tarafındadır (oyun mantığına ve rastgele üretece dokunmaz). */
import { $ } from '../core/dom';
import { DLG } from '../sim/content';
import { G } from '../sim/state';
import { COLS, LABELS, LMK, ROWS, TT, district, isRoad } from '../sim/grid';
import { onPlayer } from '../sim/ai';
import { itibarOf } from '../sim/itibar';
import type { Jam } from '../sim/trafik';
import { taranan } from '../sim/yetenek';
import { bus } from '../sim/bus';
import { DPR, mini, mctx } from '../render/view';
import { isoCfg } from '../render/isoView';
import { routeTo } from '../render/iso';

const A = () => DLG.arayuz;
/** kare başına piksel (ön çizim) */
const NS = 6;
const COL = {
  land: '#efe6cf',
  block: '#ddd0b1',
  water: '#63bdea',
  waterInk: '#3b8fc0',
  park: '#a6d784',
  forest: '#82c066',
  air: '#d7d3ca',
  street: '#fbf7ee',
  avenue: '#ffffff',
  avenueInk: '#a99d83',
  hwy: '#ffcc3d',
  hwyInk: '#9a6a12',
  tunnel: '#7c8796',
  me: '#ffc20e',
  meTag: '#5c67e8',
  dest: '#2fbf57',
  destInk: '#0b5a23',
  mark: '#ff4fc8',
  markInk: '#6b0f55',
};
export const MARK = COL.mark,
  MARK_INK = COL.markInk;

/** işaret (oyuncunun koyduğu hedef) */
export const nav: { mark: number[] | null; iade?: boolean } = { mark: null };
let miniSized = false,
  miniDpr = 0;
function sizeMini() {
  const r = mini.getBoundingClientRect();
  if (!r.width) return;
  mini.width = Math.round(r.width * DPR);
  mini.height = Math.round(r.height * DPR);
  miniSized = true;
  miniDpr = DPR;
}
export function navReset() {
  nav.iade = false;
  nav.mark = null;
  miniSized = false;
  closeBigMap();
}

/* ---- ön çizim: tam (sokaklı) ve sade (yalnız cadde ve otoyol) iki tuval ---- */
let fullCv: HTMLCanvasElement | null = null,
  majorCv: HTMLCanvasElement | null = null,
  builtFor: any = null;
const rank = (ch: string) => (ch === 's' ? 0 : ch === 'c' ? 1 : ch === 'T' ? 2 : ch === 'A' || ch === 'K' ? 3 : -1);
function paintBase(withStreets: boolean): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = COLS * NS;
  cv.height = ROWS * NS;
  const c = cv.getContext('2d');
  c.fillStyle = COL.land;
  c.fillRect(0, 0, cv.width, cv.height);
  for (let r = 0; r < ROWS; r++)
    for (let x = 0; x < COLS; x++) {
      const t = TT[r][x];
      const f =
        t === '~' || t === 'q'
          ? COL.water
          : t === 'P'
            ? COL.park
            : t === 'F'
              ? COL.forest
              : t === 'H'
                ? COL.air
                : t === '#' || t === 'L' || (t === 's' && !withStreets)
                  ? COL.block
                  : null;
      if (f) {
        c.fillStyle = f;
        c.fillRect(x * NS, r * NS, NS, NS);
      }
    }
  // kıyı çizgisi
  c.fillStyle = COL.waterInk;
  for (let r = 0; r < ROWS; r++)
    for (let x = 0; x < COLS; x++) {
      const w = TT[r][x] === '~' || TT[r][x] === 'q';
      if (!w) continue;
      const land = (xx: number, yy: number) =>
        xx >= 0 && yy >= 0 && xx < COLS && yy < ROWS && TT[yy][xx] !== '~' && TT[yy][xx] !== 'q' && TT[yy][xx] !== 'K';
      if (land(x, r - 1)) c.fillRect(x * NS, r * NS, NS, 1);
      if (land(x, r + 1)) c.fillRect(x * NS, r * NS + NS - 1, NS, 1);
      if (land(x - 1, r)) c.fillRect(x * NS, r * NS, 1, NS);
      if (land(x + 1, r)) c.fillRect(x * NS + NS - 1, r * NS, 1, NS);
    }
  // yollar: sınıf sınıf, önce kontur sonra dolgu (otoyol en üstte)
  const paths: Path2D[] = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  const has = [false, false, false, false];
  for (let r = 0; r < ROWS; r++)
    for (let x = 0; x < COLS; x++) {
      const a = rank(TT[r][x]);
      if (a < 0) continue;
      const X = (x + 0.5) * NS,
        Y = (r + 0.5) * NS;
      let lone = true;
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ]) {
        const b = x + dx < COLS && r + dy < ROWS && x + dx >= 0 && r + dy >= 0 ? rank(TT[r + dy][x + dx]) : -1;
        if (b < 0) continue;
        lone = false;
        if (dx < 0 || dy < 0) continue;
        const k = Math.min(a, b);
        paths[k].moveTo(X, Y);
        paths[k].lineTo(X + dx * NS, Y + dy * NS);
        has[k] = true;
      }
      if (lone) {
        paths[a].moveTo(X, Y);
        paths[a].lineTo(X + 0.01, Y);
        has[a] = true;
      }
    }
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const W = [0.52, 0.78, 0.6, 0.98];
  for (let k = 0; k < 4; k++) {
    if (!has[k] || (k === 0 && !withStreets)) continue;
    if (k === 2) {
      c.setLineDash([NS * 0.7, NS * 0.5]);
      c.strokeStyle = COL.tunnel;
      c.lineWidth = W[k] * NS;
      c.stroke(paths[k]);
      c.setLineDash([]);
      continue;
    }
    if (k > 0) {
      c.strokeStyle = k === 3 ? COL.hwyInk : COL.avenueInk;
      c.lineWidth = (W[k] + 0.32) * NS;
      c.stroke(paths[k]);
    }
    c.strokeStyle = k === 0 ? COL.street : k === 1 ? COL.avenue : COL.hwy;
    c.lineWidth = W[k] * NS;
    c.stroke(paths[k]);
  }
  return cv;
}
function ensure() {
  if (builtFor === TT && fullCv) return;
  if (!TT) return;
  builtFor = TT;
  fullCv = paintBase(true);
  majorCv = paintBase(false);
}

/** kilit trafik: yolun üstünde kırmızı yoğunluk lekesi (kare = bir karenin ekran pikseli) */
function kilitLeke(c: CanvasRenderingContext2D, to: (x: number, y: number) => number[], kare: number) {
  for (const j of (G.jams || []) as Jam[]) {
    const yol = new Path2D();
    j.kareler.forEach(([x, y], i) => {
      const [X, Y] = to(x, y);
      if (i) yol.lineTo(X, Y);
      else yol.moveTo(X, Y);
    });
    c.lineCap = 'round';
    for (const [en, renk] of [
      [3.4, 'rgba(224,49,49,.22)'],
      [2, 'rgba(224,49,49,.4)'],
      [0.8, '#e03131'],
    ] as [number, string][]) {
      c.lineWidth = Math.max(en * kare, en * 2 * DPR);
      c.strokeStyle = renk;
      c.stroke(yol);
    }
  }
}

/* ---- ortak simgeler ---- */
/** iğne: ucu (x,y)'de */
function pin(c: CanvasRenderingContext2D, x: number, y: number, s: number, fill: string, ink: string) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-s * 0.15, -s * 0.45, -s * 0.62, -s * 0.72, -s * 0.62, -s * 1.12);
  c.arc(0, -s * 1.12, s * 0.62, Math.PI, 0);
  c.bezierCurveTo(s * 0.62, -s * 0.72, s * 0.15, -s * 0.45, 0, 0);
  c.closePath();
  c.lineWidth = Math.max(1.5, s * 0.2);
  c.strokeStyle = ink;
  c.fillStyle = fill;
  c.fill();
  c.stroke();
  c.beginPath();
  c.arc(0, -s * 1.12, s * 0.24, 0, Math.PI * 2);
  c.fillStyle = '#fff';
  c.fill();
  c.restore();
}
/** oyuncu oku: a = ekrandaki yön (radyan, 0 = yukarı) */
function arrow(c: CanvasRenderingContext2D, x: number, y: number, s: number, a: number) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.beginPath();
  c.moveTo(0, -s);
  c.lineTo(s * 0.78, s * 0.8);
  c.lineTo(0, s * 0.38);
  c.lineTo(-s * 0.78, s * 0.8);
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = Math.max(2, s * 0.32);
  c.strokeStyle = '#fff';
  c.stroke();
  c.lineWidth = Math.max(1, s * 0.14);
  c.strokeStyle = '#141414';
  c.stroke();
  c.fillStyle = G.role === 'taxi' ? COL.me : COL.meTag;
  c.fill();
  c.restore();
}
function dot(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, ink = '#141414') {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = Math.max(1, r * 0.35);
  c.strokeStyle = ink;
  c.stroke();
}
const playerHead = () => {
  const d = G.player.dir || [0, -1];
  return Math.atan2(d[0], -d[1]);
};
/** hedefe giden rota: yolcu varsa onun varışı, yoksa işaret */
function target(): { x: number; y: number; mark: boolean } | null {
  const C = G.player.carry;
  if (C) return { x: C.dx, y: C.dy, mark: false };
  if (nav.mark) return { x: nav.mark[0], y: nav.mark[1], mark: true };
  return null;
}
function strokeRoute(c: CanvasRenderingContext2D, r: number[][], toS: (x: number, y: number) => number[], w: number, isMark: boolean) {
  if (r.length < 2) return;
  c.beginPath();
  r.forEach((q, i) => {
    const [X, Y] = toS(q[0], q[1]);
    i ? c.lineTo(X, Y) : c.moveTo(X, Y);
  });
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = isMark ? COL.markInk : COL.destInk;
  c.lineWidth = w + 2.5 * DPR;
  c.stroke();
  c.strokeStyle = isMark ? COL.mark : COL.dest;
  c.lineWidth = w;
  c.stroke();
}

/* ---- işaret: varınca kalkar ---- */
function markTick() {
  // eşya iadesi (sim/mikro.ts): vardıysa ya da süre dolduysa pembe yol kalkar
  if (nav.iade) {
    if (!G || G.iade) return;
    nav.iade = false;
    nav.mark = null;
  }
  const m = nav.mark;
  if (!m || !G || G.over) return;
  if (Math.abs(G.player.x - m[0]) + Math.abs(G.player.y - m[1]) < 1.6) {
    nav.mark = null;
    bus.toast(A().isaretVardi);
  }
}

/* ---- mini harita ---- */
/** görünen yarıçap (kare) */
const MINI_R = 15;
export function drawMiniNav() {
  ensure();
  if (!fullCv || !G) return;
  markTick();
  if (!miniSized || miniDpr !== DPR) sizeMini();
  const w = mini.width,
    h = mini.height,
    c = mctx;
  const cx = w / 2,
    cy = h / 2,
    R = Math.min(w, h) / 2,
    sc = R / MINI_R; // kare başına cihaz pikseli
  const rot = isoCfg.on ? viewAngle() : 0;
  const P = G.player;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, w, h);
  c.save();
  c.beginPath();
  c.arc(cx, cy, R, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = COL.water; // harita dışı deniz
  c.fillRect(0, 0, w, h);
  c.translate(cx, cy);
  c.rotate(-rot);
  c.imageSmoothingEnabled = true;
  const k = sc / NS;
  c.drawImage(fullCv, -(P.x + 0.5) * NS * k, -(P.y + 0.5) * NS * k, fullCv.width * k, fullCv.height * k);
  const toS = (x: number, y: number) => [(x - P.x) * sc, (y - P.y) * sc];
  // olay halkaları (telsiz istihbaratı)
  if (G.intelT > 0)
    for (const W of [G.wave, G.nextWave])
      if (W) {
        const [X, Y] = toS(W.x, W.y);
        c.setLineDash(W === G.nextWave ? [4 * DPR, 3 * DPR] : []);
        c.strokeStyle = '#e8590c';
        c.lineWidth = 2.2 * DPR;
        c.beginPath();
        c.arc(X, Y, 2.6 * sc, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);
      }
  if (G.home) {
    const [X, Y] = toS(G.home.x, G.home.y);
    c.strokeStyle = '#2f9e44';
    c.lineWidth = 2 * DPR;
    c.setLineDash([3 * DPR, 2 * DPR]);
    c.beginPath();
    c.arc(X, Y, 3.6 * sc, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
  // kilit trafik lekeleri
  kilitLeke(c, toS, sc);
  const T = target();
  if (T) strokeRoute(c, routeTo(Math.round(P.x), Math.round(P.y), T.x, T.y), toS, Math.max(2.5 * DPR, sc * 0.55), T.mark);
  // bekleyen yolcular (yakındakiler), turistler
  for (const p of G.pax)
    if (p.state === 'wait' && Math.abs(p.x - P.x) + Math.abs(p.y - P.y) < MINI_R * 1.5) {
      const [X, Y] = toS(p.x, p.y);
      if (p.mudavim) mudavimYildiz(c, X, Y, 5.5 * DPR);
      else if (p.look.tourist) dot(c, X, Y, 2.6 * DPR, '#ffd43b');
      else dot(c, X, Y, 1.7 * DPR, '#ffc20e', '#6b4e00');
    }
  for (const e of G.ents) {
    if (e.isPlayer) continue;
    const ch = onPlayer(e),
      tg = e.kind === 'tag' && (e.revealed > 0 || G.assist === e),
      tr = taranan(e);
    if (!ch && !tg && !tr) continue;
    const [X, Y] = toS(e.x, e.y);
    dot(c, X, Y, 2.8 * DPR, ch ? (e.kind === 'police' ? '#1c7ed6' : '#e03131') : tr ? '#4ff0ff' : '#ff922b');
  }
  c.restore();
  // hedef ve işaret: görünmüyorsa kenara yapışır
  const edge = (x: number, y: number, fill: string, ink: string) => {
    let X = (x - P.x) * sc,
      Y = (y - P.y) * sc;
    const cs = Math.cos(-rot),
      sn = Math.sin(-rot);
    [X, Y] = [X * cs - Y * sn, X * sn + Y * cs];
    const d = Math.hypot(X, Y),
      lim = R - 9 * DPR;
    if (d > lim) {
      X = (X / d) * lim;
      Y = (Y / d) * lim;
      dot(c, cx + X, cy + Y, 5 * DPR, fill, ink);
    } else pin(c, cx + X, cy + Y + 1, 7 * DPR, fill, ink);
  };
  if (nav.mark) edge(nav.mark[0], nav.mark[1], COL.mark, COL.markInk);
  if (P.carry) edge(P.carry.dx, P.carry.dy, COL.dest, COL.destInk);
  arrow(c, cx, cy, 6.5 * DPR, playerHead() - rot);
  // kuzey işareti
  {
    const a = -rot,
      X = cx + Math.sin(a) * (R - 8 * DPR),
      Y = cy - Math.cos(a) * (R - 8 * DPR);
    dot(c, X, Y, 6.5 * DPR, '#141414', '#fff');
    c.fillStyle = '#fff';
    c.font = `400 ${Math.round(9 * DPR)}px Bangers,"Archivo Black",system-ui,sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(A().kuzey, X, Y + 0.5 * DPR);
  }
  // çerçeve
  c.beginPath();
  c.arc(cx, cy, R - 1.5 * DPR, 0, Math.PI * 2);
  c.lineWidth = 3 * DPR;
  c.strokeStyle = '#141414';
  c.stroke();
}
/** 2.5D kamera açısı (iso.ts her karede yazar) */
let isoAng = 0;
export function setViewAngle(a: number) {
  isoAng = a;
}
const viewAngle = () => isoAng;

/* ---- tam harita ---- */
let open = false,
  pausedByMe = false;
const V = { x: 0, y: 0, z: 3 }; // görünüm merkezi (kare) ve kare başına CSS pikseli
let mcv: HTMLCanvasElement, mc: CanvasRenderingContext2D;
const fitZ = () => {
  const r = mcv.getBoundingClientRect();
  return Math.min(r.width / COLS, r.height / ROWS);
};
function clampV() {
  const r = mcv.getBoundingClientRect(),
    fz = fitZ();
  V.z = Math.max(fz, Math.min(22, V.z));
  const hw = r.width / 2 / V.z,
    hh = r.height / 2 / V.z;
  V.x = COLS / 2 <= hw ? COLS / 2 : Math.max(hw, Math.min(COLS - hw, V.x));
  V.y = ROWS / 2 <= hh ? ROWS / 2 : Math.max(hh, Math.min(ROWS - hh, V.y));
}
export function openBigMap() {
  if (!G || G.over || open) return;
  ensure();
  open = true;
  pausedByMe = !G.paused;
  G.paused = true;
  const a = A();
  $('mapTitle').textContent = a.haritaBaslik;
  $('mapHint').textContent = a.haritaNot + (G.career ? DLG.itibar.haritaNot : '');
  $('mapClear').textContent = a.isaretKaldir;
  $('mapMe').textContent = a.beniBul;
  $('mapOv').hidden = false;
  sizeMap();
  V.x = G.player.x + 0.5;
  V.y = G.player.y + 0.5;
  V.z = Math.max(fitZ() * 2.2, 4);
  clampV();
  paintMap();
}
export function closeBigMap() {
  if (!open) return;
  open = false;
  $('mapOv').hidden = true;
  if (G && pausedByMe && !G.busy && $('comic').hidden && $('pauseOv').hidden) G.paused = false;
  pausedByMe = false;
}
function sizeMap() {
  const r = mcv.getBoundingClientRect();
  mcv.width = Math.round(r.width * DPR);
  mcv.height = Math.round(r.height * DPR);
}
const toScr = (x: number, y: number) => {
  const r = mcv.getBoundingClientRect();
  return [(r.width / 2 + (x - V.x) * V.z) * DPR, (r.height / 2 + (y - V.y) * V.z) * DPR];
};
/** kariyer: bekleyen müdavim (kendi semtinde, haritada yıldız) */
function mudavimYildiz(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5,
      k = i % 2 ? r * 0.48 : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
  c.lineJoin = 'round';
  c.fillStyle = '#ff4fa0';
  c.strokeStyle = '#141414';
  c.lineWidth = Math.max(1.5, r * 0.28);
  c.stroke();
  c.fill();
}
function paintMap() {
  if (!open || !G || !fullCv) return;
  const c = mc,
    w = mcv.width,
    h = mcv.height;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = COL.water;
  c.fillRect(0, 0, w, h);
  const src = V.z < 3.2 ? majorCv : fullCv; // uzaktan ara sokaklar gizlenir
  const [ox, oy] = toScr(0, 0),
    k = (V.z * DPR) / NS;
  c.imageSmoothingEnabled = true;
  c.drawImage(src, ox, oy, src.width * k, src.height * k);
  const P = G.player,
    zs = V.z * DPR;
  if (G.home) {
    const [X, Y] = toScr(G.home.x + 0.5, G.home.y + 0.5);
    c.strokeStyle = '#2f9e44';
    c.lineWidth = 2.5 * DPR;
    c.setLineDash([4 * DPR, 3 * DPR]);
    c.beginPath();
    c.arc(X, Y, Math.max(6 * DPR, 3.6 * zs), 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
  if (G.intelT > 0)
    for (const W of [G.wave, G.nextWave])
      if (W) {
        const [X, Y] = toScr(W.x + 0.5, W.y + 0.5);
        c.strokeStyle = '#e8590c';
        c.lineWidth = 2.5 * DPR;
        c.beginPath();
        c.arc(X, Y, Math.max(7 * DPR, 2.6 * zs), 0, Math.PI * 2);
        c.stroke();
      }
  kilitLeke(c, (x, y) => toScr(x + 0.5, y + 0.5), Math.max(zs, 2.4 * DPR));
  const T = target();
  if (T)
    strokeRoute(
      c,
      routeTo(Math.round(P.x), Math.round(P.y), T.x, T.y),
      (x, y) => toScr(x + 0.5, y + 0.5),
      Math.max(3 * DPR, zs * 0.5),
      T.mark,
    );
  // semt adları (üst üste binmesin) ve yakından simge yerleri
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const boxes: number[][] = [];
  const label = (txt: string, x: number, y: number, size: number, col: string) => {
    c.font = `400 ${Math.round(size * DPR)}px Bangers,"Archivo Black",system-ui,sans-serif`;
    const tw = c.measureText(txt).width,
      th = size * DPR;
    const b = [x - tw / 2 - 3, y - th / 2, x + tw / 2 + 3, y + th / 2];
    if (b[2] < 0 || b[0] > w || b[3] < 0 || b[1] > h) return 0;
    for (const o of boxes) if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) return 0;
    boxes.push(b);
    c.lineWidth = 3.2 * DPR;
    c.strokeStyle = 'rgba(255,255,255,.95)';
    c.strokeText(txt, x, y);
    c.fillStyle = col;
    c.fillText(txt, x, y);
    return tw;
  };
  for (const [n, x, y] of LABELS) {
    const [X, Y] = toScr(x, y);
    const boy = V.z < 3 ? 12 : 15,
      it = itibarOf(String(n)),
      g = label(String(n).toLocaleUpperCase('tr'), X, Y, boy, '#3a3226');
    // kariyer: semt itibarı noktası (yeşil sevildi, kırmızı küstü; ne kadar güçlüyse o kadar büyük)
    if (g && it)
      dot(c, X + g / 2 + 7 * DPR, Y, (2.6 + Math.abs(it) / 40) * DPR, it > 0 ? '#2fbf57' : '#e03131', '#141414');
  }
  if (V.z >= 5)
    for (const n in LMK) {
      const [X, Y] = toScr(LMK[n][0] + 0.5, LMK[n][1] + 0.5);
      dot(c, X, Y, 3 * DPR, '#7a5cff', '#141414');
      label(n, X, Y + 11 * DPR, 11, '#4b3aa8');
    }
  for (const p of G.pax)
    if (p.mudavim && p.state === 'wait') {
      const [X, Y] = toScr(p.x + 0.5, p.y + 0.5);
      mudavimYildiz(c, X, Y, 8 * DPR);
      label(p.look.name, X, Y + 14 * DPR, 13, '#b3155f');
    }
  if (nav.mark) {
    const [X, Y] = toScr(nav.mark[0] + 0.5, nav.mark[1] + 0.5);
    pin(c, X, Y, 12 * DPR, COL.mark, COL.markInk);
  }
  if (P.carry) {
    const [X, Y] = toScr(P.carry.dx + 0.5, P.carry.dy + 0.5);
    pin(c, X, Y, 12 * DPR, COL.dest, COL.destInk);
  }
  const [X, Y] = toScr(P.x + 0.5, P.y + 0.5);
  arrow(c, X, Y, 10 * DPR, playerHead());
}
/** dokunulan yere en yakın yol karesine işaret koy; işaretin üstüne dokunulursa kaldır */
function tapAt(clientX: number, clientY: number) {
  const r = mcv.getBoundingClientRect();
  const x = V.x + (clientX - r.left - r.width / 2) / V.z - 0.5,
    y = V.y + (clientY - r.top - r.height / 2) / V.z - 0.5;
  const tol = Math.max(1.5, 14 / V.z);
  if (nav.mark && Math.hypot(nav.mark[0] - x, nav.mark[1] - y) < tol) {
    nav.mark = null;
    paintMap();
    return;
  }
  const cx = Math.round(x),
    cy = Math.round(y);
  let best: number[] | null = null,
    bd = 1e9;
  const rad = Math.max(3, Math.ceil(18 / V.z));
  for (let dy = -rad; dy <= rad; dy++)
    for (let dx = -rad; dx <= rad; dx++) {
      const qx = cx + dx,
        qy = cy + dy;
      if (!isRoad(qx, qy)) continue;
      const d = Math.hypot(qx - x, qy - y);
      if (d < bd) {
        bd = d;
        best = [qx, qy];
      }
    }
  if (!best) return;
  nav.mark = best;
  bus.toast(A().isaretKondu.replace('{semt}', district(best[0], best[1])));
  paintMap();
}
export function initNavMap() {
  mcv = $('mapCv') as HTMLCanvasElement;
  mc = mcv.getContext('2d');
  mini.title = A().haritaIpucu;
  mini.addEventListener('pointerdown', (e) => e.stopPropagation());
  mini.addEventListener('click', (e) => {
    e.stopPropagation();
    openBigMap();
  });
  $('mapX').addEventListener('click', closeBigMap);
  $('mapOv').addEventListener('click', (e) => {
    if (e.target === $('mapOv')) closeBigMap();
  });
  $('mapClear').addEventListener('click', () => {
    nav.mark = null;
    paintMap();
  });
  $('mapMe').addEventListener('click', () => {
    V.x = G.player.x + 0.5;
    V.y = G.player.y + 0.5;
    V.z = Math.max(V.z, 6);
    clampV();
    paintMap();
  });
  const zoomBy = (f: number, sx?: number, sy?: number) => {
    const r = mcv.getBoundingClientRect();
    const px = sx === undefined ? r.width / 2 : sx - r.left,
      py = sy === undefined ? r.height / 2 : sy - r.top;
    const wx = V.x + (px - r.width / 2) / V.z,
      wy = V.y + (py - r.height / 2) / V.z;
    V.z *= f;
    clampV();
    V.x = wx - (px - r.width / 2) / V.z;
    V.y = wy - (py - r.height / 2) / V.z;
    clampV();
    paintMap();
  };
  $('mapIn').addEventListener('click', () => zoomBy(1.6));
  $('mapOut').addEventListener('click', () => zoomBy(1 / 1.6));
  mcv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
    },
    { passive: false },
  );
  // sürükle / iki parmak / dokun
  const pts = new Map<number, { x: number; y: number }>();
  let moved = 0,
    pinch0 = 0;
  mcv.addEventListener('pointerdown', (e) => {
    try {
      mcv.setPointerCapture(e.pointerId);
    } catch (_) {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) moved = 0;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
      moved = 99;
    }
  });
  mcv.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    if (pts.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      V.x -= dx / V.z;
      V.y -= dy / V.z;
      clampV();
      p.x = e.clientX;
      p.y = e.clientY;
      paintMap();
    } else if (pts.size === 2) {
      p.x = e.clientX;
      p.y = e.clientY;
      const [a, b] = [...pts.values()],
        d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0 > 0 && d > 0) zoomBy(d / pinch0, (a.x + b.x) / 2, (a.y + b.y) / 2);
      pinch0 = d;
    }
  });
  const up = (e: PointerEvent) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size === 0 && moved < 8 && e.type === 'pointerup') tapAt(e.clientX, e.clientY);
    if (pts.size < 2) pinch0 = 0;
  };
  mcv.addEventListener('pointerup', up);
  mcv.addEventListener('pointercancel', up);
  window.addEventListener('resize', () => {
    miniSized = false;
    if (!open) return;
    sizeMap();
    clampV();
    paintMap();
  });
  window.addEventListener('keydown', (e) => {
    if (open && (e.key === 'Escape' || e.key.toLowerCase() === 'm')) {
      e.preventDefault();
      closeBigMap();
    } else if (!open && e.key.toLowerCase() === 'm' && G && !G.over && !G.paused && $('comic').hidden) openBigMap();
  });
}
export const bigMapOpen = () => open;

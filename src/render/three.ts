/* ================= 3D GÖRÜNÜM (DENEME): Three.js ile karikatür diorama =================
   Profil → Görünüm → “3D (Deneme)”. Oyun mantığına dokunmaz: G’yi okur, çizer. Dünya: 1 kare = 1 birim,
   X = sütun, Z = satır, araçlardaki gibi kare ortası tam sayı (zemin parçaları bu yüzden −0,5 kayık).
   Zemin, üstten görünümün harita parçalarıdır (painter.ts → mapChunk); evler collectSprites’ın yerleşimidir.
   Yazılar, balonlar ve ekran işaretleri üstteki saydam 2D tuvale (cv3dust) var olan çizim koduyla basılır.
   Yere yapışan işaretler (kilit trafik, dalga halkası, dönüş oku…) “yer çıkartması” dokusuna çizilir.
   Bu dosya yalnız 3D seçilince indirilir (main.ts → import()). */
import * as T from 'three';
import { img, ready } from '../core/assets';
import { ECO, MANIFEST } from '../sim/content';
import { COLS, LMK, MAP, RADARS, ROWS, isTunnel, tch } from '../sim/grid';
import { G, ORN } from '../sim/state';
import { hsh } from '../sim/util';
import { onPlayer } from '../sim/ai';
import { remotes, smoothRemotes } from '../net/mp';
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
} from '../map/painter';
import { MARK, MARK_INK, drawMiniNav, nav, setViewAngle } from '../ui/navmap';
import { drawAlarm, drawCarryBadge, drawOrn, pickCarSpr } from './cars';
import { drawPax, drawPin, drawPinHalka, paxOpts, yolcuBoy } from './people';
import { drawBadge, drawRoom } from './remotes';
import { kirli } from '../sim/bakim';
import { drawAracAlti, drawDuman, drawJams, drawTarama, gizliAlfa } from './yolfx';
import { drawSkids, drawSpeedLines, drawTurnArrow, izSayisi, nitroZoom, turnHint } from './surusfx';
import { akisBasla, akisBitir, frenIsigi, yay, yaylanma } from './akis';
import { LED, drawAmbiyans, ledAdim, martiYerleri } from './gece';
import { BRIDGES, INSET, cableZ, routeTo } from './iso';
import { drawCloud, drawFx, drawHomeStand, drawMarks, drawWaves, drawWeather, light } from './render';
import { isoCfg, lmState } from './isoView';
import { DPR, TS, VH, VW, cam, ctx, playerScr, px, setCtx } from './view';
import { Kume, type Parca, U, dokusu, keskin, okunanSil, resimBirak } from './uc/malzeme';
import { duba, kanat, kopru, lamba, marti, ok, radar, tunel, vapur, yssBacak } from './uc/modeller';
import { BAK_S, dizinle } from './uc/hacim';
import { Isiklar, evIsik, isikRengi } from './uc/isik';
import { type Insan, insanModel, insanResim } from './uc/insan';
import {
  type Model,
  aracModel,
  aracVar,
  cesit,
  evModel,
  evPlan,
  hazirMi,
  lambaYeri,
  simgeModel,
  simgePlan,
  simgeVar,
} from './uc/resim';
import { modelVar, modelYukle } from './uc/glb';

const C = () => ECO.uc;
const NAV = '#3cff7a',
  NAV_INK = '#0b5a23';
const Y = { golge: 0.04, cikartma: 0.046, rota: 0.05 };

/* ---- tuvaller ---- */
let kurulu = false,
  cv3: HTMLCanvasElement,
  ust: HTMLCanvasElement,
  uctx: CanvasRenderingContext2D,
  R: T.WebGLRenderer,
  sahne: T.Scene,
  kam: T.OrthographicCamera,
  gunes: T.DirectionalLight,
  gok: T.HemisphereLight;
/** panel arka planı ve sayfa çevirme bu iki katmanı yakalar */
export const katmanlar = (): HTMLCanvasElement[] => [cv3, ust];
let bozuk = false;
export const calisiyor = () => kurulu && !bozuk;

/* ---- kamera durumu ---- */
/** sabit kamera: çizimlerin açısı */
const ang = (isoCfg.aci * Math.PI) / 180,
  egim = Math.asin(BAK_S);
let S = 40,
  CX = 0,
  CZ = 0,
  olcek = 0, // WebGL piksel oranı (yavaş telefonda kendiliğinden düşer)
  boyut = '';
const fr = new T.Frustum(),
  PV = new T.Matrix4(),
  v3 = new T.Vector3(),
  m4 = new T.Matrix4(),
  m5 = new T.Matrix4(),
  m6 = new T.Matrix4(),
  q4 = new T.Quaternion(),
  s3 = new T.Vector3(),
  YON = new T.Vector3(0, 1, 0);
const kamYon = { x: 0, z: 1 }; // yerde kameraya doğru

/** kare koordinatı + yükseklik → ekran (CSS pikseli) ve o noktadaki ölçek */
function proj(x: number, y: number, z: number): [number, number] {
  v3.set(x, z, y).applyMatrix4(PV);
  return [((v3.x + 1) / 2) * VW, ((1 - v3.y) / 2) * VH];
}
function olcekAt(x: number, y: number, z: number) {
  return S;
}
const inView = (x: number, y: number) => {
  const [a, b] = proj(x, y, 0.3);
  return a > -S * 1.5 && a < VW + S * 1.5 && b > -S && b < VH + S * 2.5;
};
/** üst tuvale ekrana dik çizim: üstten çizim kodu (px, TS) o noktada olduğu gibi çalışır */
function dik(x: number, y: number, z: number, fn: () => void) {
  const [a, b] = proj(x, y, z),
    s = olcekAt(x, y, z) / TS;
  ctx.setTransform(DPR * s, 0, 0, DPR * s, DPR * (a - px(x) * s), DPR * (b - px(y) * s));
  fn();
}
const ekran = () => ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

/* ---- modeller: ilk gerektiğinde kurulur; .glb gelince yerine geçer ---- */
/** golge: gölgesi çizimin biçiminde olan modeller (ağaç) */
const kumeler = new Map<string, { dolu: Kume; saydam: Kume; golge: Kume; bos: boolean }>();
const golgeP = (p: Parca[] | null): Parca[] =>
  (p || []).flatMap((q) => (q.golge ? [{ geo: q.golgeGeo || q.geo, mal: q.golge }] : []));
const parcalar = new Map<string, Parca[]>();
const KODLA = { lamba, vapur, radar, duba, ok, tunel, marti, kanat };
/** görseli henüz inmeyen model null döner, sonraki karelerde yeniden denenir */
function modelKur(ad: string): Parca[] | null {
  const [tur, no, gor] = ad.split(':');
  if (cesit(tur)) return evModel(tur, +no);
  if (tur === 'arac') return aracModel(no, gor[0] === 'a', gor[1] === 'y');
  if (tur === 'simge') {
    const y = simgeler().find((q) => q.ad === no)!;
    return simgeModel(no, y.w, y.h);
  }
  if (tur === 'kopru') return [{ geo: kopru(BRIDGES[+no], (len, t) => cableZ(BRIDGES[+no], len, t)).bitir() }];
  const g = KODLA[tur as keyof typeof KODLA]().bitir();
  if (no === 'sol') {
    // aynalı matriste yüzler ters döner: üçgenlerin sırası önceden çevrilir
    for (const a of Object.values(g.attributes) as T.BufferAttribute[]) {
      const d = a.array as Float32Array,
        n = a.itemSize;
      for (let i = 0; i < d.length; i += 3 * n)
        for (let q = 0; q < n; q++) [d[i + n + q], d[i + 2 * n + q]] = [d[i + 2 * n + q], d[i + n + q]];
    }
  }
  return [{ geo: g }];
}
let eksik = false; // görseli beklenen model var
/** küçük çizimle kurulmuş, büyüğü inmekte olan modeller */
const buyukBekle = new Map<string, HTMLImageElement[]>();
function buyukleriTak() {
  for (const [ad, b] of buyukBekle) {
    if (!butce()) return;
    if (!b.every(hazirMi)) continue;
    buyukBekle.delete(ad);
    const k = kumeler.get(ad),
      p = sureli(() => modelKur(ad));
    if (!k || !p) continue;
    for (const q of p) q.geo = dizinle(q.geo);
    const eski = parcalar.get(ad) as Model | undefined;
    parcalar.set(ad, p);
    dokuSirala(p);
    k.dolu.degistir(p);
    k.saydam.degistir(p);
    k.golge.degistir(golgeP(p));
    eksik = true; // yerleşim yeniden dizilsin
    // küçük sayfayı bekleyen başka model kalmadıysa ekran kartından silinir
    const kucuk = eski?.kucuk;
    if (kucuk && ![...buyukBekle.keys()].some((q) => (parcalar.get(q) as Model)?.kucuk === kucuk)) resimBirak(kucuk);
  }
}
/* ---- kare bütçesi: model kurma ve doku yükleme karelere yayılır, yeni semte girince oyun takılmaz ---- */
let harcanan = 0; // bu karede model kurmaya giden ms; yavaş cihazda da her karede en az bir model kurulur
const BUTCE = 4;
const butce = () => harcanan < (kareNo < 150 ? BUTCE * 4 : BUTCE); // oyun açılırken şehir çabuk dolsun
function sureli<X>(f: () => X): X {
  const b = performance.now(),
    r = f();
  harcanan += performance.now() - b;
  return r;
}
/** yüklenecek dokular: karede en çok bir tane */
const dokuSira: T.Texture[] = [];
function dokuSirala(p: Parca[]) {
  for (const q of p) {
    const tx = dokusu(q.mal);
    if (tx && tx.source.data && !dokuSira.includes(tx)) dokuSira.push(tx);
  }
}
let isinma: string[] | null = null;
/** araçlar ve evler oyunun başında, simge yapılar yaklaşırken, boş kalan sürede hazırlanır */
function isit() {
  if (!isinma) {
    isinma = [];
    for (const ad of Object.keys(MANIFEST.cars_iso.araclar))
      for (const g of ['od', 'oy', 'ad', 'ay']) isinma.push(`arac:${ad}:${g}`);
    for (const tur of ['kiremit', 'apartman', 'agac', 'mahalle', 'bahce', 'blok', 'yali', 'sokak'])
      for (let i = 0; i < cesit(tur); i++) isinma.push(`${tur}:${i}`);
  }
  if (kareNo % 30 === 0)
    for (const q of simgeler()) {
      const ad = 'simge:' + q.ad;
      if (!kumeler.has(ad) && Math.abs(q.x - CX) < 34 && Math.abs(q.z - CZ) < 34) isinma.unshift(ad);
    }
  let n = isinma.length;
  while (n-- > 0 && butce()) {
    const ad = isinma.shift()!,
      k = kumeOf(ad);
    if (k.bos) isinma.push(ad); // görseli iniyor
    if (!isinma.length) okunanSil();
  }
  let tx = dokuSira.shift();
  while (tx && !tx.source.data) tx = dokuSira.shift(); // bu arada yüklenmiş ya da bırakılmış
  if (tx) R.initTexture(tx);
}
function kumeOf(ad: string) {
  let k = kumeler.get(ad);
  if (!k || (k.bos && butce())) {
    const p = parcalar.get(ad) || (butce() ? sureli(() => modelKur(ad)) : null);
    if (p) {
      for (const q of p) q.geo = dizinle(q.geo);
      parcalar.set(ad, p);
      dokuSirala(p);
      const b = (p as Model).bekle;
      if (b) buyukBekle.set(ad, b);
    } else eksik = true;
    if (!k) {
      k = {
        dolu: new Kume(sahne, p || [], false, 5),
        saydam: new Kume(sahne, p || [], true, ad.startsWith('arac') ? 6 : 8),
        golge: new Kume(sahne, golgeP(p), false, 1),
        bos: !p,
      };
      kumeler.set(ad, k);
    } else if (p) {
      k.dolu.degistir(p);
      k.saydam.degistir(p);
      k.golge.degistir(golgeP(p));
      k.bos = false;
    }
  }
  return k;
}
/** assets/models/ içinde dosyası olan modeller: arka planda yüklenir, hazır olunca kodla kurulanın yerine geçer */
function modelleriYukle() {
  const degistir = (adlar: string[]) => (p: Parca[] | null) => {
    if (!p) return;
    for (const ad of adlar) {
      parcalar.set(ad, p);
      const k = kumeler.get(ad);
      if (k) {
        k.dolu.degistir(p);
        k.saydam.degistir(p);
        k.golge.degistir(golgeP(p));
        k.bos = false;
      }
    }
    yerlesimSig = '';
  };
  for (const kat of ['apartman', 'kiremit'])
    if (modelVar(kat + '_1'))
      void modelYukle(kat + '_1', 0.92, 0.014).then(
        degistir(Array.from({ length: cesit(kat) }, (_, i) => `${kat}:${i}`)),
      );
  if (modelVar('taxi1'))
    void modelYukle('taxi1', 1.12, 0.026).then((p) => {
      if (!p) return;
      glbTaksi = true; // tek model her yöne döner: dört görünüm gerekmez
      degistir(['arac:taxi1:', 'arac:taxi2:', 'arac:taxi3:'])(p);
    });
  if (modelVar('kiz_kulesi')) void modelYukle('kiz_kulesi', 3.4, 0.03).then(degistir(['simge:Kız Kulesi']));
}

let glbTaksi = false;

/* ---- düz işaret kümeleri (yerde): gölge, far, halka ---- */
let golgeSabit: Kume, golgeOynak: Kume, isiklar: Isiklar, halkalar: Kume, haleler: Kume, turistHalka: Kume;
function duzGeo(nokta: number[][], yuz: number[][]): T.BufferGeometry {
  const g = new T.BufferGeometry();
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      yuz.flatMap((f) => f.flatMap((i) => nokta[i])),
      3,
    ),
  );
  return g;
}
const duzMal = (o: T.MeshBasicMaterialParameters) =>
  new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, ...o });
function isaretleriKur() {
  // kutunun yere düşen gölgesi: taban + ışığın tersine kaymış tepe → altıgen (y = 1 köşeleri matrisin 2. sütunuyla kayar)
  const g = [
      [-0.5, 0, -0.5],
      [0.5, 0, -0.5],
      [0.5, 1, -0.5],
      [0.5, 1, 0.5],
      [-0.5, 1, 0.5],
      [-0.5, 0, 0.5],
    ],
    golge = duzGeo(g, [
      [0, 1, 2],
      [0, 2, 3],
      [0, 3, 4],
      [0, 4, 5],
    ]),
    // şablon tamponu: üst üste binen gölgeler bir kez koyulaşsın
    mal = duzMal({
      color: '#1a2036',
      opacity: 0.3,
      stencilWrite: true,
      stencilRef: 0,
      stencilFunc: T.EqualStencilFunc,
      stencilZPass: T.IncrementStencilOp,
    });
  golgeSabit = new Kume(sahne, [{ geo: golge, mal }], false, 1);
  golgeOynak = new Kume(sahne, [{ geo: golge, mal }], false, 2);
  isiklar = new Isiklar(sahne, 9);
  const yat = (q: T.BufferGeometry) => q.rotateX(-Math.PI / 2);
  halkalar = new Kume(sahne, [{ geo: yat(new T.RingGeometry(0.62, 0.72, 36)), mal: duzMal({}) }], false, 5);
  haleler = new Kume(sahne, [{ geo: yat(new T.CircleGeometry(0.5, 24)), mal: duzMal({ opacity: 0.45 }) }], false, 5);
  // turist: kesik kesik dönen altın halka
  const d = Array.from({ length: 9 }, (_, i) =>
      yat(new T.RingGeometry(0.72, 0.9, 5, 1, (i / 9) * Math.PI * 2, 0.45)).toNonIndexed(),
    ),
    p = d.flatMap((q) => Array.from(q.attributes.position.array)),
    tg = new T.BufferGeometry();
  tg.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  turistHalka = new Kume(sahne, [{ geo: tg, mal: duzMal({ color: '#ffc20e' }) }], false, 5);
}

/* ---- zemin: harita parçaları dokuya çevrilir, tuvalleri bırakılır ---- */
const zemin = new Map<number, { m: T.Mesh; son: number }>();
let sonHarita: unknown = null,
  karoGeo: T.PlaneGeometry,
  kareNo = 0;
const benimLm = (n: string) => simgeVar(n) || BRIDGES.some((b) => b.name === n),
  benimKat = (c: string) => cesit(c) > 0;
function zeminSil() {
  for (const { m } of zemin.values()) parcaSil(m);
  zemin.clear();
}
function parcaSil(m: T.Mesh) {
  sahne.remove(m);
  const mal = m.material as T.MeshBasicMaterial;
  mal.map?.dispose();
  mal.dispose();
}
let gorunenler: number[] = [];
const kutu3 = new T.Box3();
function zeminCiz(tint: T.Color) {
  if (painterOpts.skipLm !== benimLm || painterOpts.skipCat !== benimKat) {
    painterOpts.skipLm = benimLm;
    painterOpts.skipCat = benimKat;
    lmState.sig = -3; // 2.5D’ye dönünce harita onun için yeniden çizilir
    buildMap();
  }
  if (mapChunks !== sonHarita) {
    sonHarita = mapChunks; // ekran boyu, tema ya da yazı tipi değişti
    zeminSil();
  }
  setChunkCap(4); // dokular burada tutulur, tuval önbelleği küçük kalsın
  gorunenler = [];
  const tb = performance.now(),
    yari = 7, // parça olarak arama yarıçapı
    ci = Math.floor((CX + 0.5) / CHT),
    cj = Math.floor((CZ + 0.5) / CHT),
    aday: [number, number, number, boolean][] = [];
  for (let j = Math.max(0, cj - yari); j <= Math.min(CHY - 1, cj + yari); j++)
    for (let i = Math.max(0, ci - yari); i <= Math.min(CHX - 1, ci + yari); i++) {
      const x = i * CHT - 0.5,
        z = j * CHT - 0.5;
      kutu3.min.set(x, 0, z);
      kutu3.max.set(x + CHT, 0.01, z + CHT);
      const yer = fr.intersectsBox(kutu3);
      kutu3.max.y = 3;
      if (!yer && !fr.intersectsBox(kutu3)) continue;
      gorunenler.push(j * CHX + i);
      if (yer) aday.push([i, j, Math.hypot(x + 4 - CX, z + 4 - CZ), zemin.has(j * CHX + i)]);
    }
  aday.sort((a, b) => a[2] - b[2]);
  let yapilan = 0;
  for (const [i, j, , var_] of aday) {
    const k = j * CHX + i;
    if (!var_) {
      if (yapilan && performance.now() - tb > 6) continue;
      yapilan++;
      const tx = new T.CanvasTexture(mapChunk(i, j));
      tx.colorSpace = T.SRGBColorSpace;
      tx.anisotropy = 8;
      tx.minFilter = T.LinearMipmapLinearFilter;
      tx.wrapS = tx.wrapT = T.ClampToEdgeWrapping;
      tx.onUpdate = () => {
        tx.onUpdate = null;
        tx.source.data = null; // ekran kartında; ana bellekteki tuval serbest
      };
      const m = new T.Mesh(karoGeo, keskin(new T.MeshBasicMaterial({ map: tx, toneMapped: false })));
      m.position.set((i + 0.5) * CHT - 0.5, 0, (j + 0.5) * CHT - 0.5);
      m.renderOrder = -1;
      sahne.add(m);
      zemin.set(k, { m, son: kareNo });
    }
    zemin.get(k)!.son = kareNo;
  }
  for (const [k, z] of zemin) {
    z.m.visible = z.son === kareNo;
    if (kareNo - z.son > 240 || (zemin.size > 24 && kareNo - z.son > 20)) {
      parcaSil(z.m);
      zemin.delete(k);
    } else (z.m.material as T.MeshBasicMaterial).color.copy(tint);
  }
}

/* ---- yerleşim: evler, ağaçlar, simge yapılar ---- */
interface Yapi {
  model: string;
  m: T.Matrix4;
  tohum: number;
  x: number;
  z: number;
  /** örtme kutuları (dünya): x0, z0, x1, z1, yükseklik; boşsa kimseyi örtmez */
  kutular: number[][];
  golge: T.Matrix4[];
  alfa: number;
  tut: number;
  saydam: boolean;
}
const parcaYapi = new Map<number, Yapi[]>();
function yapi(model: string, x: number, z: number, s: number, y: number, tohum: number, plan: number[][]): Yapi {
  const kutular = plan.map(([a, b, c, d, h]) => [x + a * s, z + b * s, x + c * s, z + d * s, h * s * y]);
  return {
    model,
    tohum,
    x,
    z,
    kutular,
    m: new T.Matrix4().compose(new T.Vector3(x, 0, z), new T.Quaternion(), new T.Vector3(s, s * y, s)),
    golge: kutular.map(([a, b, c, d, h]) => golgeM((a + c) / 2, (b + d) / 2, c - a, d - b, h)),
    alfa: 1,
    tut: 0,
    saydam: false,
  };
}
/** kutunun yerdeki gölgesi: ışık ekranın sol üstünden gelir, gölge sağa düşer */
const GK = 0.62;
function golgeM(x: number, z: number, w: number, d: number, h: number, o = new T.Matrix4()) {
  const a = (isoCfg.aci * Math.PI) / 180,
    e = o.elements;
  e.fill(0);
  e[0] = w;
  e[4] = Math.cos(a) * GK * h;
  e[6] = Math.sin(a) * GK * h;
  e[10] = d;
  e[12] = x;
  e[13] = Y.golge;
  e[14] = z;
  e[15] = 1;
  return o;
}
/** modeli ışık doğrultusunda yere yatıran matris: gölge nesnenin kendi biçiminde düşer */
const izM = new T.Matrix4();
function golgeIz(m: T.Matrix4, y = Y.golge) {
  const a = (isoCfg.aci * Math.PI) / 180;
  return izM.set(1, Math.cos(a) * GK, 0, 0, 0, 0, 0, y, 0, Math.sin(a) * GK, 1, 0, 0, 0, 0, 1).multiply(m);
}
function yapilar(k: number): Yapi[] {
  let o = parcaYapi.get(k);
  if (o) return o;
  o = [];
  const c0 = (k % CHX) * CHT,
    r0 = Math.floor(k / CHX) * CHT;
  for (const sl of collectSprites(c0, r0, c0 + CHT - 1, r0 + CHT - 1)) {
    const mx = sl.x + sl.s / 2,
      my = sl.y + sl.s / 2,
      n = cesit(sl.cat);
    if (mx < c0 || mx >= c0 + CHT || my < r0 || my >= r0 + CHT || !n) continue; // komşu parçanın işi
    // 2.5D’deki seçimin aynısı (iso.ts → cellPlan); bahçe sırası üstten görünümle aynı
    const SI = MANIFEST.sprites_iso[sl.cat],
      ic = sl.cat === 'agac' ? 0 : sl.s * INSET - 0.5,
      bx = sl.x + ic,
      by = sl.y + ic,
      h1 = hsh(Math.round(bx * 3) + 11, Math.round(by * 5) + 7),
      h2 = hsh(Math.round(by * 7) + 3, Math.round(bx * 3) + 19),
      yn = SI.yeni || 0,
      no =
        sl.cat === 'bahce'
          ? sl.i % n
          : !yn
            ? (sl.i + Math.floor(h1 * n)) % n
            : h2 < (SI.yeniPay ?? 0.75)
              ? (sl.i + Math.floor(h1 * yn)) % yn
              : yn + ((sl.i + Math.floor(h1 * (n - yn))) % (n - yn)),
      agac = sl.cat === 'agac',
      dolu = MANIFEST.sprites_iso[sl.cat].dolu;
    o.push(
      yapi(
        `${sl.cat}:${no}`,
        mx - 0.5,
        my - 0.5,
        sl.s * (Array.isArray(dolu) ? dolu[no] : (dolu ?? 0.96)),
        C().boy,
        Math.floor(h1 * 1000) / 10,
        agac ? [[-0.14, -0.14, 0.14, 0.14, 0.5]] : evPlan(sl.cat, no).kutular,
      ),
    );
    if (agac) {
      const y = o[o.length - 1],
        r = sl.s * 0.22;
      y.kutular = [[y.x - r, y.z - r, y.x + r, y.z + r, sl.s * 0.95]]; // tepesi: yalnız oyuncunun ve varışın önündeyken solar
    }
  }
  parcaYapi.set(k, o);
  return o;
}
interface Simge {
  ad: string;
  x: number;
  z: number;
  w: number;
  h: number;
}
let SIM: Simge[] | null = null;
function simgeler(): Simge[] {
  if (SIM) return SIM;
  SIM = [];
  for (const [ad, f] of Object.entries(MAP.simge_alanlari || {}) as [string, number[]][])
    if (simgeVar(ad)) SIM.push({ ad, x: f[0] + f[2] / 2 - 0.5, z: f[1] + f[3] / 2 - 0.5, w: f[2], h: f[3] });
  const kk = LMK['Kız Kulesi'];
  if (kk) SIM.push({ ad: 'Kız Kulesi', x: kk[0], z: kk[1], w: 3.4, h: 3.4 });
  for (const [ax0, , ax1, ay1] of MAP.havalimanlari || []) {
    const w = Math.min(9, (ax1 - ax0) * 0.6);
    SIM.push({ ad: 'Havalimanı terminali', x: (ax0 + ax1) / 2 - 0.5, z: ay1 - 2.4, w, h: 5 });
  }
  return SIM;
}
let simgeYapi: Yapi[] | null = null;
const simgeYapilar = (): Yapi[] =>
  (simgeYapi ||= simgeler().map((q) =>
    yapi('simge:' + q.ad, q.x, q.z, 1, C().boySimge, q.x, simgePlan(q.ad, q.w, q.h).kutular),
  ));
/** a noktasından kameraya giden doğru, yapının kutusunu kesiyor mu */
function orter([x0, z0, x1, z1, h]: number[], kx: number, ky: number, kz: number) {
  // paralel kamera: her noktadan aynı yöne bakılır
  const u = 40,
    o = {
      x: kx + kamYon.x * Math.cos(egim) * u,
      y: ky + Math.sin(egim) * u,
      z: kz + kamYon.z * Math.cos(egim) * u,
    };
  let t0 = 0.002,
    t1 = 1;
  for (const [p, d, lo, hi] of [
    [kx, o.x - kx, x0, x1],
    [ky, o.y - ky, 0, h],
    [kz, o.z - kz, z0, z1],
  ]) {
    if (Math.abs(d) < 1e-6) {
      if (p < lo || p > hi) return false;
      continue;
    }
    const a = (lo - p) / d,
      b = (hi - p) / d;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return false;
  }
  return true;
}
let yerlesimSig = '',
  gorunenYapi: Yapi[] = [];
function yapilariCiz(dt: number, t: number) {
  // önce eksik modeller kurulur, büyük çizime geçiş boş karelere kalır
  if (buyukBekle.size && (!eksik || kareNo % 4 === 0)) buyukleriTak();
  const sig = gorunenler.join();
  let kur = eksik; // görseli beklenen model varsa yeniden dene
  eksik = false;
  if (sig !== yerlesimSig) {
    yerlesimSig = sig;
    kur = true;
    gorunenYapi = gorunenler.flatMap(yapilar);
    for (const y of simgeYapilar()) {
      if (Math.abs(y.x - CX) < 60 && Math.abs(y.z - CZ) < 60) gorunenYapi.unshift(y); // simge yapı evlerden önce kurulur
    }
    if (parcaYapi.size > 220) {
      const g = new Set(gorunenler);
      for (const k of parcaYapi.keys()) if (!g.has(k)) parcaYapi.delete(k);
    }
  }
  // önemli noktalar: oyuncu ve gideceği yol, varış, yakın yolcular, sinematik odak
  const n: number[][] = [];
  let simgeN = 0; // simge yapılar yalnız ilk noktalar (oyuncu, varış, odak) için saydamlaşır
  if (G) {
    const P = G.player,
      d = P.dir || [0, -1];
    n.push([P.x, 0.3, P.y], [P.x + d[0], 0.1, P.y + d[1]]);
    if (G.focus) n.push([G.focus.x, 0.3, G.focus.y]);
    if (P.carry) n.push([P.carry.dx, 0.2, P.carry.dy]);
    simgeN = n.length;
    for (let i = 2; i <= 3; i++) n.push([P.x + d[0] * i, 0.1, P.y + d[1] * i]);
    if (P.carry) {
      const r = routeTo(Math.round(P.x), Math.round(P.y), P.carry.dx, P.carry.dy);
      for (let i = 2; i < Math.min(r.length, 6); i += 2) n.push([r[i][0], 0.1, r[i][1]]);
    }
    for (const p of G.pax)
      if ((p.state === 'wait' || p.state === 'talk') && Math.abs(p.x - P.x) + Math.abs(p.y - P.y) < 4.5)
        n.push([p.x, 0.4, p.y]);
  }
  const hiz = Math.min(1, dt * 7),
    dusuk = C().saydam;
  for (const y of gorunenYapi) {
    if (!y.kutular.length) continue;
    const yakin = Math.abs(y.x - CX) < 22 && Math.abs(y.z - CZ) < 22;
    if (
      yakin &&
      n.some(
        (q, i) => (i < simgeN || !/^(simge|agac)/.test(y.model)) && y.kutular.some((k) => orter(k, q[0], q[1], q[2])),
      )
    )
      y.tut = t + 0.25; // titremesin
    const hedef = y.tut > t ? dusuk : 1;
    if (y.alfa !== hedef) {
      y.alfa += (hedef - y.alfa) * hiz;
      if (Math.abs(y.alfa - hedef) < 0.02) y.alfa = hedef;
    }
    if (y.alfa < 1 !== y.saydam) {
      y.saydam = y.alfa < 1;
      kur = true;
    }
  }
  if (kur) {
    for (const [ad, k] of kumeler) if (!ad.startsWith('arac') && !OYNAK.has(ad)) (k.dolu.basla(), k.golge.basla());
    golgeSabit.basla();
    for (const y of gorunenYapi) {
      if (!y.saydam) kumeOf(y.model).dolu.ekle(y.m, null, 1, y.tohum, 0, +y.model.startsWith('simge'));
      if (y.model.startsWith('agac')) kumeOf(y.model).golge.ekle(golgeIz(y.m), null);
      else for (const g of y.golge) golgeSabit.ekle(g, null);
    }
    BRIDGES.forEach((b, i) => {
      if (Math.abs((b.a[0] + b.b[0]) / 2 - CX) < 45 && Math.abs((b.a[1] + b.b[1]) / 2 - CZ) < 45)
        kumeOf('kopru:' + i).dolu.ekle(m4.identity(), null);
    });
    gorunenLamba = gorunenler.flatMap(lambalar);
    for (const l of gorunenLamba) {
      kumeOf('lamba').dolu.ekle(
        m4.compose(v3.set(l.x, 0.02, l.z), q4.setFromAxisAngle(YON, Math.atan2(-l.dz, l.dx)), s3.setScalar(1)),
        null,
      );
      golgeSabit.ekle(golgeM(l.x, l.z, 0.05, 0.05, 1.25, m4), null);
    }
    for (const [x, z] of TUNEL_AGZI)
      if (Math.abs(x - CX) < 45 && Math.abs(z - CZ) < 45) kumeOf('tunel').dolu.ekle(m4.makeTranslation(x, 0, z), null);
    for (const [x, z] of RADARS)
      if (Math.abs(x - CX) < 45 && Math.abs(z - CZ) < 45) {
        kumeOf('radar').dolu.ekle(m4.makeTranslation(x + 0.52, 0, z - 0.52), null);
        golgeSabit.ekle(golgeM(x + 0.52, z - 0.52, 0.12, 0.12, 1.15, m4), null);
      }
    for (const [ad, k] of kumeler) if (!ad.startsWith('arac') && !OYNAK.has(ad)) (k.dolu.bitir(), k.golge.bitir());
    golgeSabit.bitir();
  }
  for (const [ad, k] of kumeler) if (!ad.startsWith('arac')) k.saydam.basla();
  for (const y of gorunenYapi)
    if (y.saydam) kumeOf(y.model).saydam.ekle(y.m, null, y.alfa, y.tohum, 0, +y.model.startsWith('simge'));
  for (const [ad, k] of kumeler) if (!ad.startsWith('arac')) k.saydam.bitir();
}
/** Avrasya Tüneli’nin iki ağzı (üstten görünümdeki yerleri) */
const TUNEL_AGZI = [
  [92, 184.1],
  [152, 182.1],
];
/** her karede yeniden dizilen kümeler */
const OYNAK = new Set(['vapur', 'duba', 'ok', 'marti', 'kanat', 'kanat:sol']);

/* ---- araçlar ---- */
const acilar = new WeakMap<object, number>(),
  donusHizi = new WeakMap<object, number>();
function yonAci(e: any, d: number[], dt: number) {
  const h = Math.atan2(d[0], d[1]);
  let a = acilar.get(e);
  if (a === undefined) a = h;
  const f = ((((h - a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI,
    [o, u] = yay(-f, donusHizi.get(e) || 0, 17, dt); // yumuşak girer, yumuşak biter
  donusHizi.set(e, u);
  a = a + f + o;
  acilar.set(e, a);
  return a;
}
function aracEkle(
  e: any,
  spr: string,
  x: number,
  y: number,
  a: number,
  alfa: number,
  fren: number,
  siren: number,
  night: number,
) {
  const ad = aracVar(spr) ? spr : 'tag2',
    glb = glbTaksi && ad.startsWith('taxi'),
    // araç ekranda nereye bakıyor: ön ya da arka çizim, sağa sola aynası (2.5D ile aynı seçim)
    dx = Math.sin(a),
    dz = Math.cos(a),
    on = dx * kamYon.x + dz * kamYon.z > 0,
    sag = dx * kamYon.z - dz * kamYon.x > 0,
    ayna = on === sag,
    // modelin çizildiği yön: ön −x, arka +x, aynaları +z ve −z
    kendi = on ? (ayna ? 0 : -Math.PI / 2) : ayna ? Math.PI : Math.PI / 2;
  const [sx, sy] = yaylanma(e);
  m4.compose(
    v3.set(x, 0.03, y),
    q4.setFromAxisAngle(YON, glb ? a : a - kendi),
    s3.set(sx, (glb ? 1 : C().boyArac) * sy, sx),
  );
  kumeOf(`arac:${ad}:${glb ? '' : (on ? 'o' : 'a') + (ayna ? 'y' : 'd')}`).saydam.ekle(m4, null, alfa, 0, fren, siren);
  q4.setFromAxisAngle(YON, a);
  const s = Math.abs(Math.sin(a)),
    c = Math.abs(Math.cos(a));
  golgeOynak.ekle(golgeM(x, y, 1.0 * s + 0.5 * c, 1.0 * c + 0.5 * s, 0.45, m4), null);
  aracIsik(
    ad,
    on,
    ayna,
    x,
    y,
    a,
    a - kendi,
    isTunnel(Math.round(x), Math.round(y)) ? alfa * 0.5 : alfa,
    fren,
    siren,
    night,
    !!e.isPlayer,
  );
}
/* ---- araç ışıkları: far, stop, taksi tabelası, tepe lambası ---- */
const FAR = isikRengi('#ffe9b0'),
  STOP = isikRengi('#ff1f1a'),
  TABELA = isikRengi('#ffb81f'),
  KIRMIZI = isikRengi('#ff2030'),
  MAVI = isikRengi('#2a6bff'),
  SOKAK = isikRengi('#ffb04a'),
  ALEV = isikRengi('#ff7a1f');
function aracIsik(
  ad: string,
  on: boolean,
  ayna: boolean,
  x: number,
  z: number,
  a: number, // gidiş yönü
  don: number, // çizimin dönüklüğü
  alfa: number,
  fren: number,
  siren: number,
  night: number,
  oyuncu: boolean,
) {
  if (night < 0.02 && !fren && !siren) return;
  const L = lambaYeri(ad, !on, ayna);
  if (!L) return;
  const dx = Math.sin(a),
    dz = Math.cos(a),
    c = Math.cos(don),
    s = Math.sin(don),
    yer = (q: number[]) => [x + q[0] * c + q[2] * s, 0.03 + q[1], z - q[0] * s + q[2] * c],
    n = night * alfa;
  for (const q of L.slice(0, 2)) {
    const [X, H, Z] = yer(q);
    if (on) {
      isiklar.hale(X, H, Z, 0.5, FAR, n);
      isiklar.demet(X, H, Z, dx, dz, 0.34, oyuncu ? 1.9 : 1.4, FAR, n * 0.42);
    } else {
      const g = Math.max(n * 0.7, fren * alfa);
      isiklar.hale(X, H, Z, 0.36 + fren * 0.22, STOP, g);
    }
  }
  if (n > 0.02) {
    isiklar.farIzi(
      x + dx * 0.46,
      z + dz * 0.46,
      dx,
      dz,
      oyuncu ? 1 : 0.85,
      oyuncu ? 3.9 : 2.7,
      FAR,
      n * (oyuncu ? 0.8 : 0.6),
    );
    if (ad.startsWith('taxi') && L[2]) {
      const [X, H, Z] = yer(L[2]);
      isiklar.hale(X, H, Z, 0.34, TABELA, n * 0.75, 0.42);
    }
  }
  // stop lambalarının asfalttaki kızıllığı
  const kz = Math.max(n * 0.42, fren * alfa * (0.35 + 0.45 * night));
  isiklar.gol(x - dx * 0.78, z - dz * 0.78, 0.7, 0.85, STOP, kz, dx, dz);
  if (siren && L[2]) {
    const [X, H, Z] = yer(L[2]),
      kir = Math.floor(U.zaman.value * 6) % 2 === 0,
      r = kir ? KIRMIZI : MAVI,
      k = kir ? 0.13 : -0.13,
      g = (0.55 + 0.45 * night) * alfa;
    isiklar.hale(X - dz * k, H, Z + dx * k, 0.75, r, g);
    isiklar.gol(x - dz * k * 4, z + dx * k * 4, 1.9, 1.9, r, g * 0.5);
  }
}
/* ---- sokak lambaları: caddede sık, ara sokakta seyrek, otoyolda iki yanda ---- */
interface Lamba {
  x: number;
  z: number;
  /** kolun yola dönük yönü */
  dx: number;
  dz: number;
}
const parcaLamba = new Map<number, Lamba[]>();
function lambalar(k: number): Lamba[] {
  let o = parcaLamba.get(k);
  if (o) return o;
  parcaLamba.set(k, (o = []));
  const c0 = (k % CHX) * CHT,
    r0 = Math.floor(k / CHX) * CHT,
    yol = (c: number, r: number) => 'AKTcs'.includes(tch(c, r));
  for (let r = r0; r < Math.min(ROWS, r0 + CHT); r++)
    for (let c = c0; c < Math.min(COLS, c0 + CHT); c++) {
      const t = tch(c, r),
        ara = ({ c: 3, s: 4, A: 5 } as Record<string, number>)[t];
      if (!ara) continue;
      const dik = yol(c, r - 1) && yol(c, r + 1) && !yol(c - 1, r) && !yol(c + 1, r),
        yat = yol(c - 1, r) && yol(c + 1, r) && !yol(c, r - 1) && !yol(c, r + 1);
      if (!dik && !yat) continue;
      const n = dik ? r : c;
      if (n % ara !== (t === 's' ? 2 : 1) || (t === 's' && hsh(c * 3 + 1, r * 5 + 2) > 0.45)) continue;
      const y = Math.floor(n / ara) % 2 ? 1 : -1, // yanlar sırayla
        u = t === 'A' ? 1.4 : 0.47;
      if (t === 'A' && tch(c + (dik ? y : 0), r + (dik ? 0 : y)) !== 'e') continue;
      o.push(dik ? { x: c + u * y, z: r, dx: -y, dz: 0 } : { x: c, z: r + u * y, dx: 0, dz: -y });
    }
  return o;
}
let gorunenLamba: Lamba[] = [];
function sehirIsiklari(t: number, night: number) {
  if (night < 0.02) return;
  for (const l of gorunenLamba) {
    const X = l.x + l.dx * 0.33,
      Z = l.z + l.dz * 0.33;
    isiklar.hale(X, 1.245, Z, 0.68, SOKAK, night);
    isiklar.gol(l.x + l.dx * 0.42, l.z + l.dz * 0.42, 1.5, 1.5, SOKAK, night * 0.72);
  }
  // simge yapılar: çevresine altın ışık vurur
  for (const q of simgeler())
    if (Math.abs(q.x - CX) < 24 && Math.abs(q.z - CZ) < 24)
      isiklar.gol(q.x, q.z, q.w * 0.85, q.h * 0.85, SOKAK, night * 0.4);
  for (const [x, z] of RADARS)
    if (inView(x, z))
      isiklar.hale(x + 0.66, 1.29, z - 0.56, 0.2, KIRMIZI, night * (0.35 + 0.65 * (Math.sin(t * 5) > 0 ? 1 : 0)));
  kopruIsiklari(t, night);
}
const RENK: Record<string, T.Color> = {};
const rk = (h: string) => (RENK[h] ||= new T.Color(h));
function halka(x: number, y: number, r: string, s = 1) {
  halkalar.ekle(m4.compose(v3.set(x, Y.rota, y), q4.identity(), s3.set(s, 1, s)), rk(r));
}
function araclariCiz(t: number, dt: number, night: number) {
  for (const [ad, k] of kumeler) if (ad.startsWith('arac')) k.saydam.basla();
  for (const k of [golgeOynak, halkalar, haleler, turistHalka]) k.basla();
  for (const ad of OYNAK) kumeOf(ad).dolu.basla();
  const ft = G ? G.clock : t;
  for (const [x0, span, y, sp, ph] of [
    [131.8, 8.4, 150, 0.22, 0],
    [131.8, 8.4, 96, 0.17, 2],
    [100, 40, 189, 0.12, 1],
    [140, 30, 194, 0.09, 2],
  ])
    kumeOf('vapur').dolu.ekle(
      m4.compose(
        v3.set(x0 + ((Math.sin(ft * sp + ph) + 1) / 2) * span, Math.sin(t * 1.4 + ph) * 0.015, y),
        q4.setFromAxisAngle(YON, Math.cos(ft * sp + ph) >= 0 ? Math.PI / 2 : -Math.PI / 2),
        s3.setScalar(0.8),
      ),
      null,
    );
  // martılar: gövde ve çırpan iki kanat
  for (const q of martiYerleri(t, inView)) {
    const y = 2.4 + q.cirp * 0.08,
      a = Math.atan2(Math.cos(q.yon), Math.sin(q.yon));
    m4.compose(v3.set(q.x, y, q.y), q4.setFromAxisAngle(YON, a), s3.setScalar(1));
    kumeOf('marti').dolu.ekle(m4, null);
    for (const s of [1, -1]) {
      m5.makeRotationZ(0.16 + q.cirp * 0.9).setPosition(0.04, 0.02, 0.02);
      if (s < 0) m5.premultiply(m6.makeScale(-1, 1, 1));
      kumeOf(s > 0 ? 'kanat' : 'kanat:sol').dolu.ekle(m5.premultiply(m4), null);
    }
    haleler.ekle(m5.makeScale(0.8, 1, 0.8).setPosition(q.x + 1.05, Y.cikartma, q.y + 1.05), rk('#2b5f8f'));
  }
  if (G) {
    for (const e of G.ents) {
      if (!e.isPlayer && !inView(e.x, e.y)) continue;
      if (!e.spr) e.spr = pickCarSpr(e);
      const blink = e.isPlayer && G.invuln > 0 && Math.floor(t * 10) % 2 === 0,
        alfa = (isTunnel(Math.round(e.x), Math.round(e.y)) ? 0.5 : 1) * gizliAlfa(e) * (blink ? 0.45 : 1);
      aracEkle(
        e,
        e.spr,
        e.x,
        e.y,
        yonAci(e, e.dir || [0, -1], dt),
        alfa,
        frenIsigi(e),
        e.kind === 'police' && e.chase ? 1 : 0,
        night,
      );
      if (e.isPlayer) halka(e.x, e.y, G.role === 'taxi' ? '#ffc20e' : G.role === 'police' ? '#6fa8ff' : '#8e98ff');
      if (G.assist === e) halka(e.x, e.y, '#ff922b', 1 + Math.sin(t * 8) * 0.08);
      if (G.role === 'police' && e.kind === 'taxi' && e.kavgaT > G.clock) halka(e.x, e.y, '#ffc20e', 1.06);
    }
    for (const ck of G.checks)
      if (ck.shown > 0 && inView(ck.x, ck.y)) {
        aracEkle(ck, 'police1', ck.x, ck.y - 0.12, Math.PI / 2, 1, 0, 1, night);
        for (const o of [-0.42, 0.42]) kumeOf('duba').dolu.ekle(m4.makeTranslation(ck.x + o, 0.03, ck.y + 0.38), null);
      }
    const ekip = G.role === 'taxi' ? G.stand && G.stand.name : G.home && G.home.name;
    for (const r of remotes.values()) {
      if (!inView(r.dx, r.dy)) continue;
      aracEkle(
        r,
        r.spr || (r.rol === 'taxi' ? 'taxi1' : 'tag1'),
        r.dx,
        r.dy,
        yonAci(r, r.dir || [0, -1], dt),
        1,
        0,
        0,
        night,
      );
      halka(r.dx, r.dy, r.rol === G.role && r.ekip === ekip ? '#2f9e44' : r.rol !== G.role ? '#e03131' : '#868e96');
    }
    // nitro alevi: arkada iki dil
    if (G.nitro > 0) {
      const P = G.player,
        d = P.dir || [0, -1],
        u = 0.55 + 0.25 * Math.abs(Math.sin(t * 31));
      for (const [m, w, L] of [
        [alev[0], 0.17, u],
        [alev[1], 0.09, u * 0.6],
      ] as [T.Mesh, number, number][]) {
        m.visible = true;
        m.position.set(P.x - d[0] * (0.56 + L / 2), 0.2, P.y - d[1] * (0.56 + L / 2));
        m.quaternion.setFromUnitVectors(YON, v3.set(-d[0], 0, -d[1]));
        m.scale.set(w, L, w);
      }
      isiklar.hale(P.x - d[0] * 0.72, 0.2, P.y - d[1] * 0.72, 0.6 + u * 0.25, ALEV, 0.7);
      isiklar.gol(P.x - d[0] * 0.95, P.y - d[1] * 0.95, 0.9, 1.1, ALEV, 0.55, d[0], d[1]);
    } else alev[0].visible = alev[1].visible = false;
  }
}
let alev: T.Mesh[] = [];

/* ---- yolcular: kendi çizimlerinden kabartılmış figürler (uc/insan.ts) ---- */
interface Figur {
  im: HTMLImageElement;
  govde: Kume;
  kontur: Kume;
  golge: Kume;
  son: number;
}
const figurler = new Map<string, Figur>();
let kurulanFigur = 0; // bu karede kurulan
function figurOf(prof: string, i: number): Figur | null {
  const k = prof + '|' + i,
    im = insanResim(prof);
  let f = figurler.get(k);
  if (!im || (f && f.im === im) || kurulanFigur >= 2) return f || null;
  kurulanFigur++;
  const m: Insan = insanModel(im, i);
  if (f) {
    // büyütülmüş çizim indi
    f.im = im;
    f.govde.degistir(m.govde);
    f.kontur.degistir(m.kontur);
    f.golge.degistir(m.golge);
    return f;
  }
  f = {
    im,
    govde: new Kume(sahne, m.govde, false, 4),
    kontur: new Kume(sahne, m.kontur, false, 3),
    golge: new Kume(sahne, m.golge, false, 2),
    son: 0,
  };
  figurler.set(k, f);
  return f;
}
/** yolcunun önündeki yapılar: yolcu da kamera açısı da sabit, yerleşim değişince yeniden bulunur */
let onundeki = new WeakMap<object, Yapi[]>(),
  onundeSig = '';
/** yolcu bir yapının arkasında mı (önündeki solmuşsa görünür sayılır) */
function gizliMi(p: any) {
  if (onundeSig !== yerlesimSig) {
    onundeSig = yerlesimSig;
    onundeki = new WeakMap();
  }
  let o = onundeki.get(p);
  if (!o) {
    const bx = p.x + kamYon.x * 0.3,
      bz = p.y + kamYon.z * 0.3;
    o = gorunenYapi.filter(
      (y) =>
        Math.abs(y.x - bx) < 14 &&
        Math.abs(y.z - bz) < 14 &&
        !y.model.startsWith('agac') &&
        y.kutular.some((k) => orter(k, bx, 0.8, bz)),
    );
    onundeki.set(p, o);
  }
  return o.some((y) => y.alfa > 0.6);
}
function yolculariCiz(t: number): any[] {
  const gor: any[] = [];
  kurulanFigur = 0;
  for (const f of figurler.values()) (f.govde.basla(), f.kontur.basla(), f.golge.basla());
  if (G)
    for (const p of G.pax) {
      if ((p.state !== 'wait' && p.state !== 'talk') || !inView(p.x, p.y)) continue;
      gor.push(p);
      const f = figurOf(p.look.prof, p.look.pidx || 0),
        boss = p.look.tourist,
        bx = p.x + kamYon.x * 0.3,
        bz = p.y + kamYon.z * 0.3,
        u = 0.5 + 0.5 * Math.sin(t * 4 + p.ph);
      haleler.ekle(
        m4.compose(v3.set(bx, Y.cikartma + 0.002, bz), q4.identity(), s3.setScalar((boss ? 1.5 : 0.9) + u * 0.15)),
        rk('#ffc20e'),
      );
      if (boss)
        turistHalka.ekle(
          m4.compose(v3.set(bx, Y.rota, bz), q4.setFromAxisAngle(YON, t * 1.5), s3.setScalar(1.15)),
          null,
        );
      if (!f) continue;
      f.son = kareNo;
      // el sallarken zıplar (yükselirken uzar, inince basılır) ve sağa sola döner
      const zip = Math.max(0, Math.sin(t * 5 + p.ph)),
        sz = (boss ? 1.6 : 1.3) * yolcuBoy(p),
        don = Math.atan2(kamYon.x, kamYon.z) + Math.sin(t * 1.7 + p.ph) * 0.42;
      m4.compose(
        v3.set(bx, zip * 0.07 + 0.02, bz),
        q4.setFromAxisAngle(YON, don),
        s3.set(sz * (1 - zip * 0.04), sz * (1 + zip * 0.05), sz),
      );
      f.govde.ekle(m4, null, 1, 0, 0, 0.6); // gece de seçilsin
      f.golge.ekle(golgeIz(m4, Y.rota), null);
      f.kontur.ekle(m4, null);
    }
  for (const [k, f] of figurler) {
    f.govde.bitir();
    f.kontur.bitir();
    f.golge.bitir();
    if (figurler.size > 60 && kareNo - f.son > 1200) {
      f.govde.degistir([]);
      f.kontur.degistir([]);
      f.golge.degistir([]);
      figurler.delete(k);
    }
  }
  return gor;
}

/* ---- navigasyon: yolda akan şerit, varışta ışık sütunu, aracın üstünde ok ---- */
let rota: T.Mesh,
  sutun: T.Group,
  sutunMal: T.MeshBasicMaterial,
  rotaU: { uT: { value: number }; uR: { value: T.Color }; uI: { value: T.Color } };
const EN = 0.19,
  ROTA_N = 90;
function navKur() {
  const g = new T.BufferGeometry(),
    ix: number[] = [];
  for (let i = 0; i < ROTA_N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  g.setIndex(ix);
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(ROTA_N * 6), 3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(ROTA_N * 4), 2).setUsage(T.DynamicDrawUsage));
  rotaU = { uT: { value: 0 }, uR: { value: new T.Color(NAV) }, uI: { value: new T.Color(NAV_INK) } };
  rota = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: rotaU,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader:
        'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // kenarda mürekkep, içte düz renk, ortada varışa akan beyaz ok uçları
      fragmentShader: `uniform float uT; uniform vec3 uR, uI; varying vec2 u;
void main() {
  float v = abs(u.y), f = fract(u.x * 1.25 + uT * 2.6 - v * 0.55);
  vec3 c = v > 0.68 ? uI : (f < 0.3 && v < 0.5 ? vec3(1.0) : uR);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`,
    }),
  );
  rota.frustumCulled = false;
  rota.renderOrder = 4;
  sahne.add(rota);
  sutun = new T.Group();
  sutunMal = duzMal({ color: NAV, opacity: 0.35 });
  for (const [r, o] of [
    [0.36, 0],
    [0.1, 1],
  ]) {
    const m = new T.Mesh(new T.CylinderGeometry(r, r, 16, 16, 1, true).translate(0, 8, 0), sutunMal);
    m.renderOrder = 9 + o;
    sutun.add(m);
  }
  sahne.add(sutun);
}
function rotaKur(path: number[][], renk: string, ink: string, t: number) {
  const P = G!.player,
    n: number[][] = [[P.x, P.y]];
  for (let i = 1; i < Math.min(path.length, ROTA_N); i++)
    if (Math.hypot(path[i][0] - n[n.length - 1][0], path[i][1] - n[n.length - 1][1]) > 0.05) n.push(path[i]);
  rota.visible = n.length > 1;
  if (!rota.visible) return;
  const p = rota.geometry.attributes.position as T.BufferAttribute,
    u = rota.geometry.attributes.uv as T.BufferAttribute;
  // yolun sonuna uzaklık: oyuncu ilerlerken desen kaymasın
  let D = Math.max(0, path.length - ROTA_N);
  const uz = Array(n.length).fill(0);
  for (let i = n.length - 1; i >= 0; i--)
    uz[i] = D += i < n.length - 1 ? Math.hypot(n[i + 1][0] - n[i][0], n[i + 1][1] - n[i][1]) : 0;
  const nrm = (i: number) => {
    const L = Math.hypot(n[i + 1][0] - n[i][0], n[i + 1][1] - n[i][1]) || 1;
    return [-(n[i + 1][1] - n[i][1]) / L, (n[i + 1][0] - n[i][0]) / L];
  };
  for (let i = 0; i < n.length; i++) {
    const a = nrm(Math.max(0, i - 1)),
      b = nrm(Math.min(n.length - 2, i)),
      dt = a[0] * b[0] + a[1] * b[1],
      k = dt < -0.5 ? 0 : 1 / (1 + dt), // köşede gönye
      ox = k ? (a[0] + b[0]) * k : b[0],
      oz = k ? (a[1] + b[1]) * k : b[1];
    p.setXYZ(i * 2, n[i][0] + ox * EN, Y.rota, n[i][1] + oz * EN);
    p.setXYZ(i * 2 + 1, n[i][0] - ox * EN, Y.rota, n[i][1] - oz * EN);
    u.setXY(i * 2, uz[i], 1);
    u.setXY(i * 2 + 1, uz[i], -1);
  }
  rota.geometry.setDrawRange(0, (n.length - 1) * 6);
  p.needsUpdate = u.needsUpdate = true;
  rotaU.uT.value = t % 100;
  rotaU.uR.value.set(renk);
  rotaU.uI.value.set(ink);
}
function navCiz(t: number): { x: number; y: number; m: number; renk: string } | null {
  rota.visible = sutun.visible = false;
  if (!G || G.cine) return null;
  const P = G.player,
    c = P.carry,
    h = c ? [c.dx, c.dy] : nav.mark;
  if (!h) return null;
  const renk = c ? NAV : MARK,
    yol = routeTo(Math.round(P.x), Math.round(P.y), h[0], h[1]);
  rotaKur(yol, renk, c ? NAV_INK : MARK_INK, t);
  sutun.visible = true;
  sutun.position.set(h[0], 0, h[1]);
  sutunMal.color.set(renk);
  sutunMal.opacity = 0.3 + 0.1 * Math.sin(t * 4);
  halka(h[0], h[1], renk, 1.1 + 0.1 * Math.sin(t * 4));
  const g = yol[Math.min(yol.length - 1, 3)];
  if (g)
    kumeOf('ok').dolu.ekle(
      m4.compose(
        v3.set(P.x, 1.15 + Math.sin(t * 5) * 0.07, P.y),
        q4.setFromAxisAngle(YON, Math.atan2(g[0] - P.x, g[1] - P.y)),
        s3.setScalar(0.95),
      ),
      rk(renk),
    );
  return { x: h[0], y: h[1], m: (yol.length - 1) * 50, renk };
}

/* ---- yer çıkartması: yere yapışan işaretler var olan üstten çizim koduyla bir dokuya basılır ---- */
const YN = 18, // kaç kare
  YQ = 768; // doku boyu
let yer: T.Mesh,
  yerCv: HTMLCanvasElement,
  yerCtx: CanvasRenderingContext2D,
  yerTx: T.CanvasTexture,
  yerSig = '',
  yerSon = 0,
  yerOynak = false,
  etiketler: [number, number, () => void][] = [];
/** oyuncunun aracına bağlı işaret (çamur lekesi, gizli mod halkası): küçük doku, araçla kayar */
const AN = 2.2,
  AQ = 160;
let altTx: T.CanvasTexture,
  alt: T.Mesh,
  altSig = '';
function aracAltiCiz(t: number) {
  const giz = !!G && gizliAlfa(G.player) < 1;
  alt.visible = !!G && !G.proto && (giz || (!!G.career && kirli(G.bakim)));
  if (!alt.visible) return;
  const P = G!.player;
  alt.position.set(P.x, Y.cikartma + 0.001, P.y);
  const sig = [P.dir, TS, G!.sessionId, giz ? Math.floor(t * 10) : ''].join();
  if (sig === altSig) return;
  altSig = sig;
  const g = (altTx.image as HTMLCanvasElement).getContext('2d')!,
    k = AQ / AN / TS,
    eski = ctx;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, AQ, AQ);
  g.setTransform(k, 0, 0, k, AQ / 2 - px(P.x) * k, AQ / 2 - px(P.y) * k);
  setCtx(g);
  try {
    drawAracAlti(t, 0.44);
  } finally {
    setCtx(eski);
  }
  altTx.needsUpdate = true;
}
function yerCiz(t: number, tint: T.Color) {
  if (!G) {
    yer.visible = false;
    return;
  }
  const ax = Math.round(CX / 2) * 2,
    ay = Math.round(CZ / 2) * 2,
    yakin = (x: number, y: number, p = 0) => Math.abs(x - ax) < YN / 2 + p && Math.abs(y - ay) < YN / 2 + p,
    ev =
      (!!G.home && yakin(G.home.x, G.home.y, 4)) || (!!G.stand && yakin(G.stand.homes[0][0], G.stand.homes[0][1], 2)),
    dalga = G.intelT > 0 && [G.wave, G.nextWave].some((w) => w && yakin(w.x, w.y, 3)),
    trafik = !!G.jams && G.jams.some((j: any) => j.kareler.some((q: number[]) => yakin(q[0], q[1], 1))),
    hizli = G.taramaT > 0 || !!G.room, // hareket eden araçların işaretleri
    oynak = trafik || izSayisi() > 0 || !!turnHint() || dalga || hizli;
  yer.visible = ev || oynak;
  if (!yer.visible) return;
  (yer.material as T.MeshBasicMaterial).color.copy(tint);
  const sig = [ax, ay, G.sessionId, TS].join();
  // dokuyu yüklemek pahalı: oynayan işaretler saniyede 10 (hareketli olanlar 20) kez yenilenir
  if (sig === yerSig && (oynak || yerOynak ? t >= yerSon && t - yerSon < (hizli ? 0.05 : 0.1) : true)) return;
  yerSig = sig;
  yerSon = t;
  yerOynak = oynak;
  const k = YQ / YN / TS,
    eski = ctx;
  yerCtx.setTransform(1, 0, 0, 1, 0, 0);
  yerCtx.clearRect(0, 0, YQ, YQ);
  yerCtx.setTransform(k, 0, 0, k, -(ax + 0.5 - YN / 2) * TS * k, -(ay + 0.5 - YN / 2) * TS * k);
  setCtx(yerCtx);
  try {
    drawHomeStand();
    if (dalga) drawWaves(t);
    drawJams(t);
    drawSkids();
    drawTarama(t, inView);
    if (!G.cine) drawTurnArrow(t);
    if (G.room) drawRoom(t, inView, (x, y, fn) => etiketler.push([x, y, fn]));
  } finally {
    setCtx(eski);
  }
  yer.position.set(ax, Y.cikartma, ay);
  yerTx.needsUpdate = true;
}

/* ---- üst tuval: yazılar, balonlar, hava, ekran işaretleri ---- */
function ustCiz(t: number, L: { night: number }, pax: any[], hedef: ReturnType<typeof navCiz>) {
  const eski = ctx;
  setCtx(uctx);
  try {
    ekran();
    ctx.clearRect(0, 0, VW, VH);
    if (!G) return;
    for (const p of pax) {
      if (!gizliMi(p)) continue;
      // bina arkasında: yerine halka ve pin
      const [a, b] = proj(p.x, p.y, 0),
        k = (DPR * S) / TS;
      ctx.setTransform(k, 0, 0, k * BAK_S, DPR * a, DPR * b);
      drawPinHalka(0, 0, t);
      ekran();
      drawPin(a, b, S);
    }
    paxOpts.part = 'labels';
    // yakındaki yolcunun etiketi öncelikli; en çok iki turist etiketi, onlar da üst üste binmez (ötekiler altın halkalı)
    const uz = (p: any) => Math.abs(p.x - G.player.x) + Math.abs(p.y - G.player.y),
      turist: [number, number][] = [];
    for (const p of [...pax].sort((a, b) => uz(a) - uz(b))) {
      const x = p.x + kamYon.x * 0.3,
        y = p.y + kamYon.z * 0.3;
      if (p.look.tourist) {
        const [a, b] = proj(x, y, 0.3);
        if (turist.length >= 2 || turist.some(([q, r]) => Math.abs(q - a) < S * 2.2 && Math.abs(r - b) < S * 0.6))
          continue;
        if (a < 0 || a > VW || b < 0 || b > VH) continue; // ekran dışındaki etiket hakkı yemesin
        turist.push([a, b]);
      }
      dik(x, y, 0.3, () => drawPax(p, t));
    }
    paxOpts.part = 'all';
    for (const e of G.ents) {
      if (!inView(e.x, e.y)) continue;
      if (e.carry) dik(e.x, e.y, 0.35, () => drawCarryBadge(e));
      if (e.isPlayer || onPlayer(e) || e.chase || e.revealed > 0) dik(e.x, e.y, 0.5, () => drawAlarm(e, t));
    }
    const P = G.player;
    if (ORN !== 'none')
      dik(P.x, P.y, 0.62, () => {
        const f = MANIFEST.items.ornaments[ORN],
          oi = f ? img(f) : null,
          z = TS * 0.42;
        if (ready(oi)) ctx.drawImage(oi, px(P.x) - z / 2, px(P.y) - z / 2, z, z);
        else drawOrn(px(P.x), px(P.y), TS * 0.18);
      });
    const d = P.dir || [0, -1];
    dik(P.x + d[0] * 0.42, P.y + d[1] * 0.42, 0.3, () => drawDuman(t, P.x + d[0] * 0.42, P.y + d[1] * 0.42));
    for (const c of G.clouds) dik(c.x, c.y, 0.35, () => drawCloud(c, t));
    const ekip = G.role === 'taxi' ? G.stand && G.stand.name : G.home && G.home.name;
    for (const r of remotes.values()) {
      if (!inView(r.dx, r.dy)) continue;
      const dost = r.rol === G.role && r.ekip === ekip;
      dik(r.dx, r.dy, 1.6, () =>
        drawBadge(px(r.dx), px(r.dy), r.ad, dost ? '#2f9e44' : '#fbf6ea', dost ? '#fff' : '#111', r.durum, t),
      );
    }
    for (const [x, y, fn] of etiketler) dik(x, y, 1.6, fn);
    ekran();
    drawAmbiyans(t, { p: proj, S, inView }, false);
    if (hedef && hedef.m > 50) {
      const [X, Y0] = proj(hedef.x, hedef.y, 1.4),
        yz = hedef.m >= 1000 ? (hedef.m / 1000).toFixed(1).replace('.', ',') + ' km' : hedef.m + ' m';
      ctx.font = `400 ${Math.round(S * 0.5)}px "Bangers","Archivo Black",system-ui,sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#141414';
      ctx.strokeText(yz, X, Y0);
      ctx.fillStyle = hedef.renk;
      ctx.fillText(yz, X, Y0);
    }
    if (G.hava && G.hava !== 'acik') drawWeather(G.hava, t, 0, 0, VW, VH);
    for (const f of G.fx) dik(f.x, f.y, 0.4, () => drawFx(f));
    ekran();
    drawMarks((wx, wy) => proj(wx / TS - 0.5, wy / TS - 0.5, 0));
    drawSpeedLines(t);
    [playerScr.x, playerScr.y] = proj(P.x, P.y, 0.3);
  } finally {
    ekran();
    setCtx(eski);
    etiketler = [];
  }
}
const LEDR = LED.map(isikRengi);
function kopruIsiklari(t: number, night: number) {
  const n: number[][][] = [[], [], []],
    ad = ledAdim(t);
  for (const br of BRIDGES) {
    const len = Math.hypot(br.b[0] - br.a[0], br.b[1] - br.a[1]),
      ux = (br.b[0] - br.a[0]) / len,
      uy = (br.b[1] - br.a[1]) / len;
    if (Math.abs((br.a[0] + br.b[0]) / 2 - CX) > 34 || Math.abs((br.a[1] + br.b[1]) / 2 - CZ) > 34) continue;
    const at = (u: number, s: number, y: number) => [
      br.a[0] + ux * u - uy * s * 0.58,
      y,
      br.a[1] + uy * u + ux * s * 0.58,
    ];
    for (const s of [-1, 1]) {
      if (br.tip === 'duz') for (let u = 0.7; u < len; u += 1.6) n[0].push(at(u, s, 0.92));
      else if (br.tip === 'yss')
        // yelpazenin dış halatları ve kule bacakları boyunca
        for (let i = 1; i < 14; i++) {
          const f = i / 14,
            y = br.kule * 0.92,
            su = yssBacak(y, br.kule);
          for (const yon of [-1, 1])
            n[(i + ad) % 3].push(
              at(len / 2 + yon * (len / 2 - 0.35) * (1 - f), s * (1 + (su - 1) * f), 0.1 + (y - 0.1) * f),
            );
          n[(i + ad) % 3].push(at(len / 2, s * yssBacak(br.kule * f, br.kule), br.kule * f));
        }
      else for (let i = 1; i < 26; i++) n[(i + ad) % 3].push(at((len * i) / 26, s, cableZ(br, len, (len * i) / 26)));
    }
  }
  n.forEach((q, i) =>
    q.forEach(([x, y, z], j) => {
      isiklar.hale(x, y, z, 0.44, LEDR[i], night);
      if (j % 2) isiklar.gol(x, z, 1, 1, LEDR[i], night * 0.45); // suda ve yolda yansıma
    }),
  );
}

/* ---- kurulum ---- */
/** WebGL yoksa hata fırlatır (main.ts 2.5D’ye döner) */
export function kur(): HTMLCanvasElement {
  if (kurulu) return cv3;
  cv3 = document.getElementById('cv3d') as HTMLCanvasElement;
  ust = document.getElementById('cv3dust') as HTMLCanvasElement;
  R = new T.WebGLRenderer({
    canvas: cv3,
    antialias: true,
    stencil: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  R.toneMapping = T.NoToneMapping;
  uctx = ust.getContext('2d')!;
  sahne = new T.Scene();
  sahne.background = new T.Color(pal.water);
  kam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 120);
  gunes = new T.DirectionalLight('#fff3dc', 1);
  gok = new T.HemisphereLight('#fff6e4', '#93a0c8', 1);
  sahne.add(gunes, gunes.target, gok);
  karoGeo = new T.PlaneGeometry(CHT + 0.01, CHT + 0.01);
  karoGeo.rotateX(-Math.PI / 2);
  isaretleriKur();
  navKur();
  alev = ['#ff6b00', '#ffd43b'].map((c) => {
    const m = new T.Mesh(new T.ConeGeometry(1, 1, 8), new T.MeshBasicMaterial({ color: c, toneMapped: false }));
    m.visible = false;
    sahne.add(m);
    return m;
  });
  yerCv = document.createElement('canvas');
  yerCv.width = yerCv.height = YQ;
  yerCtx = yerCv.getContext('2d')!;
  yerTx = new T.CanvasTexture(yerCv);
  yerTx.colorSpace = T.SRGBColorSpace;
  yerTx.generateMipmaps = false;
  yerTx.minFilter = T.LinearFilter;
  yer = new T.Mesh(new T.PlaneGeometry(YN, YN).rotateX(-Math.PI / 2), duzMal({ map: yerTx }));
  yer.renderOrder = 3;
  sahne.add(yer);
  const ac = document.createElement('canvas');
  ac.width = ac.height = AQ;
  altTx = new T.CanvasTexture(ac);
  altTx.colorSpace = T.SRGBColorSpace;
  altTx.generateMipmaps = false;
  altTx.minFilter = T.LinearFilter;
  alt = new T.Mesh(new T.PlaneGeometry(AN, AN).rotateX(-Math.PI / 2), duzMal({ map: altTx }));
  alt.renderOrder = 3;
  sahne.add(alt);
  cv3.addEventListener('webglcontextlost', () => (bozuk = true));
  modelleriYukle();
  kurulu = true;
  return cv3;
}

/* ---- kare ---- */
let sonAn = 0,
  sureler: number[] = [],
  onceki = 0, // düşürmeden önceki kare süresi (0: deneme yok)
  oncekiOlcek = 0,
  kilitli = false, // çözünürlük hızı değiştirmiyor: dokunma
  hizliTur = 0,
  tavan = 9; // bu değerden yukarısı yavaş çıktı
/** çözünürlüğü telefonun hızına göre ayarlar. 60 karelik turun ortanca süresine bakar: yavaşsa bir kademe düşürür;
    düşürmek işe yaramadıysa (ekran 30 kareye sabit, darboğaz başka yerde) geri alır ve bırakır; uzun süre hızlıysa yükseltir */
function olcekAyar() {
  const n = performance.now(),
    ms = n - sonAn;
  sonAn = n;
  if (kilitli || ms > 250 || kareNo < 180) return;
  sureler.push(ms);
  if (sureler.length < 60) return;
  const orta = sureler.sort((x, y) => x - y)[30],
    en = Math.min(window.devicePixelRatio || 1, C().enCokOlcek),
    az = Math.min(en, C().enAzOlcek),
    kur = (o: number) => {
      olcek = o;
      boyut = '';
    };
  sureler = [];
  if (onceki) {
    const yaramadi = orta > onceki * 0.88;
    onceki = 0;
    if (yaramadi) {
      kur(oncekiOlcek);
      kilitli = true;
      return;
    }
  }
  if (orta > 24 && olcek > az) {
    hizliTur = 0;
    onceki = orta;
    oncekiOlcek = tavan = olcek;
    kur(Math.max(az, olcek * 0.82));
  } else if (orta < 18 && ++hizliTur > 8 && olcek < en && olcek / 0.82 < tavan * 0.99) {
    hizliTur = 0;
    kur(Math.min(en, olcek / 0.82));
  }
}
const tintC = new T.Color(),
  suC = new T.Color();
let sureJs = 0,
  sureGl = 0;
export function renderThree(t: number, dt: number) {
  try {
    kareCiz(t, dt);
  } finally {
    akisBitir(); // çizim yarıda kalsa da oyunun konumları bozulmaz
  }
}
function kareCiz(t: number, dt: number) {
  const bas = performance.now();
  kareNo++;
  harcanan = 0;
  const sabit = +(localStorage.getItem('yk-3d-olcek') || 0); // testler ve ekran görüntüleri için
  if (!olcek) olcek = Math.min(window.devicePixelRatio || 1, C().enCokOlcek);
  if (sabit) olcek = sabit;
  else olcekAyar();
  const b = [VW, VH, DPR, olcek].join();
  if (b !== boyut) {
    boyut = b;
    R.setPixelRatio(olcek);
    R.setSize(VW, VH, false);
    ust.width = Math.round(VW * DPR);
    ust.height = Math.round(VH * DPR);
    // araç ekranın biraz altında dursun: önü daha çok görünsün
    kam.setViewOffset(VW, VH, 0, -VH * 0.1, VW, VH);
  }
  // kamera: 2.5D ile aynı izleme, yaklaşma ve açı
  akisBasla(dt);
  const k = 1 - Math.exp(-7 * dt);
  let tg = { x: COLS * TS * 0.55, y: ROWS * TS * 0.7 };
  if (G)
    tg = G.focus
      ? { x: px(G.focus.x), y: px(G.focus.y) }
      : {
          // gidilen yöne biraz bakar: önü daha çok görünür
          x: px(G.player.x + (G.player.dir ? G.player.dir[0] : 0) * 0.7),
          y: px(G.player.y + (G.player.dir ? G.player.dir[1] : 0) * 0.7) - TS * 1.2,
        };
  cam.z += ((G ? G.zoomT : 1) * nitroZoom() - cam.z) * k;
  cam.x += (tg.x - cam.x) * k;
  cam.y += (tg.y - cam.y) * k;
  CX = cam.x / TS - 0.5;
  CZ = cam.y / TS - 0.5;
  setViewAngle(ang);
  S = TS * isoCfg.yakin * (1 + (cam.z - 1) * 0.5);
  // paralel izdüşüm, tam çizim açısı: çizim ekranın her yerinde gövdesine piksel piksel oturur
  const D = 60;
  kam.right = VW / 2 / S;
  kam.left = -kam.right;
  kam.top = VH / 2 / S;
  kam.bottom = -kam.top;
  kamYon.x = -Math.sin(ang);
  kamYon.z = Math.cos(ang);
  kam.position.set(CX + kamYon.x * D * Math.cos(egim), D * Math.sin(egim), CZ + kamYon.z * D * Math.cos(egim));
  kam.near = 1;
  kam.far = D * 2;
  kam.lookAt(CX, 0, CZ);
  kam.updateProjectionMatrix();
  kam.updateMatrixWorld();
  PV.multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse);
  fr.setFromProjectionMatrix(PV);
  // ışık: ekranın sol üstünden; gün saatinin rengi ışığa ve zemine çarpılır
  const L = light();
  tintC.set(L.tint || '#ffffff');
  if (L.night) tintC.lerp(suC.set(C().geceRengi), L.night); // 3D’de gece daha koyu: ışıklar parlasın
  gunes.color.set('#fff3dc').multiply(tintC);
  gunes.intensity = Math.PI * 0.62;
  gok.color.set('#fff6e4').multiply(tintC);
  gok.groundColor.set('#93a0c8').multiply(tintC);
  gok.intensity = Math.PI * 0.5;
  {
    const a = (isoCfg.aci * Math.PI) / 180;
    U.gunes.value.set(-Math.cos(a) * 0.62, 0.8, -Math.sin(a) * 0.62).normalize();
    gunes.position.set(CX - Math.cos(a) * 0.62, 0.8, CZ - Math.sin(a) * 0.62);
    gunes.target.position.set(CX, 0, CZ);
    gunes.target.updateMatrixWorld();
  }
  (sahne.background as T.Color).copy(suC.set(pal.water)).multiply(tintC);
  U.isik.value.copy(tintC);
  U.gece.value = L.night;
  U.zaman.value = t % 1000;
  evIsik.visible = L.night > 0.02;
  smoothRemotes(dt);
  zeminCiz(tintC);
  yapilariCiz(dt, t);
  isiklar.basla();
  araclariCiz(t, dt, L.night);
  sehirIsiklari(t, L.night);
  const pax = yolculariCiz(t),
    hedef = navCiz(t);
  yerCiz(t, tintC);
  aracAltiCiz(t);
  for (const [ad, q] of kumeler) if (ad.startsWith('arac')) q.saydam.bitir();
  for (const ad of OYNAK) kumeOf(ad).dolu.bitir();
  for (const q of [golgeOynak, halkalar, haleler, turistHalka]) q.bitir();
  isiklar.bitir();
  isit();
  const cizimBas = performance.now();
  R.render(sahne, kam);
  const cizimSon = performance.now();
  ustCiz(t, L, pax, hedef);
  if (G) drawMiniNav();
  // sahne hazırlığı ile ekran kartına gönderme ayrı ölçülür
  sureJs += (performance.now() - bas - (cizimSon - cizimBas) - sureJs) * 0.05;
  sureGl += (cizimSon - cizimBas - sureGl) * 0.05;
}
/** ölçüm: çizim çağrısı, üçgen, doku sayısı, çözünürlük ve kare başına işlemci süresi (ms, kayan ortalama) */
export const olcum = () => ({
  cagri: R.info.render.calls,
  ucgen: R.info.render.triangles,
  doku: R.info.memory.textures,
  geo: R.info.memory.geometries,
  olcek,
  js: +sureJs.toFixed(2),
  gl: +sureGl.toFixed(2),
});

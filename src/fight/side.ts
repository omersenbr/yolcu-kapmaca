/* ================= YANDAN DÖVÜŞ: sokak kavgası (iskeletli animasyon, tuval) =================
   Sen solda, rakip sağda; birden çok rakip sırayla gelir. İleri/geri yürü, yumruk, tekme, savun, özel.
   Rakip hamle kurarken başında sarı ! (normal) ya da kırmızı !! (ağır, savunmayı kırar) çıkar.
   Vuruş anında donma, sarsıntı, ses yazısı (PAT! ÇAT!), geri itme; nakavtta ağır çekim.
   Sayılar ECO.dovus, metinler DLG.dovus. Çizim: rig.ts. Oyunun rastgele üretecini kullanır (prototipte
   bu dövüş oynanmaz, eşitlik testi eski dövüşle koşar). */
import { DLG, ECO, MANIFEST } from '../sim/content';
import { DF, G, weapon } from '../sim/state';
import { T, clamp, esc, rnd } from '../sim/util';
import { setBubble, stopTimer, ui } from '../dialog/comic';
import { CHARS, CMOOD } from '../dialog/portraits';
import { assetUrl } from '../core/assets';
import { LOOK } from '../sim/passengers';
import type { Look } from '../sim/types';
import { bus } from '../sim/bus';
import { sfx } from '../audio/sound';
import type { FightOpts, FightResult } from './fight';
import { POSES, type Build, type Pose, type Skin, clonePose, cutHead, drawFighter, lerpPose, loadSkin } from './rig';

type St = 'intro' | 'idle' | 'walk' | 'atk' | 'block' | 'guard' | 'hurt' | 'stun' | 'dash' | 'down' | 'win' | 'wait';
interface Atk {
  kind: 'jab' | 'kick' | 'spec' | 'light' | 'heavy' | 'ekick';
  pre: string;
  hit: string;
  start: number;
  act: number;
  rec: number;
  done: boolean;
}
interface F {
  me: boolean;
  look: Look;
  x: number;
  f: number;
  hp: number;
  max: number;
  st: St;
  t: number;
  dur: number;
  atk: Atk | null;
  pose: Pose;
  bd: Build;
  head: HTMLCanvasElement | null;
  hurtHead: HTMLCanvasElement | null;
  /** parça çizimleri (yoksa düz renkli geçici çizim) */
  skin?: Skin | null;
  vx: number;
  flash: number;
  /** boştayken üst üste yediği vuruş */
  seri: number;
  think: number;
  wpn: HTMLImageElement | null;
  /** silah türü (manifest → items.weaponGeo) */
  wkind?: string;
  name: string;
  walkPh: number;
}
interface Fx {
  k: 'burst' | 'num' | 'banner' | 'star' | 'lines';
  x: number;
  y: number;
  t: number;
  life: number;
  txt?: string;
  col?: string;
  big?: boolean;
  vy?: number;
}

const vib = (ms: number | number[]) => {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {
    /* titreşim yok */
  }
};
const BG = () => (MANIFEST.ui.fight_bg ? img(assetUrl(MANIFEST.ui.fight_bg)) : null);
const ART = (l: Look) =>
  l && l.art && CHARS()[l.art] ? l.art : l === LOOK.taxi3 || l === LOOK.komsu ? 'taksici' : 'durakci';
function headUrl(l: Look, mood: string) {
  const k = l && l.sting ? 'gizli' : ART(l);
  const set = CHARS()[k];
  const m = (CMOOD[k] || {})[mood];
  return assetUrl(set[m] || set.neutral || Object.values(set)[0]);
}
function build(l: Look, glove: boolean): Build {
  const k = ART(l);
  const A = ECO.dovus.agirlik;
  return {
    belly: A[k] ?? 0.4,
    h: k === 'durakci' ? 1.04 : 1,
    shirt: (l && l.shirt) || '#6d597a',
    pants: k === 'polis' ? '#1b2a44' : k === 'tag' ? '#3a3f4b' : '#4a3f35',
    skin: (l && l.skin) || '#d9a27a',
    shoe: '#1d1a16',
    glove: glove ? '#d93636' : undefined,
  };
}
const imgCache = new Map<string, HTMLImageElement>();
function img(url: string) {
  let i = imgCache.get(url);
  if (!i) {
    i = new Image();
    i.src = url;
    imgCache.set(url, i);
  }
  return i;
}

export function sideFight(
  n: number,
  enemyLooks: Look[],
  youLook: Look,
  enemyName: string,
  opt: FightOpts,
): Promise<FightResult> {
  const C = ECO.dovus,
    X = DLG.dovus;
  const N = clamp(n, 1, 3);
  const W = weapon(),
    EW = opt.enemyWeapon,
    bonus = opt.bonus || 0,
    df = Math.sqrt(DF().fight);
  // eşya ve yardım toplanır, üst üste binince dövüş bozulmasın diye sınırlanır (dovus.carpanSinir)
  const [cMin, cMax] = C.carpanSinir;
  const youDmg = df * Math.min(cMax, 1 + bonus * 2 + (W.bonus || 0) * 3),
    foeDmg = Math.max(cMin, 1 + (EW ? EW.malus * 4 : 0) - Math.min(0.5, bonus)) / df;
  const game = G;
  return new Promise<FightResult>((res) => {
    ui.panel.className = 'panel fight side';
    ui.meter.hidden = true;
    ui.timer.hidden = true;
    ui.bubble.hidden = true;
    stopTimer();
    ui.cast.innerHTML = `<div class="sfwrap"><canvas id="sfCv"></canvas></div>`;
    const arrow = (d: number) =>
      `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="${d < 0 ? 'M26 7 L10 20 L26 33 Z' : 'M14 7 L30 20 L14 33 Z'}" fill="#fff" stroke="#141414" stroke-width="3.5" stroke-linejoin="round"/></svg>`;
    ui.answers.innerHTML = `<div class="sfctl"><div class="sfpad"><button type="button" class="sfb sf-geri" aria-label="${esc(X.tus.geri)}">${arrow(-1)}<small>${esc(X.tus.geri)}</small></button><button type="button" class="sfb sf-ileri" aria-label="${esc(X.tus.ileri)}">${arrow(1)}<small>${esc(X.tus.ileri)}</small></button></div><div class="sfact"><button type="button" class="ans sfb sf-sav"><span>${esc(X.tus.savun)}</span></button><button type="button" class="ans go punch sfb sf-yum"><span>${esc(X.tus.yumruk)}</span></button><button type="button" class="ans sfb sf-tek"><span>${esc(X.tus.tekme)}</span></button><button type="button" class="ans sfb sf-oz" disabled><span>${esc(X.tus.ozel)}</span><i></i></button></div></div>`;

    const cv = ui.cast.querySelector('canvas') as HTMLCanvasElement;
    const ctx = cv.getContext('2d')!;
    let cw = 0,
      ch = 0,
      dpr = 1;
    const size = () => {
      const w = Math.max(240, ui.cast.clientWidth);
      const h = Math.round(clamp(w * 0.78, 220, Math.max(240, innerHeight * 0.52)));
      dpr = Math.min(2.5, devicePixelRatio || 1);
      cw = w;
      ch = h;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = w + 'px';
      cv.style.height = h + 'px';
    };
    size();
    addEventListener('resize', size);

    // ---- dövüşçüler ----
    const ARENA = 9.5;
    const glove = W.id === 'gloves';
    // elde sopa/Haydar/tespih varsa yumruk eşyayla atılır, menzil uzar
    const jabReach = C.yumruk.menzil + ((C.silahMenzil && C.silahMenzil[W.id]) || 0);
    const mk = (l: Look, me: boolean, i: number): F => ({
      me,
      look: l,
      x: me ? 3.2 : 6.3 + i * 0.01,
      f: me ? 1 : -1,
      hp: me ? C.can : C.rakipCan,
      max: me ? C.can : C.rakipCan,
      st: 'intro',
      t: 0,
      dur: 0,
      atk: null,
      pose: clonePose(POSES.idle),
      bd: build(l, me && glove),
      head: null,
      hurtHead: null,
      vx: 0,
      flash: 0,
      seri: 0,
      think: 0.8,
      wpn: null,
      name: me ? X.sen : N > 1 ? enemyName + ' ' + (i + 1) : enemyName,
      walkPh: 0,
    });
    const you = mk(youLook, true, 0);
    const foes = enemyLooks.slice(0, N).map((l, i) => mk(l, false, i));
    // eldeki eşya: sopa ve Haydar ön elde, tespih elden sarkar, boks eldiveni iki yumrukta
    const arm = (a: F, id: string | undefined) => {
      if (!id || !MANIFEST.items.weapons[id]) return;
      a.wpn = img(assetUrl(MANIFEST.items.weapons[id]));
      a.wkind = id;
    };
    arm(you, W.id);
    if (EW) arm(foes[0], EW.id);
    const allyLook = opt.ally || null;
    const ally = allyLook ? mk(allyLook, true, 0) : null;
    if (ally) {
      ally.x = 1.4;
      ally.name = opt.allyName || (allyLook === LOOK.taxi2 ? 'Meslektaş' : 'Mahalleli');
    }
    let cur = 0; // sıradaki rakip
    const foe = () => foes[cur];
    // kafalar (portreden kesilir)
    const all = [you, ...foes, ...(ally ? [ally] : [])];
    Promise.all(
      all.map(async (a) => {
        a.head = await cutHead(headUrl(a.look, 'angry'));
        a.hurtHead = await cutHead(headUrl(a.look, 'hurt'));
        a.skin = await loadSkin(ART(a.look));
      }),
    ).catch(() => {});

    // ---- durum ----
    let el = 0,
      over = false,
      stop = 0,
      slow = 1,
      slowT = 0,
      shake = 0,
      hits = 0,
      parries = 0,
      combo = 0,
      best = 0,
      lastHit = -9,
      sp = 0,
      jabAlt = false,
      move = 0,
      blockHeld = false,
      blockAt = -9,
      dashCd = 0,
      allyT = C.yardimci.aralik,
      camX = 4.75,
      view = 6.4,
      introT = 0,
      phase: 'intro' | 'fight' | 'next' | 'end' = 'intro',
      nextT = 0,
      tipT = 0;
    const tip = rnd(X.ipucu);
    let lagYou = you.hp,
      lagFoe = foe().hp;
    const fxs: Fx[] = [];
    const now = () => el;
    const banner = (txt: string, life = 1.1, big = true) => fxs.push({ k: 'banner', x: 0, y: 0, t: 0, life, txt, big });
    const burst = (x: number, y: number, txt: string, col = '#ffd447', big = false) =>
      fxs.push({ k: 'burst', x, y, t: 0, life: 0.42, txt, col, big });
    const num = (x: number, y: number, v: number, col: string) =>
      fxs.push({ k: 'num', x, y, t: 0, life: 0.7, txt: String(Math.round(v)), col, vy: -1.4 });
    banner(T(X.raunt, { n: 1 }), 1.0);

    // ---- saldırı tanımları ----
    const A = (kind: Atk['kind']): Atk => {
      const R = C.rakip;
      switch (kind) {
        case 'jab':
          jabAlt = !jabAlt;
          return {
            kind,
            pre: 'idle',
            hit: jabAlt ? 'jab' : 'cross',
            start: C.yumruk.hazir,
            act: C.yumruk.vurus,
            rec: C.yumruk.toparlan,
            done: false,
          };
        case 'kick':
          return {
            kind,
            pre: 'kickUp',
            hit: 'kick',
            start: C.tekme.hazir,
            act: C.tekme.vurus,
            rec: C.tekme.toparlan,
            done: false,
          };
        case 'spec':
          return {
            kind,
            pre: 'windup',
            hit: 'special',
            start: 0.16,
            act: W.id === 'gloves' ? 0.6 : 0.14,
            rec: 0.35,
            done: false,
          };
        case 'light':
          return {
            kind,
            pre: 'windupL',
            hit: 'jab',
            start: R.hafif.kurma,
            act: R.hafif.vurus,
            rec: R.hafif.toparlan,
            done: false,
          };
        case 'heavy':
          return {
            kind,
            pre: 'windup',
            hit: 'heavy',
            start: R.agir.kurma,
            act: R.agir.vurus,
            rec: R.agir.toparlan,
            done: false,
          };
        default:
          return {
            kind,
            pre: 'kickUp',
            hit: 'kick',
            start: R.tekme.kurma,
            act: R.tekme.vurus,
            rec: R.tekme.toparlan,
            done: false,
          };
      }
    };
    const set = (a: F, st: St, dur = 0) => {
      a.st = st;
      a.t = 0;
      a.dur = dur;
      if (st !== 'atk') a.atk = null;
    };
    const free = (a: F) => a.st === 'idle' || a.st === 'walk' || a.st === 'block';
    const dist = () => Math.abs(foe().x - you.x);

    // ---- oyuncu girdisi ----
    const attack = (k: 'jab' | 'kick' | 'spec') => {
      if (phase !== 'fight' || !free(you)) return;
      if (k === 'spec') {
        if (sp < C.ozelKombo) return;
        sp = 0;
        banner(X.ozel[W.id] || X.ozel.none, 0.7, false);
        vib([20, 30, 20]);
      }
      set(you, 'atk');
      you.atk = A(k);
      // menzil dışındaysan vuruşla birlikte öne atılırsın
      const rng = k === 'jab' ? jabReach : k === 'kick' ? C.tekme.menzil : C.ozel.menzil;
      const gap = Math.abs(foe().x - you.x) - rng;
      if (gap > 0) you.vx = Math.min(gap, C.atil) * 3.9 * you.f; // vx üstel söner: toplam yol ≈ vx / 3,9
    };
    const pressBlock = (on: boolean) => {
      if (on && !blockHeld) blockAt = now();
      blockHeld = on;
    };
    const pressBack = (on: boolean) => {
      if (on) {
        // rakip hamle kuruyorsa GERİ: kaçış zıplaması
        const e = foe();
        if (phase === 'fight' && free(you) && dashCd <= 0 && e.st === 'atk' && e.atk && e.t < e.atk.start) {
          set(you, 'dash', C.kac.sure);
          you.vx = -C.kac.hiz;
          dashCd = C.kac.bekle;
        }
        move = -1;
      } else if (move < 0) move = 0;
    };
    const pressFwd = (on: boolean) => {
      if (on) move = 1;
      else if (move > 0) move = 0;
    };
    const ctl = ui.answers;
    const hold = (sel: string, fn: (on: boolean) => void) => {
      const b = ctl.querySelector(sel) as HTMLButtonElement;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.classList.add('on');
        try {
          b.setPointerCapture(e.pointerId);
        } catch (er) {
          /* yok */
        }
        fn(true);
      });
      const up = () => {
        b.classList.remove('on');
        fn(false);
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
    };
    const tap = (sel: string, fn: () => void) => {
      const b = ctl.querySelector(sel) as HTMLButtonElement;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.classList.add('on');
        setTimeout(() => b.classList.remove('on'), 120);
        fn();
      });
      // klavye ya da yardımcı teknolojiyle gelen tıklama (pointer olayı yok)
      b.addEventListener('click', (e) => {
        if (e.detail === 0) fn();
      });
    };
    hold('.sf-geri', pressBack);
    hold('.sf-ileri', pressFwd);
    hold('.sf-sav', pressBlock);
    tap('.sf-yum', () => attack('jab'));
    tap('.sf-tek', () => attack('kick'));
    tap('.sf-oz', () => attack('spec'));
    const KEYS: Record<string, [string, boolean]> = {
      arrowleft: ['b', true],
      a: ['b', true],
      arrowright: ['f', true],
      d: ['f', true],
      1: ['s', true],
      l: ['s', true],
      s: ['s', true],
      arrowdown: ['s', true],
      2: ['j', false],
      j: ['j', false],
      3: ['k', false],
      k: ['k', false],
      4: ['o', false],
      ' ': ['o', false],
    };
    const keyDown = (e: KeyboardEvent) => {
      const m = KEYS[e.key.toLowerCase()];
      if (!m || over) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (m[0] === 'b') pressBack(true);
      else if (m[0] === 'f') pressFwd(true);
      else if (m[0] === 's') pressBlock(true);
      else if (m[0] === 'j') attack('jab');
      else if (m[0] === 'k') attack('kick');
      else attack('spec');
    };
    const keyUp = (e: KeyboardEvent) => {
      const m = KEYS[e.key.toLowerCase()];
      if (!m) return;
      if (m[0] === 'b') pressBack(false);
      else if (m[0] === 'f') pressFwd(false);
      else if (m[0] === 's') pressBlock(false);
    };
    addEventListener('keydown', keyDown, true);
    addEventListener('keyup', keyUp, true);

    // ---- vuruş çözümü ----
    const gainCombo = (k = 1) => {
      combo = now() - lastHit <= C.kombo.pencere ? combo + 1 : 1;
      lastHit = now();
      best = Math.max(best, combo);
      sp = Math.min(C.ozelKombo, sp + k);
      if (combo >= 3)
        fxs.push({ k: 'banner', x: -1, y: 0, t: 0, life: 0.6, txt: T(X.kombo, { n: combo }), big: false });
    };
    const headY = (a: F) => -2.05 * a.bd.h;
    const knock = (a: F, push: number) => {
      a.vx = -a.f * push * 4;
    };
    /** oyuncunun saldırısı rakibe değdi mi */
    const youHit = (k: Atk) => {
      const e = foe();
      const R = k.kind === 'jab' ? C.yumruk : k.kind === 'kick' ? C.tekme : null;
      const OZ = C.ozel[W.id] || C.ozel.none;
      const reach = R ? (k.kind === 'jab' ? jabReach : R.menzil) : OZ.menzil || C.ozel.menzil;
      if (e.st === 'down' || dist() > reach) {
        sfx('savus'); // boşa sallama hışırtısı
        return;
      }
      let m = youDmg,
        tag = rnd(X.ses.vur),
        stun = 0,
        push = R ? R.itme : 0.7;
      const base = R ? R.hasar : OZ.hasar;
      if (e.st === 'guard' || (e.st === 'block' && k.kind === 'jab')) {
        if (k.kind !== 'jab') {
          tag = X.gardKirdi;
          stun = C.gardKirSersem;
        } else {
          m *= C.gardCarpan;
          tag = X.gard;
          push = 0.1;
        }
      } else if (e.st === 'atk' && e.atk && e.t < e.atk.start) {
        // hamle kurarken yumruk işler ama hamleyi durdurmaz; tekme ve özel keser
        if (k.kind !== 'jab') {
          m *= C.kestinCarpan;
          tag = X.kestin;
          stun = C.kesSersem;
        }
      } else if (e.st === 'atk' && e.atk && e.t > e.atk.start + e.atk.act) {
        m *= C.acikCarpan;
        tag = X.acik;
      } else if (e.st === 'stun') m *= C.sersemCarpan;
      // boştaki rakip birkaç vuruştan sonra gard alır
      if (e.st === 'idle' || e.st === 'walk') {
        if (++e.seri >= C.rakip.bostaVurus) {
          e.seri = 0;
          if (!stun) {
            setTimeout(() => {
              if (e.st === 'idle' || e.st === 'walk' || e.st === 'hurt') set(e, 'guard', C.rakip.gardSure);
            }, 160);
          }
        }
      } else if (e.st !== 'guard') e.seri = 0;
      const dmg = base * m;
      e.hp = Math.max(0, e.hp - dmg);
      hits++;
      e.flash = 1;
      const hy = headY(e) * 0.75;
      burst(e.x - e.f * 0.1, hy, tag, tag === X.gard ? '#e9e5da' : '#ffd447', k.kind !== 'jab');
      num(e.x, hy - 0.5, dmg, '#fff');
      if (tag !== X.gard) gainCombo();
      if (k.kind === 'spec') {
        stun = Math.max(stun, OZ.sersem || 0);
        fxs.push({ k: 'lines', x: e.x, y: hy, t: 0, life: 0.35 });
      }
      sfx(k.kind === 'jab' ? 'yumruk' : 'tekme');
      stop = k.kind === 'jab' ? C.donma.hafif : C.donma.agir;
      shake = k.kind === 'jab' ? 0.06 : 0.14;
      vib(k.kind === 'jab' ? 12 : 30);
      // hamle kuran rakip yerinden oynamaz (vuruşu menzilde kalsın)
      if (!(e.st === 'atk' && e.atk && e.t < e.atk.start && k.kind === 'jab')) knock(e, push);
      if (e.hp <= 0) return ko(e);
      if (tag === X.gard) {
        // gardına yumruk yağdırana hızlı karşı vuruş (sarı !)
        if (e.st === 'guard' && ++e.seri >= C.rakip.karsi.vurus) {
          e.seri = 0;
          foeStart(e, 'light');
          e.atk!.start *= C.rakip.karsi.kurma;
        }
        return;
      }
      if (stun) set(e, 'stun', stun);
      else if (!(e.st === 'atk' && e.atk && e.t < e.atk.start)) set(e, 'hurt', 0.22);
    };
    /** rakibin saldırısı */
    const foeHit = (e: F, k: Atk) => {
      const R = k.kind === 'light' ? C.rakip.hafif : k.kind === 'heavy' ? C.rakip.agir : C.rakip.tekme;
      if (dist() > R.menzil || you.st === 'down') return;
      if (you.st === 'dash' && you.t < C.kac.dokunulmaz) {
        burst(you.x, headY(you) * 0.7, X.kacti, '#bde0fe');
        return;
      }
      const parry = blockHeld && now() - blockAt <= C.savun.savus;
      let dmg = R.hasar * foeDmg,
        push = R.itme;
      if (parry) {
        // tam zamanında savunma: rakip sersemler
        parries++;
        gainCombo(2);
        set(e, 'stun', C.savun.sersem * (k.kind === 'heavy' ? 1.4 : 1));
        knock(e, 0.4);
        burst(you.x + 0.5, headY(you) * 0.7, rnd(X.savusturdun), '#bde0fe', true);
        sfx('savus');
        stop = C.donma.agir;
        shake = 0.08;
        vib(20);
        return;
      }
      if (blockHeld && you.st === 'block') {
        if (k.kind === 'heavy') {
          dmg *= C.savun.agirCarpan;
          burst(you.x + 0.3, headY(you) * 0.7, X.gardKirdi, '#ff8787', true);
          set(you, 'stun', C.savun.gardKirSersem);
        } else {
          dmg *= C.savun.carpan;
          push *= 0.5;
          burst(you.x + 0.3, headY(you) * 0.7, X.blok, '#e9e5da');
          sfx('blok');
          you.hp = Math.max(0, you.hp - dmg);
          knock(you, push);
          if (you.hp <= 0) ko(you);
          return;
        }
      } else set(you, 'hurt', k.kind === 'heavy' ? 0.42 : 0.26);
      combo = 0;
      you.hp = Math.max(0, you.hp - dmg);
      you.flash = 1;
      burst(you.x + 0.1, headY(you) * 0.75, rnd(X.ses.yedin), '#ff8787', k.kind === 'heavy');
      num(you.x, headY(you) * 0.75 - 0.5, dmg, '#ff8787');
      sfx(k.kind === 'heavy' ? 'tekme' : 'yumruk');
      stop = k.kind === 'heavy' ? C.donma.agir : C.donma.hafif;
      shake = k.kind === 'heavy' ? 0.2 : 0.09;
      vib(k.kind === 'heavy' ? 70 : 35);
      knock(you, push);
      if (you.hp <= 0) ko(you);
    };
    const ko = (a: F) => {
      set(a, 'down');
      a.vx = -a.f * 3;
      slow = 0.3;
      slowT = 0.9;
      shake = 0.25;
      vib([30, 40, 80]);
      sfx('tekme');
      banner(X.nakavt, 1.3);
      if (a.me) {
        phase = 'end';
        setTimeout(() => finish(false), 1500);
        return;
      }
      if (cur < foes.length - 1) {
        phase = 'next';
        nextT = 1.6;
      } else {
        phase = 'end';
        setTimeout(() => {
          set(you, 'win');
          banner(X.kazandinBaslik, 1.2);
        }, 700);
        setTimeout(() => finish(true), 1900);
      }
    };

    // ---- rakip yapay zekâsı ----
    /** rakip hamleye başlar; menzil dışındaysa öne atılır */
    const foeStart = (e: F, k: Atk['kind']) => {
      set(e, 'atk');
      e.atk = A(k);
      const R = k === 'light' ? C.rakip.hafif : k === 'heavy' ? C.rakip.agir : C.rakip.tekme;
      const gap = dist() - R.menzil * 0.85;
      if (gap > 0) e.vx = Math.min(gap, C.atil) * 3.9 * e.f;
    };
    const ai = (e: F, dt: number) => {
      if (!free(e)) return;
      const R = C.rakip;
      const d = dist();
      e.think -= dt;
      // yaklaş / uzaklaş
      const want = R.mesafe;
      let mv = 0;
      if (d > want + 0.12) mv = 1;
      else if (d < 0.62) mv = -1;
      const toward = you.x > e.x ? 1 : -1;
      if (mv) {
        e.x += toward * mv * C.rakipYuru * dt * (mv < 0 ? 0.6 : 1);
        e.st = 'walk';
      } else if (e.st === 'walk') e.st = 'idle';
      if (e.think > 0) return;
      e.think = R.dusun[0] + Math.random() * (R.dusun[1] - R.dusun[0]);
      if (d > 1.6) return;
      // açık veren oyuncuyu cezalandır
      const open = you.st === 'stun' || (you.st === 'atk' && you.atk && you.t > you.atk.start + you.atk.act);
      const r = Math.random();
      let k: Atk['kind'] | 'guard';
      if (open && Math.random() < R.cezalandir) k = 'light';
      else if (r < R.agirIhtimal + (blockHeld ? 0.2 : 0)) k = 'heavy';
      else if (r < R.agirIhtimal + R.gardIhtimal && d < 1.2) k = 'guard';
      else if (d > 1.12 || r < R.agirIhtimal + R.gardIhtimal + R.tekmeIhtimal) k = 'ekick';
      else k = 'light';
      if (k === 'guard') {
        set(e, 'guard', R.gardSure);
        return;
      }
      foeStart(e, k);
      if (k === 'heavy') sfx('kotu');
    };

    // ---- güncelleme ----
    const upd = (a: F, dt: number, other: F) => {
      a.t += dt;
      a.flash = Math.max(0, a.flash - dt * 5);
      // geri itme ve sürtünme
      if (a.vx) {
        a.x += a.vx * dt;
        a.vx *= Math.pow(0.02, dt);
        if (Math.abs(a.vx) < 0.05) a.vx = 0;
      }
      a.x = clamp(a.x, 0.7, ARENA - 0.7);
      // iç içe girmesinler
      if (other && other.st !== 'down' && a.st !== 'down') {
        const gap = (other.x - a.x) * a.f;
        if (gap < 0.55) a.x = other.x - a.f * 0.55;
      }
      if (a.st === 'atk' && a.atk) {
        const k = a.atk;
        if (!k.done && a.t >= k.start) {
          k.done = true;
          if (a.me) youHit(k);
          else foeHit(a, k);
          // seri yumruk (eldiven özel): birkaç vuruş daha
          if (a.me && k.kind === 'spec' && W.id === 'gloves') {
            const OZ = C.ozel.gloves;
            for (let i = 1; i < OZ.seri; i++)
              setTimeout(() => {
                if (!over && foe().st !== 'down') youHit({ ...k, kind: 'spec' });
              }, i * 110);
          }
        }
        if (a.st === 'atk' && a.t >= k.start + k.act + k.rec) set(a, 'idle');
      } else if (a.dur && a.t >= a.dur && (a.st === 'hurt' || a.st === 'stun' || a.st === 'guard' || a.st === 'dash'))
        set(a, 'idle');
      // poz hedefi
      let tp: Pose = POSES.idle,
        spd = 14;
      switch (a.st) {
        case 'walk':
          a.walkPh += dt * 7;
          tp = lerpPose(POSES.walk1, POSES.walk2, (Math.sin(a.walkPh) + 1) / 2);
          break;
        case 'atk': {
          const k = a.atk!;
          if (a.t < k.start) {
            tp = k.pre === 'windupL' ? lerpPose(POSES.idle, POSES.windup, 0.55) : POSES[k.pre];
            spd = k.kind === 'heavy' ? 7 : 18;
          } else if (a.t < k.start + k.act) {
            tp = POSES[k.hit];
            spd = 40;
            // eldiven seri yumruk: kollar sırayla
            if (k.kind === 'spec' && W.id === 'gloves' && a.me) tp = Math.floor(a.t * 18) % 2 ? POSES.jab : POSES.cross;
          } else {
            tp = POSES.idle;
            spd = 9;
          }
          break;
        }
        case 'block':
        case 'guard':
          tp = POSES.block;
          spd = 26;
          break;
        case 'hurt':
          tp = POSES.hurt;
          spd = 30;
          break;
        case 'stun':
          tp = lerpPose(POSES.stun, POSES.hurt, (Math.sin(a.t * 9) + 1) * 0.25);
          spd = 10;
          break;
        case 'dash':
          tp = POSES.dash;
          spd = 30;
          break;
        case 'down':
          tp = POSES.down;
          spd = 7;
          break;
        case 'win':
          tp = lerpPose(POSES.win, POSES.idle, (Math.sin(a.t * 8) + 1) * 0.12);
          spd = 8;
          break;
      }
      a.pose = lerpPose(a.pose, tp, 1 - Math.exp(-dt * spd));
    };

    let last = performance.now();
    const cleanup = () => {
      over = true;
      removeEventListener('keydown', keyDown, true);
      removeEventListener('keyup', keyUp, true);
      removeEventListener('resize', size);
    };
    const step = (t: number) => {
      if (over) return;
      // dövüş sürerken gün bitti ya da menüye dönüldü: döngü ve tuşlar bırakılır, sahne sürmez
      if (G !== game || (G && G.over)) return cleanup();
      if (import.meta.env.DEV) (window as any).__sf = { you, e: foe(), phase, cur, n: foes.length };
      let dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (shake > 0) shake = Math.max(0, shake - dt);
      if (stop > 0) {
        stop -= dt;
        draw();
        requestAnimationFrame(step);
        return;
      }
      if (slowT > 0) {
        slowT -= dt;
        if (slowT <= 0) slow = 1;
      }
      dt *= slow;
      el += dt;
      const e = foe();
      // giriş
      if (phase === 'intro') {
        introT += dt;
        if (introT > 1.0 && introT - dt <= 1.0) banner(X.basla, 0.7);
        if (introT > 1.5) {
          phase = 'fight';
          set(you, 'idle');
          set(e, 'idle');
        }
      } else if (phase === 'next') {
        nextT -= dt;
        if (nextT <= 0) {
          cur++;
          const n2 = foe();
          n2.x = Math.min(ARENA - 0.8, you.x + 3.2);
          set(n2, 'intro');
          lagFoe = n2.hp;
          banner(X.siradaki, 0.9);
          phase = 'intro';
          introT = 0.6;
        }
      }
      if (phase === 'fight') {
        // oyuncu hareketi ve savunma
        dashCd = Math.max(0, dashCd - dt);
        if (free(you)) {
          if (blockHeld) {
            if (you.st !== 'block') set(you, 'block');
          } else if (move) {
            you.st = 'walk';
            you.x += move * C.yuru * dt * (move < 0 ? 0.8 : 1);
          } else if (you.st !== 'idle') set(you, 'idle');
        }
        if (you.st === 'block' && !blockHeld) set(you, 'idle');
        ai(e, dt);
        // yardımcı (ekip arkadaşı ya da mahalleli) ara sıra dalar
        if (ally && e.st !== 'down') {
          allyT -= dt;
          if (allyT <= 0) {
            allyT = C.yardimci.aralik * (0.8 + Math.random() * 0.4);
            e.hp = Math.max(0, e.hp - C.yardimci.hasar);
            e.flash = 1;
            burst(e.x, headY(e) * 0.6, T(X.yardim, { ad: ally.name }), '#ffd447');
            sfx('yumruk');
            if (e.hp <= 0) ko(e);
          }
        }
        // süre
        if (el >= C.sure + 1.5) {
          phase = 'end';
          banner(X.sureBitti, 1.2);
          const left = foes.slice(cur).reduce((s, f) => s + f.hp, 0) / (foes.length * C.rakipCan);
          const win = you.hp / C.can > left;
          setTimeout(() => {
            if (win) set(you, 'win');
            else set(you, 'stun', 9);
            finish(win);
          }, 1300);
        }
      }
      upd(you, dt, e);
      upd(e, dt, you);
      for (const f of foes) if (f !== e && f.st === 'down') upd(f, dt, null as any);
      if (ally) upd(ally, dt, null as any);
      // bekleyen rakipler arkada sallanır
      for (let i = cur + 1; i < foes.length; i++) {
        const w = foes[i];
        w.pose = lerpPose(w.pose, lerpPose(POSES.idle, POSES.windup, (Math.sin(el * 3 + i) + 1) * 0.15), 0.1);
      }
      // kamera iki dövüşçünün ortası
      const want = clamp(Math.abs(you.x - e.x) + 3.4, 4.6, 6.4);
      view += (want - view) * (1 - Math.exp(-dt * 3));
      const mid = clamp((you.x + e.x) / 2, view / 2, ARENA - view / 2);
      camX += (mid - camX) * (1 - Math.exp(-dt * 4));
      // gecikmeli can çubuğu
      lagYou += (you.hp - lagYou) * (1 - Math.exp(-dt * 3));
      lagFoe += (e.hp - lagFoe) * (1 - Math.exp(-dt * 3));
      for (const x of fxs) x.t += dt / Math.max(slow, 0.3);
      for (let i = fxs.length - 1; i >= 0; i--) if (fxs[i].t >= fxs[i].life) fxs.splice(i, 1);
      tipT += dt;
      const oz = ctl.querySelector('.sf-oz') as HTMLButtonElement;
      if (oz) {
        oz.disabled = sp < C.ozelKombo;
        oz.classList.toggle('hazir', sp >= C.ozelKombo);
        (oz.querySelector('i') as HTMLElement).style.width = (100 * sp) / C.ozelKombo + '%';
      }
      draw();
      requestAnimationFrame(step);
    };

    // ---- çizim ----
    const font = (px: number) => `400 ${px}px Bangers, 'Archivo Black', system-ui, sans-serif`;
    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      // kamera iki dövüşçü yaklaştıkça yaklaşır (4,6u–6,4u görünür)
      const S = Math.min(cw / view, ch / 3.4);
      const gy = ch * 0.84;
      let sx = 0,
        sy = 0;
      if (shake > 0) {
        sx = (Math.random() - 0.5) * shake * 60;
        sy = (Math.random() - 0.5) * shake * 40;
      }
      ctx.save();
      ctx.translate(sx, sy);
      backdrop(S, gy);
      ctx.save();
      ctx.translate(cw / 2 - camX * S, gy);
      ctx.scale(S, S);
      // arkadakiler: sıradaki rakipler ve yardımcı (küçük, soluk)
      for (let i = foes.length - 1; i > cur; i--) {
        const w = foes[i];
        ctx.save();
        ctx.translate(0, -0.45);
        drawFighter(
          ctx,
          Math.min(ARENA - 0.4, foe().x + 0.9 + (i - cur) * 0.7),
          -1,
          w.pose,
          { ...w.bd, h: w.bd.h * 0.82 },
          { head: w.head, dim: 1, skin: w.skin },
        );
        ctx.restore();
      }
      if (ally) {
        ctx.save();
        ctx.translate(0, -0.45);
        drawFighter(
          ctx,
          Math.max(0.5, you.x - 1.1),
          1,
          ally.pose,
          { ...ally.bd, h: ally.bd.h * 0.82 },
          { head: ally.head, dim: 1, skin: ally.skin },
        );
        ctx.restore();
      }
      // yere serilmiş eski rakipler
      for (let i = 0; i < cur; i++) drawF(foes[i]);
      const e = foe();
      // önce saldırmayan çizilir, saldıran önde
      if (e.st === 'atk') {
        drawF(you);
        drawF(e);
      } else {
        drawF(e);
        drawF(you);
      }
      // efektler (dünya koordinatında)
      for (const x of fxs) if (x.k === 'burst' || x.k === 'num' || x.k === 'lines') fxWorld(x);
      ctx.restore();
      hud();
      for (const x of fxs) if (x.k === 'banner') fxBanner(x);
      ctx.restore();
    };
    const drawF = (a: F) => {
      const bob = a.st === 'idle' || a.st === 'block' ? Math.sin(el * 5 + (a.me ? 0 : 1.3)) * 0.015 : 0;
      const hurtHead = a.st === 'hurt' || a.st === 'stun' || a.st === 'down';
      const tel = !a.me && a.st === 'atk' && a.atk && a.t < a.atk.start ? (a.atk.kind === 'heavy' ? 2 : 1) : 0;
      const r = drawFighter(
        ctx,
        a.x,
        a.f,
        a.pose,
        a.bd,
        {
          head: (hurtHead ? a.hurtHead : a.head) || a.head,
          weapon: a.wpn,
          wkind: a.wkind,
          flash: a.flash,
          skin: a.skin,
          portraitHead: !!(a.look && a.look.sting),
        },
        bob,
      );
      const [hx, hy] = r.head;
      // telgraf: başın üstünde ! / !!
      if (tel) {
        const p = Math.min(1, a.t / Math.max(0.05, a.atk!.start));
        const pop = 1 + Math.sin(p * Math.PI) * 0.25;
        ctx.save();
        ctx.translate(hx, hy - 0.22);
        ctx.scale(pop / 100, pop / 100);
        ctx.font = font(tel === 2 ? 62 : 54);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 9;
        ctx.strokeStyle = '#141414';
        const s = tel === 2 ? '!!' : '!';
        ctx.strokeText(s, 0, 0);
        ctx.fillStyle = tel === 2 ? '#ff3b30' : '#ffd447';
        ctx.fillText(s, 0, 0);
        ctx.restore();
        if (tel === 2) {
          // ağır hamle: kırmızı halka
          ctx.save();
          ctx.strokeStyle = `rgba(255,59,48,${0.35 + 0.3 * Math.sin(el * 30)})`;
          ctx.lineWidth = 0.08;
          ctx.beginPath();
          ctx.ellipse(a.x, -1.1, 0.75, 1.25, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
      // sersem: baş üstünde dönen yıldızlar
      if (a.st === 'stun') {
        for (let i = 0; i < 3; i++) {
          const ang = el * 6 + (i * Math.PI * 2) / 3;
          star(hx + Math.cos(ang) * 0.32, hy + 0.05 + Math.sin(ang) * 0.08, 0.075);
        }
      }
      // savunma: kalkan çizgisi
      if (a.st === 'block' || a.st === 'guard') {
        ctx.save();
        ctx.strokeStyle = 'rgba(189,224,254,0.9)';
        ctx.lineWidth = 0.06;
        const a0 = (a.f > 0 ? 0 : Math.PI) - 1.2;
        ctx.beginPath();
        ctx.arc(a.x + a.f * 0.3, -1.45, 0.55, a0, a0 + 2.4);
        ctx.stroke();
        ctx.restore();
      }
    };
    const star = (x: number, y: number, r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? r * 0.45 : r,
          a = (i * Math.PI) / 5 - Math.PI / 2;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = '#ffd447';
      ctx.fill();
      ctx.lineWidth = 0.025;
      ctx.strokeStyle = '#141414';
      ctx.stroke();
    };
    const fxWorld = (x: Fx) => {
      const p = x.t / x.life;
      if (x.k === 'burst') {
        const r = (x.big ? 0.62 : 0.45) * (p < 0.25 ? 0.6 + p * 1.6 : 1);
        ctx.save();
        ctx.translate(x.x, x.y);
        ctx.rotate(-0.12);
        ctx.globalAlpha = p > 0.75 ? (1 - p) * 4 : 1;
        ctx.beginPath();
        const n = 12;
        for (let i = 0; i < n * 2; i++) {
          const rr = i % 2 ? r * 0.62 : r * (1 + ((i * 37) % 5) * 0.06),
            a = (i * Math.PI) / n;
          ctx.lineTo(Math.cos(a) * rr * 1.35, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fillStyle = x.col!;
        ctx.fill();
        ctx.lineWidth = 0.045;
        ctx.strokeStyle = '#141414';
        ctx.stroke();
        ctx.scale(0.01, 0.01);
        ctx.font = font(x.big ? 34 : 28);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#141414';
        ctx.fillText(x.txt!, 0, 2);
        ctx.restore();
      } else if (x.k === 'num') {
        ctx.save();
        ctx.translate(x.x, x.y + x.vy! * p * 0.6);
        ctx.globalAlpha = 1 - p;
        ctx.scale(0.01, 0.01);
        ctx.font = font(30);
        ctx.textAlign = 'center';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#141414';
        ctx.strokeText(x.txt!, 0, 0);
        ctx.fillStyle = x.col!;
        ctx.fillText(x.txt!, 0, 0);
        ctx.restore();
      } else if (x.k === 'lines') {
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = '#141414';
        ctx.lineWidth = 0.035;
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(x.x + Math.cos(a) * (0.7 + p), x.y + Math.sin(a) * (0.7 + p));
          ctx.lineTo(x.x + Math.cos(a) * (1.4 + p * 2), x.y + Math.sin(a) * (1.4 + p * 2));
          ctx.stroke();
        }
        ctx.restore();
      }
    };
    const fxBanner = (x: Fx) => {
      const p = x.t / x.life;
      const pop = p < 0.18 ? 0.5 + (p / 0.18) * 0.6 : p < 0.3 ? 1.1 - ((p - 0.18) / 0.12) * 0.1 : 1;
      ctx.save();
      if (x.x === -1) {
        // kombo yazısı: oyuncunun üstünde, küçük
        ctx.translate(cw * 0.26, ch * 0.3);
      } else ctx.translate(cw / 2, ch * (x.big ? 0.4 : 0.3));
      ctx.scale(pop, pop);
      ctx.rotate(-0.06);
      ctx.globalAlpha = p > 0.8 ? (1 - p) * 5 : 1;
      ctx.font = font(x.big ? Math.round(cw / 7.5) : Math.round(cw / 13));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = x.big ? 10 : 7;
      ctx.strokeStyle = '#141414';
      ctx.strokeText(x.txt!, 3, 4);
      ctx.fillStyle = '#141414';
      ctx.fillText(x.txt!, 3, 4);
      ctx.strokeText(x.txt!, 0, 0);
      ctx.fillStyle = x.big ? '#ffd447' : '#fff';
      ctx.fillText(x.txt!, 0, 0);
      ctx.restore();
    };
    /** sokak: dükkân duvarı, kepenk, durak tabelası, kaldırım (paralaks) */
    const backdrop = (_S: number, gy: number) => {
      const S = Math.min(cw / 6.4, ch / 3.9); // arka plan yakınlaşmaz (paralaks katmanı)
      const bg = BG();
      if (bg && bg.complete && bg.naturalWidth) {
        // çizili sokak: zemin çizgisi dövüşçülerin bastığı yere oturur, kamera kaydıkça yarı hızla kayar
        const H = gy / C.sahneZemin,
          W = (H * bg.naturalWidth) / bg.naturalHeight;
        const x0 = clamp((cw - W) / 2 - (camX - ARENA / 2) * S * 0.5, cw - W, 0);
        ctx.fillStyle = '#3d3a44';
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(bg, x0, 0, W, H);
        return;
      }
      const off = -(camX * S) * 0.5;
      ctx.fillStyle = '#efe0b9';
      ctx.fillRect(0, 0, cw, gy);
      // tram noktası
      ctx.fillStyle = 'rgba(0,0,0,0.07)';
      for (let y = 4; y < gy; y += 9) for (let x = ((y / 9) % 2) * 4.5; x < cw; x += 9) ctx.fillRect(x, y, 2, 2);
      ctx.save();
      ctx.translate(off % (S * 4), 0);
      for (let i = -1; i < 4; i++) {
        const bx = i * S * 4;
        // kepenk
        ctx.fillStyle = '#9aa1a6';
        ctx.fillRect(bx + S * 0.4, gy - S * 2.3, S * 2.2, S * 2.3);
        ctx.strokeStyle = '#141414';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + S * 0.4, gy - S * 2.3, S * 2.2, S * 2.3);
        ctx.lineWidth = 1;
        for (let y = gy - S * 2.2; y < gy; y += S * 0.16) {
          ctx.beginPath();
          ctx.moveTo(bx + S * 0.4, y);
          ctx.lineTo(bx + S * 2.6, y);
          ctx.stroke();
        }
        // tabela
        ctx.fillStyle = i % 2 ? '#ffc20e' : '#d93636';
        ctx.fillRect(bx + S * 0.3, gy - S * 2.9, S * 2.4, S * 0.5);
        ctx.lineWidth = 2.5;
        ctx.strokeRect(bx + S * 0.3, gy - S * 2.9, S * 2.4, S * 0.5);
        ctx.font = font(Math.round(S * 0.36));
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = i % 2 ? '#141414' : '#fff';
        ctx.fillText(X.tabela, bx + S * 1.5, gy - S * 2.64);
        // direk
        ctx.fillStyle = '#5b6168';
        ctx.fillRect(bx + S * 3.2, gy - S * 3.4, S * 0.1, S * 3.4);
        ctx.strokeRect(bx + S * 3.2, gy - S * 3.4, S * 0.1, S * 3.4);
      }
      ctx.restore();
      // kaldırım
      ctx.fillStyle = '#b9b2a3';
      ctx.fillRect(0, gy - 4, cw, ch - gy + 4);
      ctx.fillStyle = '#8d877a';
      ctx.fillRect(0, gy + (ch - gy) * 0.55, cw, (ch - gy) * 0.45);
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, gy - 4);
      ctx.lineTo(cw, gy - 4);
      ctx.moveTo(0, gy + (ch - gy) * 0.55);
      ctx.lineTo(cw, gy + (ch - gy) * 0.55);
      ctx.stroke();
      ctx.lineWidth = 1.2;
      const o2 = -(camX * S) % (S * 0.8);
      for (let x = o2; x < cw; x += S * 0.8) {
        ctx.beginPath();
        ctx.moveTo(x, gy - 4);
        ctx.lineTo(x - S * 0.15, gy + (ch - gy) * 0.55);
        ctx.stroke();
      }
    };
    const hud = () => {
      const pad = 8,
        bw = cw * 0.4,
        bh = Math.max(12, cw / 28);
      const e = foe();
      bar(pad, pad + 16, bw, bh, you.hp / you.max, lagYou / you.max, false, you.name);
      bar(cw - pad - bw, pad + 16, bw, bh, e.hp / e.max, lagFoe / e.max, true, e.name);
      // özel çubuğu
      const segs = C.ozelKombo,
        sw = (bw * 0.7) / segs;
      for (let i = 0; i < segs; i++) {
        ctx.fillStyle = i < sp ? (sp >= segs ? '#ffd447' : '#4f8ef7') : 'rgba(0,0,0,0.25)';
        ctx.fillRect(pad + i * sw, pad + 18 + bh + 4, sw - 3, 6);
        ctx.strokeStyle = '#141414';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(pad + i * sw, pad + 18 + bh + 4, sw - 3, 6);
      }
      // kalan rakipler
      for (let i = 0; i < foes.length; i++) {
        const cx = cw - pad - 7 - i * 16,
          cy = pad + 18 + bh + 8;
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fillStyle = foes[foes.length - 1 - i].st === 'down' ? 'rgba(0,0,0,0.3)' : '#d93636';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#141414';
        ctx.stroke();
      }
      // süre
      const left = Math.max(0, Math.ceil(C.sure + 1.5 - el));
      ctx.beginPath();
      ctx.arc(cw / 2, pad + 16 + bh / 2, bh * 1.25, 0, Math.PI * 2);
      ctx.fillStyle = '#fbf6ea';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#141414';
      ctx.stroke();
      ctx.font = font(Math.round(bh * 1.5));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = left <= 10 ? '#d93636' : '#141414';
      ctx.fillText(String(Math.min(left, C.sure)), cw / 2, pad + 17 + bh / 2);
      // ilk saniyelerde ipucu
      if (tipT < 6 && phase !== 'end') {
        ctx.globalAlpha = tipT > 5 ? 6 - tipT : 1;
        ctx.font = `700 ${Math.max(11, Math.round(cw / 34))}px Grandstander, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        const lines = wrap(tip, cw - 40);
        lines.forEach((l, i) => {
          const y = ch - 10 - (lines.length - 1 - i) * 15;
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#fbf6ea';
          ctx.strokeText(l, cw / 2, y);
          ctx.fillStyle = '#141414';
          ctx.fillText(l, cw / 2, y);
        });
        ctx.globalAlpha = 1;
      }
    };
    const wrap = (s: string, w: number) => {
      const out: string[] = [];
      let line = '';
      for (const word of s.split(' ')) {
        const t2 = line ? line + ' ' + word : word;
        if (ctx.measureText(t2).width > w && line) {
          out.push(line);
          line = word;
        } else line = t2;
      }
      if (line) out.push(line);
      return out;
    };
    const bar = (x: number, y: number, w: number, h: number, v: number, lag: number, right: boolean, name: string) => {
      ctx.font = font(Math.round(h * 1.25));
      ctx.textAlign = right ? 'right' : 'left';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#141414';
      ctx.strokeText(name.toLocaleUpperCase('tr-TR'), right ? x + w : x, y - 1);
      ctx.fillStyle = '#fff';
      ctx.fillText(name.toLocaleUpperCase('tr-TR'), right ? x + w : x, y - 1);
      // eğik çerçeve (dövüş oyunu çubuğu)
      const sk = h * 0.6;
      const path = () => {
        ctx.beginPath();
        if (right) {
          ctx.moveTo(x, y);
          ctx.lineTo(x + w, y);
          ctx.lineTo(x + w - sk, y + h);
          ctx.lineTo(x - sk, y + h);
        } else {
          ctx.moveTo(x, y);
          ctx.lineTo(x + w, y);
          ctx.lineTo(x + w + sk, y + h);
          ctx.lineTo(x + sk, y + h);
        }
        ctx.closePath();
      };
      path();
      ctx.fillStyle = '#3b2f2a';
      ctx.fill();
      ctx.save();
      path();
      ctx.clip();
      const fill = (val: number, col: string) => {
        const ww = (w + sk) * clamp(val, 0, 1);
        ctx.fillStyle = col;
        if (right) ctx.fillRect(x + w - ww, y, ww, h);
        else ctx.fillRect(x, y, ww, h);
      };
      fill(lag, '#fff3bf');
      fill(v, v < 0.3 ? '#ff3b30' : '#ffc20e');
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x - sk, y + 2, w + sk * 2, h * 0.28);
      ctx.restore();
      path();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#141414';
      ctx.stroke();
    };

    const finish = (win: boolean) => {
      if (over) return;
      cleanup();
      ui.answers.innerHTML = '';
      const left = foes.reduce((s, f) => s + f.hp, 0) / (foes.length * C.rakipCan);
      const chv = clamp(you.hp / C.can / (you.hp / C.can + left + 0.001), 0, 1);
      draw();
      ui.bubble.hidden = false;
      setBubble(X.baslik, T(win ? X.kazandin : X.kaybettin, { vurus: hits, savus: parries, kombo: best }));
      bus.juice(win ? 'kavgaKazandi' : 'kavgaKaybetti');
      setTimeout(
        () =>
          G === game &&
          !(G && G.over) &&
          res({ win, hits, rate: hits / Math.max(1, el), ch: chv, parries, combo: best }),
        900,
      );
    };
    requestAnimationFrame((t) => {
      last = t;
      step(t);
    });
  });
}

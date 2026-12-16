/* ================= DÖVÜŞ (yetenek): can, nefes, zamanlama =================
   Rakip saldırmadan önce belli eder: sarı “!” normal saldırı (SAVUŞ ile engellenir, tam zamanında basarsan
   savuşturulur), kırmızı “!!” ağır saldırı (yalnızca tam zamanında savuşturulur). Hamlesini kurarken tekme atarsan
   saldırısını kesersin; gard alırsa TEKME gardı kırar. Kesintisiz vuruşlar kombo yapar; kombo dolunca elindeki
   eşyanın özel hamlesi açılır. Sayılar data/ekonomi.json → dovus, metinler data/dialoglar.json → dovus.
   Oyunun rastgele üreteci kullanılır (Math.random); prototip davranışında eski VUR + çark oynanır (fight.ts). */
import { DLG, ECO } from '../sim/content';
import { $ } from '../core/dom';
import { DF, weapon } from '../sim/state';
import { T, clamp, esc, rnd } from '../sim/util';
import { setBubble, stopTimer, ui } from '../dialog/comic';
import { face } from '../dialog/portraits';
import { LOOK } from '../sim/passengers';
import type { Look } from '../sim/types';
import { bus } from '../sim/bus';
import { sfx } from '../audio/sound';
import type { FightOpts, FightResult } from './fight';

type EState = 'idle' | 'wind' | 'recover' | 'stun' | 'guard' | 'down';
interface Foe {
  i: number;
  hp: number;
  max: number;
  st: EState;
  t: number;
  heavy: boolean;
  wind: number;
  /** boşta (açık değilken) üst üste yediği vuruş: çok olursa gard alır */
  seri: number;
}

const vib = (ms: number | number[]) => {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {
    /* titreşim yok */
  }
};

export function brawl(n: number, enemyLooks: Look[], youLook: Look, enemyName: string, opt: FightOpts): Promise<FightResult> {
  const C = ECO.dovus,
    X = DLG.dovus;
  return new Promise<FightResult>((res) => {
    const N = clamp(n, 1, 3);
    const W = weapon(),
      EW = opt.enemyWeapon,
      bonus = opt.bonus || 0,
      df = Math.sqrt(DF().fight);
    const youDmg = df * (1 + bonus * 2) * (1 + (W.bonus || 0) * 3),
      foeDmg = ((1 + (EW ? EW.malus * 4 : 0)) * (1 - Math.min(0.5, bonus))) / df;
    ui.panel.className = 'panel fight brawl';
    ui.meter.hidden = true;
    ui.timer.hidden = true;
    stopTimer();
    const ally = opt.ally
      ? `<figure id="fAlly">${face(opt.ally, 'angry')}<figcaption>${esc(opt.allyName || (opt.ally === LOOK.taxi2 ? 'Meslektaş' : 'Mahalleli'))}</figcaption></figure>`
      : '';
    const foeFig = (l: Look, i: number) =>
      `<figure id="fE${i}" class="foe" data-i="${i}"><span class="tel"></span><i class="hpb"><b></b></i>${face(i === 0 && EW ? { ...l, weapon: EW.id } : l, 'angry')}<figcaption>${esc(N > 1 ? enemyName + ' ' + (i + 1) : enemyName)}</figcaption></figure>`;
    ui.cast.innerHTML = `<div class="arena"><div class="bhud"><div class="me"><span>${esc(X.sen)}</span><i class="hpb big"><b id="bHp"></b></i><i class="stb"><b id="bSt"></b></i></div><div class="kombo"><b id="bKombo"></b><i class="spb"><b id="bSp"></b></i></div><div class="tm"><b id="bTime"></b></div></div>
      <div class="fgt"><figure id="fYou">${face({ ...youLook, weapon: W.id === 'none' ? null : W.id }, 'angry')}<figcaption>${esc(X.sen)}</figcaption></figure>${ally}<div class="vs">VS</div>${enemyLooks
        .slice(0, N)
        .map(foeFig)
        .join('')}</div>
      ${W.bonus || EW ? `<div class="score" style="justify-content:center;gap:10px;flex-wrap:wrap">${W.bonus ? `<span>${esc(T(X.eldeki, { eşya: W.t, ozel: X.ozel[W.id] || X.ozel.none }))}</span>` : ''}${EW ? `<span style="color:#c92a2a">${esc(T(DLG.shop.enemyLine, { eşya: EW.t, ceza: Math.round(EW.malus * 100) }))}</span>` : ''}</div>` : ''}</div>`;
    setBubble(
      opt.who || (N > 1 ? enemyName + 'lar' : enemyName),
      (opt.note ? opt.note + ' ' : '') + (N > 1 ? T(X.coklu, { n: N }) + ' ' : '') + rnd(X.ipucu),
    );
    ui.answers.innerHTML = `<div class="bctl"><button class="ans bk-sav" type="button"><span>${esc(X.tus.savus)}</span><small>1</small></button><button class="ans go punch bk-yum" type="button"><span>${esc(X.tus.yumruk)}</span><small>2</small></button><button class="ans bk-tek" type="button"><span>${esc(X.tus.tekme)}</span><small>3</small></button><button class="ans bk-oz" type="button" disabled><span>${esc(X.tus.ozel)}</span><small>4</small></button></div>`;

    // ---- durum ----
    const foes: Foe[] = Array.from({ length: N }, (_, i) => ({
      i,
      hp: C.rakipCan,
      max: C.rakipCan,
      st: 'idle' as EState,
      t: C.ilkSaldiri + i * 0.7 + Math.random() * 0.6,
      heavy: false,
      wind: 0,
      seri: 0,
    }));
    let hp = C.can,
      st = C.nefes,
      stWait = 0,
      combo = 0,
      sp = 0,
      parryAt = -9,
      openUntil = -9,
      cd = 0,
      kickT = 0,
      target = 0,
      hits = 0,
      parries = 0,
      bestCombo = 0,
      over = false,
      freeze = 0,
      el = 0,
      allyT = 1.2;
    const t0 = performance.now();
    let last = t0;
    const alive = () => foes.filter((f) => f.st !== 'down');
    const fig = (id: string) => $(id) as HTMLElement | null;

    // ---- görsel geri bildirim ----
    const pow = (id: string, txt: string, cls = '') => {
      const f = fig(id);
      if (!f) return;
      const s = document.createElement('span');
      s.className = 'pow ' + cls;
      s.textContent = txt;
      f.appendChild(s);
      f.classList.remove('hit');
      void f.offsetWidth;
      f.classList.add('hit');
      setTimeout(() => s.remove(), 560);
    };
    const shakePanel = (strong = false) => {
      const p = ui.panel;
      p.classList.remove('bshake', 'bshake2');
      void p.offsetWidth;
      p.classList.add(strong ? 'bshake2' : 'bshake');
    };
    const flash = (cls: string) => {
      const a = ui.cast.querySelector('.arena') as HTMLElement;
      if (!a) return;
      a.classList.remove('fl-iyi', 'fl-kotu', 'fl-oz');
      void a.offsetWidth;
      a.classList.add(cls);
    };
    const draw = () => {
      ($('bHp') as HTMLElement).style.width = Math.max(0, (100 * hp) / C.can) + '%';
      ($('bSt') as HTMLElement).style.width = Math.max(0, (100 * st) / C.nefes) + '%';
      ($('bSp') as HTMLElement).style.width = Math.min(100, (100 * sp) / C.ozelKombo) + '%';
      ($('bKombo') as HTMLElement).textContent = combo > 1 ? T(X.kombo, { n: combo }) : '';
      ($('bTime') as HTMLElement).style.width = Math.max(0, 100 * (1 - el / C.sure)) + '%';
      const oz = ui.answers.querySelector('.bk-oz') as HTMLButtonElement;
      if (oz) {
        oz.disabled = sp < C.ozelKombo;
        oz.classList.toggle('hazir', sp >= C.ozelKombo);
      }
      for (const f of foes) {
        const e = fig('fE' + f.i);
        if (!e) continue;
        (e.querySelector('.hpb b') as HTMLElement).style.width = Math.max(0, (100 * f.hp) / f.max) + '%';
        e.classList.toggle('hedef', f.i === target && N > 1);
        e.classList.toggle('wind', f.st === 'wind');
        e.classList.toggle('heavy', f.st === 'wind' && f.heavy);
        e.classList.toggle('stun', f.st === 'stun');
        e.classList.toggle('guard', f.st === 'guard');
        e.classList.toggle('down', f.st === 'down');
        const tel = e.querySelector('.tel') as HTMLElement;
        tel.textContent = f.st === 'wind' ? (f.heavy ? '!!' : '!') : f.st === 'guard' ? X.gard : f.st === 'stun' ? X.sersem : '';
      }
    };
    const pickTarget = () => {
      const a = alive();
      if (!a.length) return;
      if (foes[target].st === 'down') target = a[0].i;
    };
    const spend = (c: number) => {
      if (st < c) {
        pow('fYou', X.nefesYok, 'pw-kotu');
        return false;
      }
      st -= c;
      stWait = C.nefesBekle;
      return true;
    };
    const gainCombo = () => {
      combo++;
      bestCombo = Math.max(bestCombo, combo);
      sp = Math.min(C.ozelKombo, sp + 1);
    };
    const damageFoe = (f: Foe, base: number, kind: 'yum' | 'tek' | 'oz') => {
      if (f.st === 'down') return;
      let m = youDmg,
        tag = rnd(X.ses.vur);
      if (f.st === 'guard') {
        if (kind === 'tek' || kind === 'oz') {
          f.st = 'stun';
          f.t = C.gardKirSersem;
          tag = X.gardKirdi;
        } else {
          m *= C.gardCarpan;
          tag = X.gard;
        }
      } else if (f.st === 'wind' && !f.heavy && kind !== 'yum') {
        f.st = 'stun';
        f.t = C.kesSersem;
        m *= C.kesCarpan;
        tag = X.kestin;
      } else if (f.st === 'stun') m *= C.sersemCarpan;
      else if (f.st === 'recover') m *= C.acikCarpan;
      const dmg = base * m;
      f.hp -= dmg;
      hits++;
      if (tag !== X.gard) gainCombo();
      pow('fE' + f.i, tag, tag === X.gard ? 'pw-gri' : '');
      sfx(kind === 'yum' ? 'yumruk' : 'tekme');
      freeze = kind === 'yum' ? C.donma : C.donma * 2;
      if (kind !== 'yum') shakePanel();
      if (f.hp <= 0) {
        f.hp = 0;
        f.st = 'down';
        pow('fE' + f.i, rnd(X.ses.yere), 'pw-buyuk');
        shakePanel(true);
        vib([30, 40, 60]);
        pickTarget();
      }
    };
    const hurtMe = (f: Foe) => {
      const dt = performance.now() / 1000 - parryAt;
      const win = f.heavy ? C.savusAgir : C.savus;
      if (dt <= win) {
        // tam zamanında: savuşturma
        f.st = 'stun';
        f.t = C.savusSersem;
        parries++;
        gainCombo();
        st = Math.min(C.nefes, st + C.savusNefes);
        pow('fYou', rnd(X.savusturdun), 'pw-iyi');
        flash('fl-iyi');
        sfx('savus');
        freeze = C.donma * 3;
        vib(20);
        return;
      }
      let dmg = (f.heavy ? C.agirHasar : C.hasar) * foeDmg;
      const open = performance.now() / 1000 < openUntil;
      if (open) dmg *= C.bosCarpan;
      if (st < C.maliyet.yumruk) dmg *= C.nefessizCarpan;
      if (!f.heavy && !open && dt <= C.blok) {
        dmg *= C.blokCarpan;
        pow('fYou', X.blok, 'pw-gri');
        sfx('blok');
      } else {
        combo = 0;
        pow('fYou', open ? X.bosSavus : rnd(X.ses.yedin), 'pw-kotu');
        flash('fl-kotu');
        shakePanel(f.heavy);
        sfx(f.heavy ? 'tekme' : 'yumruk');
        vib(f.heavy ? 70 : 35);
      }
      hp -= dmg;
      freeze = C.donma * (f.heavy ? 3 : 2);
    };
    const nextMove = (f: Foe) => {
      const busy = foes.filter((q) => q.st === 'wind').length;
      const r = Math.random();
      if (busy >= (Array.isArray(C.ayniAnda) ? C.ayniAnda[N - 1] : C.ayniAnda)) {
        f.st = 'idle';
        f.t = 0.3 + Math.random() * 0.4;
        return;
      }
      if (r < C.gardIhtimal) {
        f.st = 'guard';
        f.t = C.gardSure;
      } else {
        f.st = 'wind';
        f.heavy = r < C.gardIhtimal + C.agirIhtimal * (EW ? 1.5 : 1);
        f.wind = f.t = (f.heavy ? C.agirKurma : C.kurma) * (0.85 + Math.random() * 0.3);
      }
    };

    // ---- oyuncu hamleleri ----
    const act = (k: 'sav' | 'yum' | 'tek' | 'oz') => {
      if (over || cd > 0) return;
      pickTarget();
      const f = foes[target];
      if (k === 'sav') {
        if (!spend(C.maliyet.savus)) return;
        parryAt = performance.now() / 1000;
        cd = C.bekle.savus;
        // gelen hamle yokken savuşmak: kısa süre açık kalırsın (tuş ezmeye ceza)
        if (!foes.some((x) => x.st === 'wind')) openUntil = parryAt + C.bosSavus;
        fig('fYou')?.classList.add('kalk');
        setTimeout(() => fig('fYou')?.classList.remove('kalk'), 260);
      } else if (k === 'yum') {
        if (!spend(C.maliyet.yumruk)) return;
        cd = C.bekle.yumruk;
        damageFoe(f, C.yumruk, 'yum');
      } else if (k === 'tek') {
        if (!spend(C.maliyet.tekme)) return;
        cd = C.bekle.tekme;
        kickT = C.tekmeKurma;
        fig('fYou')?.classList.add('tekme');
      } else if (k === 'oz') {
        if (sp < C.ozelKombo) return;
        sp = 0;
        cd = 0.4;
        const id = W.id in C.ozel ? W.id : 'none';
        const o = C.ozel[id];
        pow('fYou', X.ozel[id] || X.ozel.none, 'pw-buyuk');
        flash('fl-oz');
        shakePanel(true);
        vib([20, 30, 20, 30, 60]);
        const list = o.hepsi ? alive() : [f];
        for (let h = 0; h < (o.seri || 1); h++)
          setTimeout(
            () => {
              for (const q of list) {
                damageFoe(q, o.hasar, 'oz');
                if (o.sersem && q.st !== 'down') {
                  q.st = 'stun';
                  q.t = o.sersem;
                }
              }
              draw();
            },
            h * 110,
          );
      }
      draw();
    };
    const keys = (e: KeyboardEvent) => {
      // 1–4 tuşları genel klavye işleyicisinde düğmelere basar (input.ts); burada J K L ve boşluk
      const m = { j: 'sav', k: 'yum', l: 'tek', ' ': 'oz' }[e.key.toLowerCase()];
      if (m) {
        e.preventDefault();
        act(m as any);
      }
    };
    document.addEventListener('keydown', keys);
    const bind = (sel: string, k: any) => {
      const b = ui.answers.querySelector(sel) as HTMLElement;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        act(k);
      });
      b.addEventListener('click', (e) => {
        if (!(e as MouseEvent).detail) act(k);
      });
    };
    bind('.bk-sav', 'sav');
    bind('.bk-yum', 'yum');
    bind('.bk-tek', 'tek');
    bind('.bk-oz', 'oz');
    // birden çok rakip: dokunduğun rakip hedef olur
    ui.cast.querySelectorAll('.foe').forEach((e) =>
      e.addEventListener('pointerdown', () => {
        const i = +(e as HTMLElement).dataset.i;
        if (foes[i].st !== 'down') target = i;
        draw();
      }),
    );

    const finish = (win: boolean) => {
      over = true;
      document.removeEventListener('keydown', keys);
      ui.answers.innerHTML = '';
      const foeLeft = foes.reduce((s, f) => s + f.hp, 0) / (N * C.rakipCan);
      const ch = clamp(hp / C.can / (hp / C.can + foeLeft + 0.001), 0, 1);
      setBubble(X.baslik, T(win ? X.kazandin : X.kaybettin, { vurus: hits, savus: parries, kombo: bestCombo }));
      bus.juice(win ? 'kavgaKazandi' : 'kavgaKaybetti');
      setTimeout(() => res({ win, hits, rate: hits / Math.max(1, el), ch, parries, combo: bestCombo }), 900);
    };

    const step = () => {
      if (over) return;
      const now = performance.now();
      let dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (freeze > 0) {
        // vuruş anında kısa donma (hitstop)
        freeze -= dt;
        requestAnimationFrame(step);
        return;
      }
      el += dt;
      cd = Math.max(0, cd - dt);
      if (stWait > 0) stWait -= dt;
      else st = Math.min(C.nefes, st + C.nefesDolum * dt);
      if (kickT > 0) {
        kickT -= dt;
        if (kickT <= 0) {
          fig('fYou')?.classList.remove('tekme');
          pickTarget();
          damageFoe(foes[target], C.tekme, 'tek');
        }
      }
      if (opt.ally) {
        allyT -= dt;
        if (allyT <= 0) {
          allyT = C.yardimci.aralik * (0.8 + Math.random() * 0.4);
          const a = alive();
          if (a.length) {
            const f = rnd(a);
            f.hp -= C.yardimci.hasar;
            pow('fE' + f.i, rnd(X.ses.vur));
            if (f.hp <= 0) {
              f.hp = 0;
              f.st = 'down';
              pickTarget();
            }
          }
        }
      }
      for (const f of foes) {
        if (f.st === 'down') continue;
        f.t -= dt;
        if (f.t > 0) continue;
        if (f.st === 'wind') {
          hurtMe(f);
          if (f.st === 'wind') {
            f.st = 'recover';
            f.t = C.acik;
          }
        } else if (f.st === 'recover' || f.st === 'stun' || f.st === 'guard') {
          f.st = 'idle';
          f.t = C.ara * (0.7 + Math.random() * 0.6) * (N > 1 ? 1.3 : 1);
        } else nextMove(f);
      }
      draw();
      if (hp <= 0) return finish(false);
      if (!alive().length) return finish(true);
      if (el >= C.sure) {
        const foeLeft = foes.reduce((s, f) => s + f.hp, 0) / (N * C.rakipCan);
        return finish(hp / C.can > foeLeft);
      }
      requestAnimationFrame(step);
    };
    draw();
    requestAnimationFrame(step);
  });
}

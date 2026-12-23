// <auto-imports>
import { DLG, ECO } from './content';
import { DF, G, mods } from './state';
import { T, dist } from './util';
import { DIRS, RADARS, isRoad, tch } from './grid';
import { fleeDir, startChase } from './ai';
import { mkEnt } from './entities';
import { bfs, randFar, randNear } from './pathfinding';
import { bus } from './bus';
import { cinematic, fx, nitro, toggleDrive } from './game';
import { setWant } from './movement';
import type { Ent, Pax } from './types';
import { kasa } from './fis';
import { gizli, yetenek } from './yetenek';
// </auto-imports>
/* ================= ODA: çok oyunculu altyapı (sunucusuz, botlarla) =================
   Bir oda 30 koltuktur; her koltuğun rolü (taksici, Tag’ci, polis), aracı, kasası ve durumu vardır.
   Koltuğu süren “denetleyici”: insan (bu telefon), bot ya da ileride ağdan gelen uzak oyuncu.
   Hepsi aynı komutları verir (yön, nitro, dur, çevirme); oda bu komutları her karede uygular.
   Sunucu geldiğinde bu dosya sunucuda koşacak, botların yerine gerçek oyuncular oturacak.
   Odanın kendi kararları (botlar, yakalamalar) tohumlu rastgele üreteçle verilir. */

export type RRole = 'taxi' | 'tag' | 'police';
export type Ctrl = 'human' | 'bot' | 'remote';
export type Durum = 'surus' | 'sorgu' | 'kavga' | 'hapis' | 'bagli';
export type Cmd = { t: 'yon'; d: number[] } | { t: 'nitro' } | { t: 'dur' } | { t: 'cevirme' } | { t: 'yetenek' };

export interface Seat {
  id: number;
  ad: string;
  rol: RRole;
  ctrl: Ctrl;
  ent: Ent;
  para: number;
  teslim: number;
  yakalama: number;
  yakalandi: number;
  durum: Durum;
  durumT: number;
  want: number[] | null;
  nitro: number;
  nitroCD: number;
  hiz: number;
  radarCD: number;
  dusunT: number;
  goal: [number, number] | null;
  cevirmeCD: number;
}
export interface Cevirme {
  x: number;
  y: number;
  t: number;
  sahip: Seat;
}
export interface Room {
  duzen: string;
  seed: number;
  rng: () => number;
  seats: Seat[];
  me: Seat;
  q: { s: number; c: Cmd }[];
  cevirmeler: Cevirme[];
  saat: number;
}
export interface RoomOpts {
  duzen: string;
  ad: string;
  seed?: number;
}

/** küçük ve hızlı tohumlu üreteç (mulberry32): aynı tohum aynı oda */
export function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const ODA = () => ECO.oda;
export const layouts = () => ODA().duzenler as { id: string; taxi: number; tag: number; police: number }[];
export const layoutOf = (id: string) =>
  layouts().find((l) => l.id === id) || layouts().find((l) => l.id === ODA().varsayilan);
/** düzende o rol için yer var mı (insan oyuncu dahil) */
export const slotsFor = (id: string, rol: RRole) => layoutOf(id)[rol] || 0;

const R = () => G.room as Room;
const pick = <X>(a: X[], rng: () => number) => a[Math.floor(rng() * a.length)];
const ENT_KIND: Record<RRole, Ent['kind']> = { taxi: 'taxi', tag: 'tag', police: 'police' };

/** odayı kur: insan koltuğu G.player, kalan yerler bot. newGame’in sonunda çağrılır. */
export function buildRoom(o: RoomOpts) {
  const seed = o.seed ?? Math.floor(Math.random() * 2 ** 31);
  const rng = mulberry32(seed),
    L = layoutOf(o.duzen),
    me = G.role as RRole;
  // bot adları rolüne göre (polis adı taksiciye düşmesin), karışık sırayla
  const names: Record<string, string[]> = {};
  for (const k of Object.keys(DLG.oda.botAdlari)) {
    const a = DLG.oda.botAdlari[k].slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    names[k] = a;
  }
  const room: Room = { duzen: L.id, seed, rng, seats: [], me: null, q: [], cevirmeler: [], saat: 0 };
  const seat = (rol: RRole, ctrl: Ctrl, ent: Ent, ad: string): Seat => {
    const s: Seat = {
      id: room.seats.length,
      ad,
      rol,
      ctrl,
      ent,
      para: 0,
      teslim: 0,
      yakalama: 0,
      yakalandi: 0,
      durum: 'surus',
      durumT: 0,
      want: null,
      nitro: 0,
      nitroCD: 0,
      hiz: ODA().bot.hizMin + rng() * (ODA().bot.hizMax - ODA().bot.hizMin),
      radarCD: 0,
      dusunT: rng() * ODA().bot.dusunSn,
      goal: null,
      cevirmeCD: ctrl === 'human' ? 0 : rng() * ODA().polis.cevirmeCD,
    };
    ent.seat = s;
    room.seats.push(s);
    return s;
  };
  room.me = seat(me, 'human', G.player, o.ad || DLG.oda.sen);
  for (const rol of ['taxi', 'tag', 'police'] as RRole[]) {
    const n = (L[rol] || 0) - (rol === me ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const t = randFar(10),
        e = mkEnt(ENT_KIND[rol], t[0], t[1]);
      if (rol === 'tag') e.spr = 'tag' + (1 + Math.floor(rng() * 5));
      if (rol === 'police') e.spr = rng() < 0.5 ? 'police1' : 'police2';
      G.ents.push(e);
      const nm = names[rol];
      seat(rol, 'bot', e, nm[i % nm.length] + (i >= nm.length ? ' ' + (1 + Math.floor(i / nm.length)) : ''));
    }
  }
  G.room = room;
  return room;
}

/* ---- komutlar: insan, bot ve uzak oyuncu aynı yoldan ---- */
export function issue(s: Seat, c: Cmd) {
  R().q.push({ s: s.id, c });
}
/** bu telefonun girdisi: odada kuyruğa, odasız oyunda doğrudan uygulanır */
export function cmd(c: Cmd) {
  if (G && G.room) issue(G.room.me, c);
  else applyHuman(c);
}
function applyHuman(c: Cmd) {
  if (c.t === 'yon') setWant(c.d);
  else if (c.t === 'nitro') nitro();
  else if (c.t === 'dur') toggleDrive();
  else if (c.t === 'cevirme') placeCevirme(G.room && G.room.me);
  else if (c.t === 'yetenek') yetenek();
}
function apply(s: Seat, c: Cmd) {
  if (s.ctrl === 'human') return applyHuman(c);
  if (s.durum !== 'surus') return;
  if (c.t === 'yon') s.want = c.d;
  else if (c.t === 'nitro') {
    if (s.nitroCD <= 0) {
      s.nitro = 2.2;
      s.nitroCD = 9;
    }
  } else if (c.t === 'cevirme') placeCevirme(s);
}
function drain() {
  const r = R();
  if (!r.q.length) return;
  const q = r.q;
  r.q = [];
  for (const m of q) apply(r.seats[m.s], m.c);
}

/* ---- çevirme (polis): yolcu taşıyan Tag üstünden geçerse yakalanır ---- */
export function placeCevirme(s: Seat | null) {
  if (!s || s.rol !== 'police' || !G.room) return false;
  const P = ODA().polis;
  if (s.cevirmeCD > 0) {
    if (s.ctrl === 'human') bus.toast(DLG.oda.polis.cevirme + ': ' + Math.ceil(s.cevirmeCD) + ' sn', true);
    return false;
  }
  const x = Math.round(s.ent.x),
    y = Math.round(s.ent.y);
  if (!isRoad(x, y)) return false;
  s.cevirmeCD = P.cevirmeCD;
  R().cevirmeler.push({ x, y, t: P.cevirmeSn, sahip: s });
  if (s.ctrl === 'human') bus.toast(DLG.oda.polis.cevirmeKuruldu);
  return true;
}
export const cevirmeHazir = () => (G && G.room && G.room.me.rol === 'police' ? Math.max(0, G.room.me.cevirmeCD) : 0);

/* ---- hareket kancaları (movement.ts) ---- */
/** koltuklu aracın sonraki yönü: bot ise önce beyni düşünür, sonra istenen yön kavşakta uygulanır */
export function seatDir(e: Ent, cx: number, cy: number): number[] | null {
  const s = e.seat as Seat;
  if (s.ctrl === 'bot') brain(s, cx, cy);
  const w = s.want;
  if (w && isRoad(cx + w[0], cy + w[1])) {
    s.want = null;
    return w;
  }
  if (e.dir && isRoad(cx + e.dir[0], cy + e.dir[1])) return e.dir;
  const opts = DIRS.filter((v) => isRoad(cx + v[0], cy + v[1]));
  return opts.length ? pick(opts, R().rng) : null;
}
export function seatSpeed(e: Ent) {
  const s = e.seat as Seat,
    tt = tch(Math.round(e.x), Math.round(e.y)),
    rf = tt === 'A' || tt === 'K' || tt === 'T' ? 1.35 : tt === 'c' ? 1.12 : 1;
  return 4.5 * DF().world * mods().speedMul * rf * s.hiz * (s.nitro > 0 ? 1.65 : 1);
}

/* ---- bot beyni: hedef seç, A* ile ilk adımı bul ---- */
function paxGoal(e: Ent, cx: number, cy: number): [number, number] | null {
  if (e.targetP && e.targetP.state === 'wait' && e.targetP.claim === e) return [e.targetP.x, e.targetP.y];
  e.targetP = null;
  let best: Pax = null,
    bd = ODA().bot.yolcuMenzil;
  for (const p of G.pax)
    if (p.state === 'wait' && !p.claim) {
      const d = Math.abs(p.x - cx) + Math.abs(p.y - cy);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
  if (!best) return null;
  best.claim = e;
  e.targetP = best;
  return [best.x, best.y];
}
function brain(s: Seat, cx: number, cy: number) {
  const e = s.ent,
    r = R();
  if (s.rol === 'tag') {
    const th = threatOf(e);
    if (th) {
      e.threat = th;
      s.want = fleeDir(e, cx, cy);
      if (dist(th, e) < ODA().bot.nitroMenzil) apply(s, { t: 'nitro' });
      return;
    }
    e.threat = null;
  }
  let goal: [number, number] | null = null;
  if (e.chase && e.target) {
    goal = [Math.round(e.target.tx), Math.round(e.target.ty)];
    if (dist(e.target, e) < ODA().bot.nitroMenzil) apply(s, { t: 'nitro' });
  } else if (s.rol !== 'police') goal = e.carry ? [e.carry.dx, e.carry.dy] : paxGoal(e, cx, cy);
  if (!goal) {
    if (!s.goal || (s.goal[0] === cx && s.goal[1] === cy)) s.goal = randNear(cx, cy, 30) as [number, number];
    goal = s.goal;
  }
  const d = bfs(cx, cy, goal[0], goal[1]);
  if (d) s.want = d;
  else {
    s.goal = null;
    const opts = DIRS.filter((v) => isRoad(cx + v[0], cy + v[1]));
    s.want = opts.length ? pick(opts, r.rng) : null;
  }
}
/** Tag’ciyi kovalayan en yakın araç (kaçış menzilinde) */
function threatOf(e: Ent): Ent | null {
  let best: Ent = null,
    bd = ODA().bot.kacisMenzil;
  for (const x of G.ents)
    if (x.chase && x.target === e) {
      const d = dist(x, e);
      if (d < bd) {
        bd = d;
        best = x;
      }
    }
  return best;
}
const free = (e: Ent) => !e.seat || (e.seat as Seat).durum === 'surus';
const carrying = (e: Ent) => !!e.carry;
/** taksici ve polis botları her yarım saniyede bir çevresine bakar: kovalanacak biri var mı */
function think(s: Seat) {
  const e = s.ent,
    B = ODA().bot,
    r = R(),
    P = G.player;
  if (e.chase || e.stun > 0) return;
  if (s.rol === 'taxi' && !e.carry) {
    let best: Ent = null,
      bd = B.avMenzil;
    for (const t of G.ents) {
      if (t.kind !== 'tag' || t === e || !free(t)) continue;
      // Tag’ci yolcu taşırken görülür; NPC Tag açığa çıkmışsa (yolcu alırken görüldü) de kovalanır
      const seen = t.revealed > 0 || (carrying(t) && dist(t, e) < B.gorusMenzil);
      if (!seen) continue;
      if (t === P && (G.busy || G.invuln > 0 || gizli())) continue;
      const d = dist(t, e);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    if (best) startChase(e, best);
  } else if (s.rol === 'police') {
    let best: Ent = null,
      bd = B.avMenzil;
    for (const t of G.ents) {
      if (t === e || !free(t) || t.kind === 'police') continue;
      if (t === P && (G.busy || G.invuln > 0 || gizli())) continue;
      const d = dist(t, e);
      if (d >= bd) continue;
      const kavgaci = t.kind === 'taxi' && (t === P ? G.fightT > 0 : t.kavgaT > G.clock);
      const supheli = t.kind === 'tag' && carrying(t) && d < B.gorusMenzil && r.rng() < B.polisSupheSans;
      if (kavgaci || supheli) {
        bd = d;
        best = t;
      }
    }
    if (best) startChase(e, best);
    else if (r.rng() < B.cevirmeSans && tch(Math.round(e.x), Math.round(e.y)) === 'c') apply(s, { t: 'cevirme' });
  }
}

/* ---- durumlar: kısa (sorgu, kavga: araç donar) ve uzun (hapis, bağlı: araç şehirden çıkar) ---- */
function setDurum(s: Seat, d: Durum, sn: number) {
  s.durum = d;
  s.durumT = sn;
  const e = s.ent;
  e.chase = false;
  e.target = null;
  if (d === 'sorgu' || d === 'kavga') e.stun = sn;
}
/** bot koltuğu şehirden çıkar (nezaret / otopark); süre dolunca yeni yerde döner */
function seatOut(s: Seat, d: 'hapis' | 'bagli', ceza: number) {
  const e = s.ent;
  if (e.carry) {
    G.pax = G.pax.filter((q) => q !== e.carry);
    e.carry = null;
  }
  if (e.targetP) {
    e.targetP.claim = null;
    e.targetP = null;
  }
  s.para -= ceza;
  s.yakalandi++;
  setDurum(s, d, d === 'hapis' ? ODA().hapisSn : ODA().bagliSn);
  G.ents = G.ents.filter((x) => x !== e);
}
function seatBack(s: Seat) {
  const e = s.ent,
    t = randFar(10);
  Object.assign(e, {
    x: t[0],
    y: t[1],
    tx: t[0],
    ty: t[1],
    moving: false,
    stun: 0,
    chase: false,
    target: null,
    flee: false,
  });
  e.revealed = 0;
  s.goal = null;
  s.want = null;
  if (!G.ents.includes(e)) G.ents.push(e);
}
const bagliCeza = (para: number) => Math.max(ODA().bagliCezaMin, Math.round(Math.max(0, para) * ODA().bagliCezaOran));
const near = (a: Ent) => dist(a, G.player) < 12;
const say = (k: string, v: Record<string, string>) => bus.toast(T(DLG.oda.olay[k], v));
const nameOf = (e: Ent) => (e.seat ? (e.seat as Seat).ad : DLG.oda.roller[e.kind]);
/** NPC aracını şehirden çıkarıp yerine yenisini getirir */
function npcGone(t: Ent) {
  if (t.carry) G.pax = G.pax.filter((q) => q !== t.carry);
  t.carry = null;
  G.ents = G.ents.filter((x) => x !== t);
  G.respawns.push({ kind: t.kind, t: 6 });
}

/* ---- botlar arası temas: taksici Tag’i yakalar, polis bağlar ya da gözaltına alır ---- */
function contact(e: Ent, t: Ent) {
  const r = R(),
    B = ODA().bot,
    s = e.seat as Seat;
  e.chase = false;
  e.target = null;
  if (s.rol === 'taxi' && t.kind === 'tag') {
    G.clouds.push({ x: (e.x + t.x) / 2, y: (e.y + t.y) / 2, t: 1.8 });
    const real = carrying(t) && !t.innocent;
    if (real && r.rng() < B.yakalaSans) {
      // dayak: Tag yolcusunu kaybeder, taksici prim alır ama kavga izi kalır (polis peşine düşebilir)
      if (t.carry) G.pax = G.pax.filter((q) => q !== t.carry);
      t.carry = null;
      if (t.seat) {
        (t.seat as Seat).para -= ODA().dayakKayip;
        (t.seat as Seat).yakalandi++;
        setDurum(t.seat as Seat, 'kavga', ODA().kavgaSn);
      } else t.stun = 3;
      setDurum(s, 'kavga', ODA().kavgaSn);
      s.para += ODA().taksiBonus;
      s.yakalama++;
      e.kavgaT = G.clock + ODA().kavgaIzSn;
      if (near(e)) say('tagYakalandi', { taksi: s.ad, tag: nameOf(t) });
    } else {
      e.stun = 2;
      t.revealed = 0;
      if (t.seat) setDurum(t.seat as Seat, 'sorgu', ODA().sorguSn);
      if (near(e) && real) say('tagKacti', { taksi: s.ad, tag: nameOf(t) });
    }
    return;
  }
  if (s.rol === 'police') {
    const P = ODA().polis;
    if (t.kind === 'tag' && carrying(t)) {
      if (r.rng() < B.baglaSans) {
        s.para += P.baglaOdul;
        s.yakalama++;
        if (t.seat) seatOut(t.seat as Seat, 'bagli', bagliCeza((t.seat as Seat).para));
        else npcGone(t);
        if (near(e)) say('baglandi', { polis: s.ad, tag: nameOf(t) });
      } else {
        s.para += P.cezaOdul;
        if (t.seat) {
          (t.seat as Seat).para -= P.cezaOdul;
          setDurum(t.seat as Seat, 'sorgu', ODA().sorguSn);
        }
        setDurum(s, 'sorgu', ODA().sorguSn);
      }
    } else if (t.kind === 'taxi' && t.kavgaT > G.clock) {
      s.para += P.gozaltiOdul;
      s.yakalama++;
      t.kavgaT = 0;
      if (t.seat) seatOut(t.seat as Seat, 'hapis', ODA().hapisCeza);
      else npcGone(t);
      if (near(e)) say('gozalti', { polis: s.ad, taksi: nameOf(t) });
    }
  }
}

/* ---- insan oyuncu yakalandı (sahne “hapis” ya da “bağlandı” ile bitti): maç bitmez, ceza ve bekleme ---- */
export function roomOut(why: 'hapis' | 'baglandi' | 'ruhsat') {
  const r = R(),
    s = r.me,
    P = G.player;
  const ceza = why === 'hapis' ? ODA().hapisCeza : bagliCeza(G.money),
    sn = why === 'hapis' ? ODA().hapisSn : ODA().bagliSn;
  kasa('ceza', -ceza);
  s.yakalandi++;
  // seni kovalayan polis koltukları ödülü alır
  for (const x of r.seats)
    if (x.rol === 'police' && x.ent.chase && x.ent.target === P) {
      x.para += why === 'hapis' ? ODA().polis.gozaltiOdul : ODA().polis.baglaOdul;
      x.yakalama++;
    }
  if (P.carry) {
    G.pax = G.pax.filter((q) => q !== P.carry);
    P.carry = null;
  }
  for (const e of G.ents)
    if (e.chase && e.target === P) {
      e.chase = false;
      e.target = null;
    }
  G.fightT = 0;
  G.gizliT = 0;
  G.taramaT = 0;
  G.sonraOlay = null;
  G.iade = null;
  G.suc = null;
  G.cine = null;
  G.paused = false;
  G.focus = null;
  G.zoomT = 1;
  G.busy = true;
  G.out = { why, t: sn };
  P.stun = 1e9;
  s.durum = why === 'hapis' ? 'hapis' : 'bagli';
  s.durumT = sn;
  bus.toast(T(DLG.oda.out[why], { sn, ceza }), true);
  bus.hud();
}
function meBack() {
  const P = G.player,
    t = randFar(10),
    s = R().me;
  Object.assign(P, { x: t[0], y: t[1], tx: t[0], ty: t[1], moving: false, stun: 0, dir: null });
  G.out = null;
  G.busy = false;
  G.invuln = ODA().donusKorumaSn;
  s.durum = 'surus';
  s.durumT = 0;
  bus.toast(DLG.oda.dondun);
  bus.hud();
}
/** insan taksici bir bot Tag’ciyi yakaladı (sorgu sahnesinden): bot dayak yer, şehirde kalır */
export function seatBeaten(t: Ent) {
  const s = t.seat as Seat;
  if (!s) return;
  s.para -= ODA().dayakKayip;
  s.yakalandi++;
  R().me.yakalama++;
  setDurum(s, 'kavga', ODA().kavgaSn);
}
/** insan polis bir koltuğu yakaladı */
export function seatCaught(t: Ent, d: 'hapis' | 'bagli') {
  const s = t.seat as Seat;
  R().me.yakalama++;
  if (!s) return npcGone(t);
  seatOut(s, d, d === 'hapis' ? ODA().hapisCeza : bagliCeza(s.para));
}
/** insan Tag’ci kavgayı kaybetti: seni kovalayan taksi koltukları prim alır */
export function creditChasers(chasers: Ent[]) {
  if (!G.room) return;
  for (const e of chasers)
    if (e.seat) {
      (e.seat as Seat).para += ODA().taksiBonus;
      (e.seat as Seat).yakalama++;
    }
}
/** radar (insanın nitrosu): yakındaki polis koltuğu cezadan pay alır */
export function radarShare(fine: number) {
  if (!G.room) return;
  const P = G.player,
    pol = R().seats.find(
      (x) =>
        x.rol === 'police' && x.ctrl !== 'human' && x.durum === 'surus' && dist(x.ent, P) < ODA().polis.radarMenzil,
    );
  if (pol) pol.para += Math.round(fine * ODA().polis.radarPay);
}

/* ---- insan polisin teması (update.ts çağırır; sahneler dialog/policeScenes.ts) ---- */
export function policeCollide() {
  const P = G.player;
  if (G.busy || G.invuln > 0) return;
  for (const e of G.ents) {
    if (e === P || dist(e, P) >= 0.7 || !free(e)) continue;
    if ((e.copCD || 0) > G.clock) continue;
    if (e.kind === 'tag') {
      e.copCD = G.clock + ODA().polis.ayniAracCD;
      if (e.carry) {
        if (e.innocent === undefined) e.innocent = R().rng() < ODA().polis.masumOran;
        if (e.seat) setDurum(e.seat as Seat, 'sorgu', 30);
        else e.stun = 30;
        cinematic((P.x + e.x) / 2, (P.y + e.y) / 2, 0.6, 'policeStop', e);
      } else {
        e.stun = 1;
        bus.toast(DLG.oda.polis.bosArac);
      }
      return;
    }
    if (e.kind === 'taxi' && e.kavgaT > G.clock) {
      e.copCD = G.clock + ODA().polis.ayniAracCD;
      if (e.seat) setDurum(e.seat as Seat, 'sorgu', 30);
      else e.stun = 30;
      cinematic((P.x + e.x) / 2, (P.y + e.y) / 2, 0.6, 'policeArrest', e);
      return;
    }
  }
}
/** polis sahnesi bitti: sorgudaki aracı serbest bırak */
export function releaseStop(e: Ent) {
  e.stun = 0;
  if (e.seat && (e.seat as Seat).durum === 'sorgu') {
    (e.seat as Seat).durum = 'surus';
    (e.seat as Seat).durumT = 0;
  }
}

/* ---- her kare ---- */
export function roomTick(w: number) {
  const r = R();
  r.saat += w;
  drain();
  const P = G.player,
    me = r.me;
  me.para = G.money;
  if (G.out) {
    G.out.t -= w;
    me.durumT = Math.max(0, G.out.t);
    if (G.out.t <= 0) meBack();
  } else me.durum = G.busy ? (G.fightT > 0 ? 'kavga' : 'sorgu') : 'surus';
  for (const s of r.seats) {
    if (s.cevirmeCD > 0) s.cevirmeCD -= w;
    if (s.ctrl === 'human') continue;
    const e = s.ent;
    if (s.nitro > 0) s.nitro -= w;
    if (s.nitroCD > 0) s.nitroCD -= w;
    if (s.durum !== 'surus') {
      s.durumT -= w;
      if (s.durumT <= 0) {
        if (s.durum === 'hapis' || s.durum === 'bagli') seatBack(s);
        s.durum = 'surus';
        e.stun = 0;
      }
      continue;
    }
    if (s.ctrl === 'bot') {
      s.dusunT -= w;
      if (s.dusunT <= 0) {
        s.dusunT += ODA().bot.dusunSn;
        think(s);
      }
    }
    // radar: botlar da nitroyla radara girince ceza yer; yakındaki insan polis pay alır
    if (s.nitro > 0 && s.radarCD < G.clock) {
      const cx = Math.round(e.x),
        cy = Math.round(e.y);
      if (RADARS.some((q) => Math.abs(q[0] - cx) + Math.abs(q[1] - cy) <= 2)) {
        const PP = ODA().polis;
        s.radarCD = G.clock + 6;
        s.para -= PP.radarCeza;
        if (G.role === 'police' && !G.out && dist(e, P) < PP.radarMenzil) {
          const pay = Math.round(PP.radarCeza * PP.radarPay);
          kasa('bahsis', pay);
          fx(P.x, P.y, '+₺' + pay, '#2f9e44');
          bus.toast(T(DLG.oda.polis.radarPay, { ad: s.ad, pay }));
          bus.hud();
        }
      }
    }
    // temas: kovaladığı araca değdi (hedef insan oyuncuysa sahneyi update.ts açar)
    if (e.chase && e.target && e.target !== P && dist(e, e.target) < 0.7 && free(e.target) && G.ents.includes(e.target))
      contact(e, e.target);
  }
  // çevirmeler
  for (const c of r.cevirmeler) {
    c.t -= w;
    for (const t of G.ents) {
      if (t.kind !== 'tag' || !t.carry || !free(t)) continue;
      if (Math.abs(t.x - c.x) > 0.5 || Math.abs(t.y - c.y) > 0.5) continue;
      if (t === P) {
        if (G.busy || G.invuln > 0 || gizli()) continue;
        c.t = 0;
        cinematic(P.x, P.y, 0.6, 'tagVsPolice', true);
        break;
      }
      c.t = 0;
      const odul = ODA().polis.baglaOdul;
      c.sahip.yakalama++;
      if (c.sahip.ctrl === 'human') {
        kasa('bahsis', odul);
        fx(P.x, P.y, '+₺' + odul, '#2f9e44');
        bus.toast(T(DLG.oda.polis.cevirmeYakaladi, { odul }));
        bus.juice('teslim');
        bus.hud();
      } else c.sahip.para += odul;
      if (t.seat) seatOut(t.seat as Seat, 'bagli', bagliCeza((t.seat as Seat).para));
      else npcGone(t);
      break;
    }
  }
  r.cevirmeler = r.cevirmeler.filter((c) => c.t > 0);
}
/** dünya durmaz: insan sorgudayken (G.paused) şehir ve botlar akmaya devam eder */
export function roomWorld(w: number, moveFn: (e: Ent, w: number) => void) {
  if (G.time > 0) G.time = Math.max(0, G.time - w);
  const P = G.player;
  for (const e of G.ents) {
    if (e === P) continue;
    // olay yerindeki araçlar sahne bitene kadar donar (donmuş kare)
    if (G.busy && dist(e, P) < 1.6) continue;
    if (e.stun > 0) e.stun -= w;
    moveFn(e, w);
  }
  roomTick(w);
}

/* ---- dışarıya açık anlık görüntü: sıralama, arayüz ve ileride ağ ---- */
export interface SeatView {
  id: number;
  ad: string;
  rol: RRole;
  ctrl: Ctrl;
  para: number;
  yakalama: number;
  teslim: number;
  durum: Durum;
  durumT: number;
  x: number;
  y: number;
  ben: boolean;
}
export function snapshot(): SeatView[] {
  if (!G || !G.room) return [];
  const r = R();
  return r.seats.map((s) => ({
    id: s.id,
    ad: s.ad,
    rol: s.rol,
    ctrl: s.ctrl,
    para: s.ctrl === 'human' ? G.money : s.para,
    yakalama: s.yakalama,
    teslim: s.teslim,
    durum: s.durum,
    durumT: s.durumT,
    x: s.ent.x,
    y: s.ent.y,
    ben: s === r.me,
  }));
}
export const ranking = () => snapshot().sort((a, b) => b.para - a.para || a.id - b.id);
/** bot koltuğu yolcu teslim etti (game.ts → deliver): ücret koltuğun kasasına */
export function seatDeliver(e: Ent, p: Pax, fare: number) {
  const s = e.seat as Seat,
    B = ODA().bot;
  s.para += fare;
  s.teslim++;
  // insan gibi: ücreti al, bir nefes; araç kısa süre durur
  e.stun = Math.max(e.stun, B.molaMin + R().rng() * (B.molaMax - B.molaMin));
  void p;
}

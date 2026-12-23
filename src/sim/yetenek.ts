/* ================= ROL YETENEĞİ: tek tuş, bekleme süreli =================
   Taksici: telsizle sıkıştır (yakındaki boş taksiler Tag’in peşine düşer). Tag’ci: gizli mod (görünmez, yolcu alamaz).
   Polis (oda): plaka tarama (şüpheliler işaretlenir). Sayılar ekonomi.json → yetenek, metinler dialoglar.json → yetenek.
   Komut { t: 'yetenek' } (sim/room.ts); prototip modunda kapalı. */
import { onPlayer, startChase } from './ai';
import { bus } from './bus';
import { DLG, ECO } from './content';
import { fx } from './game';
import { district } from './grid';
import { G, sans } from './state';
import type { Ent } from './types';
import { T, dist } from './util';

const M = () => DLG.yetenek[G.role];
/** Tag’ci gizli modda mı: taksici, polis ve çevirme görmez */
export const gizli = () => !!G && G.role === 'tag' && G.gizliT > 0;
/** plaka taramasında işaretlenen araç mı */
export const taranan = (e: Ent) =>
  !!G &&
  G.taramaT > 0 &&
  !e.isPlayer &&
  dist(e, G.player) <= ECO.yetenek.police.menzil &&
  ((e.kind === 'tag' && !!e.carry) || (e.kind === 'taxi' && e.kavgaT > G.clock));
/** süren yeteneğin kalan süresi (düğme için) */
export const yetenekSuren = () => (G ? Math.max(G.gizliT || 0, G.taramaT || 0) : 0);

export function yetenek(): boolean {
  if (!G || G.proto || G.over || G.paused || G.busy || G.out || G.yetenekCD > 0) return false;
  const ok = G.role === 'taxi' ? sikistir() : G.role === 'tag' ? gizlen() : tara();
  if (ok) {
    G.yetenekCD = ECO.yetenek[G.role].bekleme;
    fx(G.player.x, G.player.y, M().fx, '#1c3f9e');
    bus.juice('yetenek');
    bus.frame();
  }
  return ok;
}
const yakin = (a: Ent[]) => a.sort((x, y) => dist(x, G.player) - dist(y, G.player));
/** sıkıştırılacak Tag */
function hedefBul(): Ent | undefined {
  const Y = ECO.yetenek.taxi,
    P = G.player;
  // önce açığa çıkmış ya da kovalanan Tag, yoksa oyuncunun gözünün önünde yolcu taşıyan
  const tag = G.ents.filter((e) => e.kind === 'tag' && !e.isPlayer && !(e.stun > 0) && dist(e, P) <= Y.menzil),
    kovalanan = new Set(G.ents.filter((e) => e.chase && e.target).map((e) => e.target));
  return (
    yakin(tag.filter((e) => e.revealed > 0 || kovalanan.has(e)))[0] ||
    yakin(tag.filter((e) => e.carry && dist(e, P) <= Y.gorus))[0]
  );
}
/** çağrılacak boş taksiler */
function ekipBul(): Ent[] {
  const Y = ECO.yetenek.taxi;
  return yakin(
    G.ents.filter(
      (e) =>
        e.kind === 'taxi' && !e.isPlayer && !e.seat && !e.carry && !e.chase && !(e.stun > 0) && dist(e, G.player) <= Y.menzil,
    ),
  ).slice(0, Y.adet);
}
/** yetenek şu an işe yarar mı (düğme buna göre yanar). Görünmeyen çevirmeleri ve plaka sonucunu ele vermez */
export function yetenekIseYarar(): boolean {
  if (!G || G.proto || G.over || G.out) return false;
  if (G.role === 'taxi') return !!hedefBul() && ekipBul().length > 0;
  if (G.role === 'police') return true;
  const Y = ECO.yetenek.tag;
  return G.ents.some(
    (e) =>
      !e.isPlayer &&
      !(e.stun > 0) &&
      (onPlayer(e) || ((e.kind === 'taxi' || e.kind === 'police') && dist(e, G.player) <= Y.yakin)),
  );
}
function sikistir() {
  const Y = ECO.yetenek.taxi,
    hedef = hedefBul();
  if (!hedef) return hayir(M().hedefYok);
  const ekip = ekipBul();
  if (!ekip.length) return hayir(M().taksiYok);
  for (const e of ekip) {
    startChase(e, hedef);
    e.lostT = -Y.takipSn; // uzaktan geliyor: bu süre boyunca izi kaybetmez
  }
  hedef.revealed = Math.max(hedef.revealed, Y.takipSn);
  if (hedef.innocent === undefined) hedef.innocent = sans() < 0.15;
  G.assist = hedef;
  bus.toast(T(M().oldu, { semt: district(Math.round(hedef.x), Math.round(hedef.y)), n: ekip.length }));
  return true;
}
function hayir(msg: string) {
  bus.toast(msg, true);
  return false;
}
function gizlen() {
  const Y = ECO.yetenek.tag;
  G.gizliT = Y.sure;
  let n = 0;
  for (const e of G.ents)
    if (onPlayer(e) && dist(e, G.player) > Y.kopma) {
      e.chase = false;
      e.target = null;
      e.goal = null;
      e.lostT = 0;
      n++;
    }
  bus.toast(T(n ? M().koptu : M().oldu, { sn: Y.sure, n }));
  return true;
}
function tara() {
  G.taramaT = ECO.yetenek.police.sure;
  const n = G.ents.filter(taranan).length;
  bus.toast(T(n ? M().oldu : M().bos, { n, sn: G.taramaT }));
  return true;
}
/** her kare (w: dünya zamanı) */
export function yetenekTick(w: number) {
  if (G.yetenekCD > 0) G.yetenekCD = Math.max(0, G.yetenekCD - w);
  if (G.taramaT > 0) G.taramaT = Math.max(0, G.taramaT - w);
  if (G.gizliT > 0 && (G.gizliT -= w) <= 0) {
    G.gizliT = 0;
    bus.toast(M().bitti);
  }
}

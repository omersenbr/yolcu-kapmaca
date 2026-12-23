/* ================= ARAÇ YIPRANMASI (yalnız kariyer): kir ve hasar =================
   Vardiyada G.bakim = { kir, hasar } (kariyer kaydından kopya); hasar olay anında, kir vardiya sonunda artar.
   Vardiya sonunda endShift sürülen aracın kaydına yazar. Sayılar ekonomi.json → bakim. */
import { bus } from './bus';
import { DLG, ECO } from './content';
import { fx } from './game';
import { G, mods } from './state';
import { T, dist } from './util';

export interface Bakim {
  kir: number;
  hasar: number;
}
const B = () => ECO.bakim;
export const kirli = (b?: Bakim | null) => !!b && b.kir >= B().kirEsik;
export const hasarli = (b?: Bakim | null) => !!b && b.hasar >= B().hasarEsik;
/** sürülen araç yolcuyu rahatsız ediyor mu */
export const yipranmis = () => !!G && !!G.career && (kirli(G.bakim) || hasarli(G.bakim));
/** yolcunun şikayet ihtimali: vardiya çarpanı × bakımsız araç */
export const sikayetCarpani = () => mods().complaintMul * (yipranmis() ? B().sikayet : 1);
/** Tag yolcusunun sabrı: bakımsız araçta kısalır */
export const sabirCarpani = () => (yipranmis() ? B().tagSabir : 1);

/** kavga, radar ya da çarpışma: araca rastgele hasar */
export function hasarEkle(): number {
  if (!G || !G.career || !G.bakim) return 0;
  const once = hasarli(G.bakim),
    n = Math.round(B().hasarMin + Math.random() * (B().hasarMax - B().hasarMin));
  G.bakim.hasar = Math.min(100, G.bakim.hasar + n);
  if (!once && hasarli(G.bakim)) bus.toast(DLG.bakim.duman, true);
  return n;
}
/** nitroyla karşıdan gelen araca sürtme (sert çarpışma) */
export function carpismaTick() {
  if (!G.career || !G.bakim || G.nitro <= 0 || G.busy || (G.carpT || 0) > G.clock) return;
  const P = G.player,
    d = P.dir;
  if (!d) return;
  const e = G.ents.find(
    (q) => q !== P && !q.chase && q.dir && q.dir[0] === -d[0] && q.dir[1] === -d[1] && dist(q, P) < B().carpisma.mesafe,
  );
  if (!e) return;
  G.carpT = G.clock + B().carpisma.bekleSn;
  e.stun = Math.max(e.stun, 1.5);
  hasarEkle();
  G.clouds.push({ x: (P.x + e.x) / 2, y: (P.y + e.y) / 2, t: 0.9 });
  fx(P.x, P.y, DLG.bakim.hasar + ' ' + G.bakim.hasar, '#d6402b');
  bus.juice('hasar');
  bus.toast(T(DLG.bakim.carpisma, { hasar: G.bakim.hasar }), true);
}
/** vardiya sonunda binen kir: hava ıslaksa çok, değilse biraz */
export const vardiyaKiri = (hava: string) =>
  B().islakHava.includes(hava) ? B().kirHava : Math.round(B().kirMin + Math.random() * (B().kirMax - B().kirMin));
export const yikamaUcreti = () => B().yikama as number;
export const sanayiUcreti = (b: Bakim) => Math.round((B().sanayiTaban + b.hasar * B().sanayiPuan) / 10) * 10;

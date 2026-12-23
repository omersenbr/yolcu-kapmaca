/* ================= KİLİT TRAFİK: yoğun saatte köprü girişi, cadde ve otoyolda yavaşlayan yol parçaları =================
   G.jams: 2–3 parça, 5–8 kare; süresi dolan yer değiştirir. İçinden geçen her araç yavaşlar, nitro açıkken etkisiz.
   Sayılar ekonomi.json → trafik, metinler dialoglar.json → trafik. Prototip modunda hiç çalışmaz. */
import { bus } from './bus';
import { DLG, ECO } from './content';
import { fx } from './game';
import { COLS, MAP, ROADS, district, isBog, isRoad, tch } from './grid';
import { G, demand, sans } from './state';
import { T, dist } from './util';

export interface Jam {
  kareler: number[][];
  /** kalan ve toplam süre (sn) */
  t: number;
  toplam: number;
  /** anonsta ve haritada adı */
  yer: string;
  kopru: boolean;
}
const C = () => ECO.trafik;
const no = (x: number, y: number) => x + y * COLS;
const secim = <X>(a: X[]): X => a[Math.floor(sans() * a.length)];

/** (x, y) karesinde kilit trafik var mı */
export const kilitte = (x: number, y: number): Jam | null =>
  (G && G.jamKare && G.jamKare.get(no(Math.round(x), Math.round(y)))) || null;
/** hız çarpanı: kilitte ×0,55; nitro (araç kendi nitrosunu söyler) kilidi yarar */
export const trafikHizi = (e: { x: number; y: number }, nitro: boolean) =>
  !nitro && G.jams && G.jams.length && kilitte(e.x, e.y) ? C().hiz : 1;

function indeksle() {
  G.jamKare = new Map<number, Jam>();
  for (const j of G.jams as Jam[]) for (const [x, y] of j.kareler) G.jamKare.set(no(x, y), j);
}
/** öteki kilitlerden ve oyuncunun burnunun dibinden uzak mı */
const uygun = (k: number[][]) =>
  k.every(
    ([x, y]) =>
      Math.abs(x - G.player.x) + Math.abs(y - G.player.y) > 3 &&
      !(G.jams as Jam[]).some((j) => j.kareler.some((q) => Math.abs(q[0] - x) + Math.abs(q[1] - y) < C().araKare)),
  );
const boy = () => C().kareMin + Math.floor(sans() * (C().kareMax - C().kareMin + 1));
const jam = (kareler: number[][], yer: string, kopru: boolean): Jam => {
  const t = C().sureMin + sans() * (C().sureMax - C().sureMin);
  return { kareler, t, toplam: t, yer, kopru };
};
/** köprünün bir ucu: birkaç kare yaklaşma yolu, birkaç kare köprü */
function kopruGirisi(): Jam | null {
  const [satir] = secim(MAP.kopruler as [number, string][]),
    bati = sans() < 0.5,
    n = boy();
  // köprü sütunları tek aralıktır (grid.ts → isBog)
  let uc = bati ? 0 : COLS - 1;
  const d = bati ? 1 : -1;
  while (!isBog(uc)) uc += d;
  const bas = uc - d * Math.ceil(n / 2),
    k = Array.from({ length: n }, (_, i) => [bas + d * i, satir]);
  if (!k.every(([x, y]) => isRoad(x, y)) || !uygun(k)) return null;
  return jam(k, T(DLG.trafik.yer.kopru, { ad: DLG.trafik.kopru[satir] }), true);
}
/** oyuncunun çevresinde düz bir cadde ya da otoyol parçası */
function yolParcasi(): Jam | null {
  const { yakinMin, yakinMax, kareMin } = C(),
    P = G.player,
    aday = ROADS.filter((q) => {
      const t = tch(q[0], q[1]),
        u = dist({ x: q[0], y: q[1] }, P);
      return (t === 'c' || t === 'A') && u >= yakinMin && u <= yakinMax;
    });
  for (let i = 0; aday.length && i < 30; i++) {
    const [x, y] = secim(aday),
      tur = tch(x, y),
      d = sans() < 0.5 ? [1, 0] : [0, 1],
      n = boy(),
      k: number[][] = [];
    for (let j = 0; j < n && tch(x + d[0] * j, y + d[1] * j) === tur; j++) k.push([x + d[0] * j, y + d[1] * j]);
    if (k.length < kareMin || !uygun(k)) continue;
    const orta = k[k.length >> 1];
    return jam(k, T(DLG.trafik.yer[tur], { ad: district(orta[0], orta[1]) }), false);
  }
  return null;
}
/** her kare (w: dünya zamanı): yoğun saatte eksik kilitler kurulur, süresi dolan kalkar */
export function trafikTick(w: number) {
  if (G.proto) return;
  const J = G.jams as Jam[];
  let degisti = false;
  for (const j of J) if ((j.t -= w) <= 0) degisti = true;
  if (degisti) G.jams = J.filter((j) => j.t > 0);
  const rush = demand().rush;
  if (!rush) G.jamT = C().ilkSn;
  else if ((G.jamT -= w) <= 0) {
    if (!G.jamHedef) G.jamHedef = C().adetMin + Math.floor(sans() * (C().adetMax - C().adetMin + 1));
    const yeni: Jam[] = [];
    while (G.jams.length < G.jamHedef) {
      const j = G.jams.some((q: Jam) => q.kopru) ? yolParcasi() : kopruGirisi() || yolParcasi();
      if (!j) break;
      G.jams.push(j);
      yeni.push(j);
    }
    if (yeni.length) {
      degisti = true;
      G.jamHedef = 0;
      // tek anons: köprü öncelikli, değilse ilk kurulan
      bus.telsiz('kilit', { yer: (yeni.find((q) => q.kopru) || yeni[0]).yer });
    }
    G.jamT = 1.5; // eksik varsa biraz sonra yeniden bakılır
  }
  if (degisti) indeksle();
  // oyuncu kilide girdi / nitroyla yardı: kısa yazı
  const P = G.player,
    j = J.length ? kilitte(P.x, P.y) : null;
  if (j && j !== G.jamIci) fx(P.x, P.y, secim(DLG.trafik.girdin as string[]), '#d6402b');
  else if (!j && G.jamIci && G.jamYar) fx(P.x, P.y, DLG.trafik.yardin, '#2f9e44');
  G.jamYar = !!j && (G.nitro > 0 || (G.jamYar && j === G.jamIci));
  G.jamIci = j;
}

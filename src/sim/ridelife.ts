/* ================= KARİYER YOLCULUK HAYATI: sayaçlar, yıldız puanı, kombo, müdavimler, yolculuk içi olay =================
   Yalnızca kariyer vardiyasında çalışır (G.career). Hızlı günde hiçbir işlev rastgele sayı çekmez,
   böylece prototiple eşitlik bozulmaz. Sayılar ECO (data/ekonomi.json), metinler DLG (data/dialoglar.json). */
import { DLG, ECO } from './content';
import { bus } from './bus';
import { DAY, DF, G, TL, mods } from './state';
import { T, rnd } from './util';
import { STREETS, district, zoneAt } from './grid';
import type { Pax } from './types';
import { kasa, ozet } from './fis';
import { yipranmis } from './bakim';
import { itibarDegis, kustu, sevilen } from './itibar';
import { mikroTeslim } from './mikro';

/** vardiya boyunca toplanan sayaçlar (günlük görevler ve gün sonu dökümü için) */
export interface ShiftStats {
  teslim: number;
  temiz: number;
  turist: number;
  kopru: number;
  havalimani: number;
  kombo: number;
  besYildiz: number;
  puanlar: number[];
  /** bu vardiyada yolcuların bıraktığı yorumlar (vardiya sonunda kariyere eklenir) */
  yorumlar?: Yorum[];
  mudavim: Record<string, number>;
  /** müdavim hikâyelerinde varılan bölüm (hikaye.ts) */
  bolum?: Record<string, number>;
  /** semt itibarındaki değişim (itibar.ts) */
  itibar?: Record<string, number>;
  /** vardiya sonunda aracın hasarı (bakim.ts) */
  hasar?: number;
}
/** yolcu yorumu: yıldız, yolcunun adı ve profili, metin */
export interface Yorum {
  y: number;
  ad: string;
  prof?: string;
  pidx?: number;
  fem?: boolean;
  metin: string;
  gun?: number;
  /** varış semti (yapıcı yanıt o semtin itibarını artırır) */
  semt?: string;
  /** yolculuğa özel yorumun türü (dialoglar.json → yorumlar.ozel anahtarı) */
  etiket?: string;
  /** sürücünün yanıtı ve türü */
  yanit?: string;
  yanitTur?: YanitTur;
}
export type YanitTur = 'espri' | 'yapici' | 'ters';
export const newStats = (): ShiftStats => ({
  teslim: 0,
  temiz: 0,
  turist: 0,
  kopru: 0,
  havalimani: 0,
  kombo: 0,
  besYildiz: 0,
  puanlar: [],
  yorumlar: [],
  mudavim: {},
});

/** yolcu bindi (kariyer): nereden bindiğini işaretle, müdavimse selam ver */
export function rideStart(p: Pax) {
  if (!G.career) return;
  const z = zoneAt(p.x, p.y);
  p.fromHub = !!(z && z.w >= 2);
  // semt sana küsse Tag yolcusu binerken laf atar (takside konuşma panelinde söylenir)
  if (G.role === 'tag' && !p.mudavim && kustu(district(p.x, p.y)))
    bus.toast(p.look.name + ': “' + rnd(DLG.itibar.supheci) + '”', true);
  if (p.mudavim) {
    const rel = relation(p.mudavim),
      m = mudavimDef(p.mudavim);
    const soz = rel >= 3 ? m.soz.iyi : rel <= -2 ? m.soz.kotu : m.soz.orta;
    bus.toast(T(DLG.kariyer.mudavimDondu, { ad: m.ad, soz }));
  }
}

/** teslim (kariyer): sayaç, yıldız, kombo, müdavim bahşişi. earned: bu yolculuktan kasaya giren TL */
export function rideDone(p: Pax, earned: number, sikayet: boolean) {
  bus.stat('teslim');
  if (sikayet) ozet('sikayet');
  mikroTeslim(p, sikayet);
  if (!G.career || !G.stats) return;
  const S = G.stats as ShiftStats,
    D = DLG.kariyer;
  S.teslim++;
  if (!sikayet) S.temiz++;
  if (p.look.tourist) S.turist++;
  if (p.cross) S.kopru++;
  if (p.fromHub) S.havalimani++;
  // yıldız
  const y = rating(p, sikayet);
  S.puanlar.push(y);
  if (!S.yorumlar) S.yorumlar = [];
  const yorum = review(p, y, sikayet);
  S.yorumlar.push(yorum);
  if (y >= 5) S.besYildiz++;
  if (y >= 5) setTimeout(() => bus.juice('yildiz5'), 1500);
  setTimeout(() => bus.toast(T(D.puanToast, { yolcu: p.look.name, yildiz: '★'.repeat(y) + '☆'.repeat(5 - y), yorum: yorum.metin })), 1400);
  // kombo: şikayetsiz ve kısa aralıklı teslimatlar
  const K = ECO.kombo,
    win = (DAY / (G.span || 24)) * K.pencereSaat;
  if (sikayet) {
    if (G.combo > 1) bus.toast(D.komboBitti, true);
    G.combo = 0;
  } else {
    G.combo = G.lastDel !== undefined && G.clock - G.lastDel <= win ? (G.combo || 0) + 1 : 1;
    if (G.combo > S.kombo) S.kombo = G.combo;
    if (G.combo >= 2) setTimeout(() => bus.juice('kombo', G.combo), 800);
    if (G.combo >= 2 && earned > 0) {
      const kat = Math.min(K.azami, K.adim * (G.combo - 1)),
        ek = Math.round(earned * kat);
      kasa('bahsis', ek);
      setTimeout(() => bus.toast(T(D.komboToast, { kat: (1 + kat).toFixed(1).replace('.', ','), ek })), 900);
    }
  }
  G.lastDel = G.clock;
  // semt itibarı: indirilen semtte iz kalır; sevildiğin yerde bahşiş artar
  const semt = district(p.dx, p.dy);
  if (!sikayet && earned > 0 && sevilen(semt)) {
    const b = Math.max(10, Math.round((earned * ECO.itibar.bahsisOran) / 10) * 10);
    kasa('bahsis', b);
    setTimeout(() => bus.toast(T(DLG.itibar.bahsis, { semt, bahsis: b })), 2300);
  }
  itibarDegis(semt, sikayet ? 'ihlal' : 'teslim');
  // müdavim
  if (p.mudavim) {
    const M = ECO.mudavim,
      m = mudavimDef(p.mudavim);
    S.mudavim[p.mudavim] = (S.mudavim[p.mudavim] || 0) + (sikayet ? -M.sikayetCeza : M.artis);
    const rel = relation(p.mudavim);
    if (!sikayet && rel > 0) {
      const bahsis = rel * M.bahsisBasina;
      kasa('bahsis', bahsis);
      setTimeout(() => bus.toast(T(D.mudavimBahsis, { ad: m.ad, bahsis })), 2000);
    }
  }
}

/** yolcunun yorumu: bazen yolculuğa özel (uzatma, şikayet, köprü, turist), çoğunlukla yıldıza göre */
function review(p: Pax, y: number, sikayet: boolean): Yorum {
  const Y = DLG.yorumlar,
    O = Y.ozel,
    role = G.role === 'tag' ? 'tag' : 'taxi',
    ozel: [string, string][] = [],
    ekle = (k: string) => ozel.push(...O[k].map((m: string) => [k, m]));
  if (sikayet) ekle(role + 'Sikayet');
  else if (role === 'taxi' && !p.fixed && !p.scam && (p.driven || 0) / Math.max(1, p.m) > 1.35) ekle('taxiUzatma');
  if (p.look.tourist) ekle('turist');
  if (p.cross && y >= 3) ekle('kopru');
  const [etiket, ham] =
    ozel.length && Math.random() < ECO.puan.ozelYorum ? rnd(ozel) : [undefined, rnd(Y[role][String(y)]) as string];
  const metin = T(ham, { semt: p.dest || '', sabi: DLG.surucuHitap.sabi, Sabi: DLG.surucuHitap.Sabi });
  return { y, ad: p.look.name || '', prof: p.look.prof, pidx: p.look.pidx, fem: !!p.look.fem, metin, semt: district(p.dx, p.dy), etiket };
}

/** verilmiş yıldızı sonradan değiştirir (unutulan eşya): y yeni yıldız, yoksa eksi kadar düşer; yorum da değişir */
export function yildizDegis(no: number, y: number | null, yorum: string, eksi = 0) {
  const S = G.stats as ShiftStats;
  if (!S || no < 0 || S.puanlar[no] === undefined) return;
  const eski = S.puanlar[no],
    yeni = y ?? Math.max(1, eski - eksi);
  S.puanlar[no] = yeni;
  S.besYildiz += (yeni >= 5 ? 1 : 0) - (eski >= 5 ? 1 : 0);
  const r = S.yorumlar && S.yorumlar[no];
  if (r) Object.assign(r, { y: yeni, metin: rnd(DLG.yorumlar.ozel[yorum]), etiket: yorum });
}

/** 1–5 yıldız: Tag’de süre/sabır, takside yol uzatma; şikayet 1; olay kartı etkisi; eski araç cezası */
export function rating(p: Pax, sikayet: boolean) {
  if (sikayet) return 1;
  let y: number;
  if (G.role === 'tag') {
    const exp = (((p.m / 4.5) * 1.5 + 6) * DF().patience * TL().pat) / DF().world,
      t = p.rideT || 0;
    y = t < exp * 0.6 ? 5 : t < exp ? 4 : t < exp * 1.5 ? 3 : 2;
  } else if (p.fixed || p.scam) y = 4;
  else {
    const r = (p.driven || 0) / Math.max(1, p.m);
    y = r <= 1.15 ? 5 : r <= 1.35 ? 4 : r <= 1.7 ? 3 : 2;
  }
  y += p.puanEk || 0;
  y += mods().yildizEk; // günün kararı
  if (mods().oldCar) y -= ECO.puan.eskiAracCeza;
  if (yipranmis()) y -= ECO.bakim.yildizCeza;
  return Math.max(1, Math.min(5, Math.round(y)));
}

/* ---- müdavimler ---- */
export const mudavimDef = (id: string) => DLG.mudavimler.find((m) => m.id === id);
/** vardiya başındaki ilişki + bu vardiyadaki değişim */
export const relation = (id: string) =>
  ((G.mudavimRel && G.mudavimRel[id]) || 0) + ((G.stats && (G.stats as ShiftStats).mudavim[id]) || 0);
const semtPool: Record<string, number[][]> = {};
/** yolcu doğarken (kariyer): ara sıra aktif olmayan bir müdavimi kendi semtinde çıkar */
export function maybeSpawnMudavim(): Pax | null {
  if (!G.career || Math.random() >= ECO.mudavim.ihtimal) return null;
  // aynı anda en fazla birkaç müdavim (şehir müdavimle dolmasın)
  if (G.pax.filter((p) => p.mudavim).length >= (ECO.mudavim.enFazla ?? 1)) return null;
  const free = DLG.mudavimler.filter(
    (m) => !G.pax.some((p) => p.mudavim === m.id) && relation(m.id) > ECO.mudavim.alt + 1,
  );
  if (!free.length) return null;
  const m = rnd(free);
  const pool = (semtPool[m.semt] ||= STREETS.filter((s) => district(s[0], s[1]) === m.semt && !zoneAt(s[0], s[1])));
  if (!pool.length) return null;
  const t = rnd(pool);
  if (G.pax.some((p) => p.x === t[0] && p.y === t[1])) return null;
  const tourist = m.prof === 'turist';
  return {
    x: t[0],
    y: t[1],
    state: 'wait',
    claim: null,
    ph: Math.random() * 6,
    mudavim: m.id,
    look: {
      name: m.ad,
      fem: m.fem,
      prof: m.prof,
      pidx: m.pidx,
      tourist,
      rec: false,
      skin: '#e0ac7e',
      hair: 'short',
      hc: '#3b2a1e',
      shirt: '#4f5bd5',
    },
  };
}

/** yolculuk sırasında bir kez olay kartı açılsın mı (prototip davranışında hiç açılmaz) */
export function maybeRideEvent(p: Pax): boolean {
  if (G.proto || p.olayBakildi || (p.driven || 0) < ECO.olay.mesafe) return false;
  p.olayBakildi = true;
  return Math.random() < ECO.olay.ihtimal;
}

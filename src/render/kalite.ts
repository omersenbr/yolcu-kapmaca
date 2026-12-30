/* ================= KALİTE AYARI: oyun her telefonda akıcı kalsın =================
   Kare süresine bakıp kademe seçer (ekonomi.json → kalite.kademeler; 0 en güzel, sonuncu en hafif). Ölçüm süreye
   göredir, kare sayısına göre değil: ne kadar yavaşsa o kadar çabuk düşer. Bulunan kademe saklanır (yk-kalite),
   sonraki oyun oradan başlar. Oyun mantığına dokunmaz. */
import { ECO } from '../sim/content';
import { load, save } from '../sim/storage';

export interface Kademe {
  /** 3D çizimin piksel oranı */
  uc: number;
  /** 2D tuvallerin piksel oranı üst sınırı */
  dpr: number;
  /** gece ışıkları: 2 hepsi, 1 far demeti ve cam halesi yok, 0 yalnız lambaların kendisi */
  isik: number;
}
const K = () => ECO.kalite,
  son = () => K().kademeler.length - 1,
  sinir = (n: number) => Math.max(0, Math.min(son(), n));
let mod = '', // görünüm (3d | ustten): her birinin kademesi ayrı
  no = 0,
  sureler: number[] = [],
  toplam = 0,
  bekle = 0, // kademe değişince ya da oyun açılınca ölçülmeyen süre (ms)
  hizli = 0, // kesintisiz akıcı geçen süre (ms)
  deneme = 0, // bir üst kademeye çıkalı geçen süre (ms)
  ara = 0, // yükselmeden önce beklenecek akıcı süre; yükseliş tutmadıkça iki katına çıkar
  dusus: { no: number; orta: number } | null = null, // düşüşün başladığı kademe
  sabit = false; // ekran 30 kareye sabit: kademe düşürmek bir şey değiştirmiyor

/** görünüm değişince o görünümün kademesine geçer */
export function kaliteMod(m: string) {
  if (m === mod) return;
  mod = m;
  no = sinir(+(load('yk-kalite-' + m, '0') || 0) || 0);
  ara = K().yukselMs;
  deneme = 1e9;
  dusus = null;
  sabit = false;
  kaliteBekle();
}
export const kademeNo = () => no;
export const kademe = (): Kademe => K().kademeler[no];
function gec(n: number) {
  no = sinir(n);
  save('yk-kalite-' + mod, String(no));
  bekle = K().dinlenMs;
  hizli = 0;
}
/** yeni oyun: şehir ilk kez kurulurken geçen yavaş kareler sayılmaz */
export function kaliteBekle() {
  bekle = Math.max(bekle, K().isinmaMs);
  sureler = [];
  toplam = 0;
  hizli = 0;
}
/** çizilen piksel, kare süresiyle orantılı azalsın diye inilecek kademe (en az bir, en çok üç basamak) */
function hedef(orta: number) {
  const L = K().kademeler,
    alan = L[no].uc ** 2 * (K().hedefMs / orta);
  let n = no + 1;
  while (n < son() && n < no + 3 && L[n].uc ** 2 > alan) n++;
  return n;
}
/** her karede çağrılır; kademe değiştiyse true */
export function kaliteKare(ms: number): boolean {
  if (sabit || ms > 1000) return false; // sekme arkadaydı
  if (bekle > 0) {
    bekle -= ms;
    return false;
  }
  sureler.push(ms);
  toplam += ms;
  if (toplam < K().olcMs || sureler.length < 6) return false;
  const L = sureler.sort((a, b) => a - b),
    orta = L[L.length >> 1],
    cok = L[Math.floor(L.length * 0.9)],
    sure = toplam;
  sureler = [];
  toplam = 0;
  deneme += sure;
  if (orta > K().yavasMs) {
    hizli = 0;
    if (!dusus) dusus = { no, orta };
    // piksel yarıdan aza indi ama süre hep tam 33 ms: telefon güç tasarrufunda, ekran 30 karede. Güzel görünüme dön
    else if (
      K().kademeler[no].uc ** 2 < K().kademeler[dusus.no].uc ** 2 * 0.45 &&
      Math.abs(orta - 33.3) < 1.2 &&
      cok < 36 &&
      Math.abs(dusus.orta - 33.3) < 1.2
    ) {
      sabit = true;
      gec(dusus.no);
      return true;
    }
    if (no >= son()) return false;
    // yeni çıkılan kademe yavaş geldi: bir sonraki deneme daha geç
    if (deneme < K().denemeMs) {
      ara *= 2;
      gec(no + 1);
    } else gec(hedef(orta));
    deneme = 1e9;
    return true;
  }
  dusus = null;
  hizli = orta < K().hizliMs ? hizli + sure : 0;
  // açılıştaki ya da geçici takılma kademeyi kalıcı düşürmesin: akıcı gittikçe bir üstü yeniden denenir
  if (hizli >= ara && no > 0) {
    gec(no - 1);
    deneme = 0;
    return true;
  }
  return false;
}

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
const K = () => ECO.kalite;
let no = -1,
  sureler: number[] = [],
  toplam = 0,
  bekle = 0, // kademe değişince ya da oyun açılınca ölçülmeyen süre (ms)
  hizli = 0, // kesintisiz akıcı geçen süre (ms)
  tavan = 0, // bundan güzeli yavaş çıktı
  dusus: { no: number; orta: number } | null = null, // düşüşün başladığı kademe
  sabit = false; // ekran 30 kareye sabit: kademe düşürmek bir şey değiştirmiyor
const sinir = (n: number) => Math.max(0, Math.min(K().kademeler.length - 1, n));

export function kademeNo(): number {
  if (no < 0) {
    no = sinir(+(load('yk-kalite', '0') || 0) || 0);
    bekle = K().isinmaMs;
    tavan = Math.max(0, no - 1); // bir üst kademe her açılışta bir kez yeniden denenebilir
  }
  return no;
}
export const kademe = (): Kademe => K().kademeler[kademeNo()];
function gec(n: number) {
  no = sinir(n);
  save('yk-kalite', String(no));
  bekle = K().dinlenMs;
  hizli = 0;
}
/** yeni oyun: şehir ilk kez kurulurken geçen yavaş kareler sayılmaz */
export function kaliteBekle() {
  kademeNo();
  bekle = Math.max(bekle, K().isinmaMs);
  sureler = [];
  toplam = 0;
}
/** her karede çağrılır; kademe değiştiyse true */
export function kaliteKare(ms: number): boolean {
  kademeNo();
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
  if (orta > K().yavasMs) {
    hizli = 0;
    if (!dusus) dusus = { no, orta };
    // iki kademe düştü ama süre hep tam 33 ms: telefon güç tasarrufunda, ekran 30 karede. Güzel görünüme dön
    else if (no - dusus.no >= 2 && Math.abs(orta - 33.3) < 1.2 && cok < 36 && Math.abs(dusus.orta - 33.3) < 1.2) {
      sabit = true;
      gec(dusus.no);
      return true;
    }
    if (no >= K().kademeler.length - 1) return false;
    tavan = no + 1;
    gec(no + (orta > K().cokYavasMs ? 2 : 1));
    return true;
  }
  dusus = null;
  hizli = orta < K().hizliMs ? hizli + sure : 0;
  if (hizli > K().yukselMs && no > tavan) {
    gec(no - 1);
    return true;
  }
  return false;
}

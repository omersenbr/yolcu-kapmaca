/* ================= ÖDÜLLÜ REKLAM SAĞLAYICISI: şimdilik simüle, Capacitor’da AdMob =================
   Oyun yalnız odulluReklam()’ı çağırır; hangi sağlayıcının çalıştığını bilmez. AdMob, uygulama Capacitor içindeyse,
   @capacitor-community/admob eklentisi kuruluysa ve ekonomi.json → reklam.admobOdullu doluysa devreye girer.
   true: reklam sonuna kadar izlendi (ödül verilir). false: açılmadı ya da yarıda kapatıldı (hak harcanmaz). */
import { $ } from '../core/dom';
import { DLG, ECO } from '../sim/content';
import { esc } from '../sim/util';
import { eklenti } from '../ui/yasam';

export interface AdProvider {
  ad: string;
  /** alan: simüle reklamın çizileceği yer; gerçek reklam tam ekran açılır, alanı kullanmaz */
  odullu(alan: HTMLElement): Promise<boolean>;
}
const kutu = () =>
  `<div class="adbox"><b>${esc(DLG.ads.title)}</b><span>${esc(DLG.ads.body)}</span><i id="adN">${ECO.reklam.simuleSn}</i></div>`;

const simule: AdProvider = {
  ad: 'simule',
  odullu: (alan) =>
    new Promise((res) => {
      const t0 = performance.now(),
        sure = ECO.reklam.simuleSn;
      alan.innerHTML = kutu();
      const tick = () => {
        const kalan = sure - Math.floor((performance.now() - t0) / 1000),
          n = $('adN');
        if (n) n.textContent = Math.max(0, kalan);
        if (kalan <= 0) res(true);
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }),
};

let kuruldu = false;
const admob: AdProvider = {
  ad: 'admob',
  async odullu() {
    const A = eklenti('AdMob'),
      kayit: any[] = [];
    let kazandi = false,
      sayac = 0;
    try {
      if (!kuruldu) {
        await A.initialize();
        kuruldu = true;
      }
      return await new Promise<boolean>((res, rej) => {
        const dinle = (olay: string, fn: () => void) => kayit.push(A.addListener(olay, fn));
        dinle('onRewardedVideoAdReward', () => (kazandi = true));
        // ödül olayı kapanıştan hemen sonra da gelebilir
        dinle('onRewardedVideoAdDismissed', () => setTimeout(() => res(kazandi), 250));
        dinle('onRewardedVideoAdFailedToLoad', () => res(false));
        dinle('onRewardedVideoAdFailedToShow', () => res(false));
        dinle('onRewardedVideoAdShowed', () => clearTimeout(sayac));
        sayac = setTimeout(() => res(false), ECO.reklam.beklemeSn * 1000) as unknown as number;
        A.prepareRewardVideoAd({ adId: ECO.reklam.admobOdullu })
          .then(() => A.showRewardVideoAd())
          .catch(rej);
      });
    } catch (e) {
      return false;
    } finally {
      clearTimeout(sayac);
      for (const k of kayit) Promise.resolve(k).then((h) => h && h.remove && h.remove());
    }
  },
};

let secili: AdProvider | null = null;
/** başka bir reklam ağı ya da test için sağlayıcıyı elle seç (null: kendiliğinden) */
export const setAdProvider = (p: AdProvider | null) => (secili = p);
export const adProvider = (): AdProvider => secili || (ECO.reklam.admobOdullu && eklenti('AdMob') ? admob : simule);
export const odulluReklam = (alan: HTMLElement) => adProvider().odullu(alan);

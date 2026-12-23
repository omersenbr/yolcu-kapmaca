/* ================= GÜN SONU FİŞİ ve ÖZETİ =================
   Oyuncunun kasası yalnızca kasa() ile değişir: her hareket fişte bir kaleme yazılır, böylece kalemlerin
   toplamı her zaman G.money’dir. ozet(): vardiyada kaç kez ne yapıldı (kişiye özel gazete manşeti buradan
   seçilir: dialoglar.json → toren.ozelMansetler). İkisi de rastgele sayı çekmez. */
import { G } from './state';

export const KALEMLER = ['yolculuk', 'bahsis', 'gecis', 'benzin', 'masraf', 'ceza', 'pay'] as const;
export type Kalem = (typeof KALEMLER)[number];
export type Fis = Record<Kalem, number>;
export const yeniFis = (): Fis => ({ yolculuk: 0, bahsis: 0, gecis: 0, benzin: 0, masraf: 0, ceza: 0, pay: 0 });

/** kasaya para girer (+) ya da çıkar (−) */
export function kasa(kalem: Kalem, n: number) {
  G.money += n;
  G.fis[kalem] += n;
}

export const yeniOzet = () => ({
  turistKazik: 0,
  kavgaKazan: 0,
  kavgaKaybet: 0,
  kopru: 0,
  radarCeza: 0,
  kisaRed: 0,
  yolUzat: 0,
  sikayet: 0,
  acilTeslim: 0,
  tagYakala: 0,
  polisAtlat: 0,
  esyaIade: 0,
  hikayeSon: 0,
});
export type Ozet = ReturnType<typeof yeniOzet>;
export function ozet(ad: keyof Ozet) {
  if (G && G.ozet) G.ozet[ad]++;
}

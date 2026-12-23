/* ================= KONUŞMA AYARLARI =================
   Serbest konuşma (yazarak cevap) ve öğretme modu. Sesli konuşma (tarayıcının sesi ve
   ses tanıması) kaldırıldı; karakterler yalnızca balonla konuşur, oyuncu yazarak cevap verir. */
import { load, save } from '../sim/storage';

export const freeformOn = () => load('yk-serbest', '1') === '1';
export function setFreeform(on: boolean) {
  save('yk-serbest', on ? '1' : '0');
}
/** öğretme modu: yolcu bilmediği cümlenin cevabını sorar */
/** yalnız geliştirme sürümünde: öğretilen cevaplar dialoglar.json’a taşınır */
export const teachOn = () => import.meta.env.DEV && load('yk-ogret', '0') === '1';
export function setTeach(on: boolean) {
  save('yk-ogret', on ? '1' : '0');
}

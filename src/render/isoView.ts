/* ================= 2.5D VE 3D GÖRÜNÜM AYARLARI =================
   Oyuncu Profil sayfasından seçer; cihazda saklanır (yk-gorunum: 2.5d | ustten | 3d, yk-yakin).
   Kamera sabittir ve dönmez (kullanıcı kararı): bütün çizimler 45° açı ve 2:1 eğimle çizildi, iki görünüm de
   tam o açıdan bakar. yakin: yakınlık çarpanı. */
import { load, save } from '../sim/storage';

const num = (key: string, def: number, lo: number, hi: number) => {
  const v = parseFloat(load(key, String(def)));
  return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def;
};
export type Gorunum = '2.5d' | 'ustten' | '3d';
const mod0 = load('yk-gorunum', '2.5d');
const VARSAYILAN = 0.85;
/** önceki sürümün kaydı: 1,15 eski varsayılandı (oyuncunun seçimi değil), yeni geniş görünüme geçer */
const eski = num('yk-iso-yakin', 1.15, 0.6, 2);
export const isoCfg = {
  mod: (mod0 === 'ustten' || mod0 === '3d' ? mod0 : '2.5d') as Gorunum,
  /** harita ekranda dönük mü (2.5D ve 3D): yön verme ve mini harita kamera açısını izler */
  get on() {
    return this.mod !== 'ustten';
  },
  egim: 0.5,
  aci: 45,
  yakin: num('yk-yakin', eski === 1.15 ? VARSAYILAN : eski, 0.6, 2),
};
export function setIso(patch: { mod?: Gorunum; yakin?: number }) {
  Object.assign(isoCfg, patch);
  save('yk-gorunum', isoCfg.mod);
  save('yk-yakin', isoCfg.yakin);
}

/** parmak kaydırması → harita yönü. Harita 2.5D ve 3D’de ekranda “aci” kadar dönük durur: kaydırma ekranda görünen
    yol yönüne göre yorumlanır */
export function swipeDir(dx: number, dy: number): number[] {
  if (isoCfg.on) {
    const a = (isoCfg.aci * Math.PI) / 180,
      wx = dx * Math.cos(a) - dy * Math.sin(a),
      wy = dx * Math.sin(a) + dy * Math.cos(a);
    return Math.abs(wx) > Math.abs(wy) ? [Math.sign(wx), 0] : [0, Math.sign(wy)];
  }
  return Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
}

/** üstten görünüme geçince 2.5D simge yapı durumunu sıfırla (geri dönüşte harita yeniden çizilsin) */
export const lmState = { sig: -2 };
export function resetIsoLm() {
  lmState.sig = -2;
}

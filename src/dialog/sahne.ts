import { DLG, ECO } from '../sim/content';
import { mods } from '../sim/state';
/** sahne bildirimleri: dialoglar.json → sahne.toast */
export const ST = (): Record<string, string> => DLG.sahne.toast;
/** sahnedeki ceza ya da prim (ekonomi.json → sahne); kariyerde yolcu ücretiyle aynı oranda büyür */
export const tutar = (ad: string): number => Math.round((ECO.sahne[ad] * mods().fareMul) / 10) * 10;

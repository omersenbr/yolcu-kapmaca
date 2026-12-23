/* ================= KADEMELİ AÇILIŞ: ilk vardiya (ya da ilk tam gün) bitene kadar Oda, plaka ve döviz kapalı =================
   Testler ve deneme için: yk-hepsi-acik=1 (yerel kayıt ya da adres satırı). Metinler dialoglar.json → kilit. */
import type { Career } from './career';
import { meta } from './meta';
import { load } from './storage';

const hepsiAcik = () =>
  load('yk-hepsi-acik', '0') === '1' || /[?&]yk-hepsi-acik=1\b/.test((globalThis as any).location?.search || '');
export const kilitli = (c: Career | null) => !(c && c.vardiya > 0) && !((meta().s.gunBitti || 0) > 0) && !hepsiAcik();

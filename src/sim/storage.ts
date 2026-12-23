// <auto-imports>
// </auto-imports>
/* Yerel kayıt (localStorage). Anahtarlar prototiple aynı: yk-diff, yk-tagxp, yk-orn, yk-wpn, yk-name, yk-lb, yk-best-<rol> */
export function load(key, def) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? def : v;
  } catch (e) {
    return def;
  }
}
export function save(key, val) {
  try {
    localStorage.setItem(key, String(val));
  } catch (e) {}
}

/* ================= TAŞINABİLİR KAYIT: ilerlemenin tamamı tek parça (bulut kaydı buradan yazıp okuyacak) =================
   exportSave() → JSON’a çevrilebilir nesne; importSave(nesne ya da metin) → hepsini yerine koyar.
   Yalnız oyuncunun ilerlemesi taşınır; görünüm, ses, sunucu adresi gibi cihaz ayarları taşınmaz.
   Yorumlar kariyer kaydının (yk-kariyer → yorumlar) içindedir. */
export const KAYIT_SURUM = 1;
/** anahtar → değer JSON mu (içe alırken çözülebildiği denetlenir) */
const KAYIT: Record<string, boolean> = {
  'yk-kariyer': true,
  'yk-sahip': true,
  'yk-meta': true,
  'yk-name': false,
  'yk-orn': false,
  'yk-wpn': false,
  'yk-korna': false,
  'yk-tagxp': false,
  'yk-diff': false,
  'yk-lb': true,
  'yk-best-taxi': false,
  'yk-best-tag': false,
  'yk-sandik': false,
  'yk-ogretici-taxi': false,
  'yk-ogretici-tag': false,
};
export interface Kayit {
  oyun: 'yolcu-kapmaca';
  surum: number;
  /** ne zaman alındı (ms): iki cihaz çakışırsa yenisi seçilir */
  an: number;
  veri: Record<string, string>;
}
const dinleyen: (() => void)[] = [];
/** kayıt dışarıdan değişince bellekteki kopyasını yenileyecek modüller */
export const kayitDegisince = (fn: () => void) => dinleyen.push(fn);

export function exportSave(now = Date.now()): Kayit {
  const veri: Record<string, string> = {};
  for (const k in KAYIT) {
    const v = load(k, null);
    if (v !== null) veri[k] = v;
  }
  return { oyun: 'yolcu-kapmaca', surum: KAYIT_SURUM, an: now, veri };
}

/** kaydı yerine koyar; geçersizse hiçbir şeye dokunmaz ve false döner. Çağıran sayfayı yeniler ya da menüyü yeniden çizer. */
export function importSave(blob: Kayit | string): boolean {
  let b: Kayit;
  try {
    b = typeof blob === 'string' ? JSON.parse(blob) : blob;
  } catch (e) {
    return false;
  }
  if (
    !b ||
    b.oyun !== 'yolcu-kapmaca' ||
    !(b.surum >= 1 && b.surum <= KAYIT_SURUM) ||
    !b.veri ||
    typeof b.veri !== 'object'
  )
    return false;
  // yazmadan önce hepsi denetlenir: yarım kayıt kalmasın
  for (const k in KAYIT) {
    const v = b.veri[k];
    if (v === undefined) continue;
    if (typeof v !== 'string') return false;
    if (KAYIT[k])
      try {
        const o = JSON.parse(v);
        if (o === null || typeof o !== 'object') return false;
      } catch (e) {
        return false;
      }
  }
  const kariyer = b.veri['yk-kariyer'];
  if (!kariyer || typeof JSON.parse(kariyer).kasa !== 'number') return false;
  const once = exportSave().veri;
  try {
    for (const k in KAYIT) {
      if (b.veri[k] === undefined) localStorage.removeItem(k);
      else localStorage.setItem(k, b.veri[k]);
    }
  } catch (e) {
    // yer kalmadı: eskisi geri konur
    for (const k in KAYIT) if (once[k] !== undefined) save(k, once[k]);
    return false;
  }
  for (const f of dinleyen) f();
  return true;
}

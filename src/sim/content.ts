// <auto-imports>
import { load } from './storage';
// </auto-imports>
/* Oyun verileri çalışma anında yüklenir: data/harita.json, data/dialoglar.json, assets/manifest.json.
   Kod metin içermez; bütün diyaloglar DLG’den gelir. */
export let MAPDATA = null,
  DLG = null,
  MANIFEST = null,
  /** kariyer ekonomisi: data/ekonomi.json */
  ECO = null;
/** Diyalog çeşitlemeleri: "anahtar+" alanı "anahtar"a katılır (liste ise sonuna eklenir, tek cümle ise
 *  cümle listesine döner). Prototip davranışında (eşitlik testi, yk-prototip=1) katılmaz, eski metinler kalır. */
export function mergeVariants(o, on: boolean) {
  if (Array.isArray(o)) {
    for (const x of o) mergeVariants(x, on);
    return o;
  }
  if (!o || typeof o !== 'object') return o;
  for (const k of Object.keys(o)) {
    if (k.endsWith('+') && k.length > 1) {
      const base = k.slice(0, -1),
        add = o[k];
      delete o[k];
      if (!on) continue;
      const cur = o[base];
      // konuşma satırı [konuşan, söz] + [[konuşan, söz], ...] → satır seçenekleri
      if (Array.isArray(cur) && typeof cur[0] === 'string' && Array.isArray(add[0])) o[base] = [cur].concat(add);
      else if (Array.isArray(cur)) o[base] = cur.concat(add);
      else if (typeof cur === 'string') o[base] = [cur].concat(add);
      else if (cur === undefined) o[base] = add;
    } else mergeVariants(o[k], on);
  }
  return o;
}
export function setContent(map, dlg, manifest, eco?) {
  MAPDATA = map;
  DLG = mergeVariants(dlg, load('yk-prototip', '0') !== '1');
  MANIFEST = manifest;
  if (eco) ECO = eco;
}

/* ================= GÜNÜN KARARI PENCERESİ (kariyer): vardiya başlamadan üç karttan biri ya da düz devam =================
   Kurallar sim/karar.ts, metinler dialoglar.json → gununKarari. Testlerde yk-karar=0 pencereyi atlar. */
import { $ } from '../core/dom';
import { assetUrl } from '../core/assets';
import type { Role } from '../sim/career';
import { DLG } from '../sim/content';
import { kararlar } from '../sim/karar';
import { load } from '../sim/storage';
import { T, esc } from '../sim/util';

/** kart görseli: oyunun kendi çizimleri */
const RESIM: Record<string, string> = {
  klima: 'items/ornament_star.webp',
  taksimetre: 'ui/i_coins.webp',
  cay: 'characters/durakci_smile.webp',
  avukat: 'characters/avukat_smile.webp',
  koku: 'items/ornament_tree.webp',
  boost: 'ui/i_bolt.webp',
};
let sec: ((id: string | null) => void) | null = null;

/** pencere açılır; seçilince (ya da düz devam denince) basla çağrılır, vazgeçilirse hiçbir şey olmaz */
export function kararSor(role: Role, kasa: number, basla: (id: string | null) => void) {
  if (load('yk-karar', '1') === '0' || load('yk-prototip', '0') === '1') return basla(null);
  const D = DLG.gununKarari;
  sec = basla;
  $('kararOv').className = 'overlay kararov ' + role;
  $('kararBaslik').textContent = D.baslik;
  $('kararAlt').textContent = D.altbaslik;
  $('kararDuz').textContent = D.duz;
  $('kararX').textContent = D.vazgec;
  $('kararlar').innerHTML = kararlar(role)
    .map((k) => {
      const m = D[role][k.id],
        ok = kasa >= k.maliyet,
        bedel = !ok ? D.pahali : k.maliyet ? T(D.pesin, { tutar: k.maliyet.toLocaleString('tr-TR') }) : D.bedava;
      return `<button class="kkart" data-karar="${k.id}"${ok ? '' : ' disabled'}><img alt="" src="${assetUrl('assets/' + RESIM[k.id])}"><span><b>${esc(m.ad)}</b><q>${esc(m.soz)}</q><em class="arti">${esc(m.arti)}</em><em class="eksi">${esc(m.eksi)}</em></span><i>${esc(bedel)}</i></button>`;
    })
    .join('');
  $('kararOv').hidden = false;
}
function bitir(id: string | null, basla = true) {
  const f = sec;
  sec = null;
  $('kararOv').hidden = true;
  if (basla && f) f(id);
}
/** pencereyi kapat, vardiya başlamasın (Vazgeç düğmesi, geri tuşu) */
export const kararVazgec = () => bitir(null, false);
export function initKarar() {
  $('kararlar').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button[data-karar]') as HTMLButtonElement;
    if (b && !b.disabled) bitir(b.dataset.karar);
  });
  $('kararDuz').addEventListener('click', () => bitir(null));
  $('kararX').addEventListener('click', kararVazgec);
}

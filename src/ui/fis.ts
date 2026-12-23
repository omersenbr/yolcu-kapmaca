/* ================= GÜN SONU FİŞİ: termal kağıt dökümü =================
   Kalemler G.fis’ten (sim/fis.ts); yalnızca sıfırdan farklı satırlar yazılır ve toplamları NET KÂR’ı verir.
   Kazancın silindiği sonlarda (hapis, bağlanma) aradaki fark ayrı satırda görünür. Metinler dialoglar.json → fis. */
import { $ } from '../core/dom';
import { DLG } from '../sim/content';
import { KALEMLER } from '../sim/fis';
import { DF, G, UNAME } from '../sim/state';
import { T, esc, tlFmt } from '../sim/util';

export function paintFis(net: number, ek: [string, number][] = [], gun = '') {
  const F = DLG.fis,
    rol = G.role;
  const rows: [string, number][] = KALEMLER.map((k): [string, number] => {
    const ad = F.kalem[k];
    return [typeof ad === 'string' ? ad : ad[rol], Math.round(G.fis[k])];
  });
  rows.push(...ek);
  const fark = Math.round(net) - rows.reduce((a, r) => a + r[1], 0);
  if (fark) rows.push([fark < 0 ? F.elKonan : F.silinen, fark]);
  $('fisMarka').textContent = F.baslik[rol];
  $('fisAlt').textContent = T(F.alt, { ad: UNAME || F.adsiz[rol], gun: gun || DF().label });
  $('fisRows').innerHTML =
    rows
      .filter((r) => r[1])
      .map(([ad, n]) => `<li><span>${esc(ad)}</span><i></i><b>${n > 0 ? '+' : ''}${tlFmt(n)}</b></li>`)
      .join('') || `<li class="bos"><span>${esc(F.bos)}</span></li>`;
  $('fisNetLbl').textContent = net < 0 ? F.netZarar : F.net;
  $('fisNot').textContent = F.dipnot[rol];
}

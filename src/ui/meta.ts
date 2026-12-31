/* ================= KALICI İLERLEME EKRANI: seviye rozeti, XP çubuğu, başarımlar sayfası =================
   Kurallar src/sim/meta.ts; metinler dialoglar.json → meta; sayılar ekonomi.json → meta. */
import { $ } from '../core/dom';
import { DLG, ECO } from '../sim/content';
import { G } from '../sim/state';
import { T, esc } from '../sim/util';
import * as Mt from '../sim/meta';
import { career, saveCareer } from './career';
import { toast } from './hud';
import { sfx } from '../audio/sound';

const D = () => DLG.meta;
const tl = (n: number) => Math.round(n).toLocaleString('tr-TR');
export const title = (n: number) => {
  const u = D().unvanlar;
  return u[Math.min(u.length - 1, Math.floor((n - 1) / 2))];
};
const odulTxt = (o: { tl?: number; usd?: number }) =>
  [o.tl ? '₺' + tl(o.tl) : '', o.usd ? '$' + o.usd : ''].filter(Boolean).join(' + ');
function pay(o: { tl?: number; usd?: number }) {
  const c = career();
  if (!c) return;
  c.kasa += o.tl || 0;
  c.dolar += o.usd || 0;
  saveCareer();
}

/** oyundan gelen sayaç: seviye atlama ve hazır başarım bildirimleri */
export function track(name: string, n = 1, max = false) {
  if (!n) return;
  const g = Mt.bump(name, n, max);
  // Tag’ci daha hızlı yükselir: teslim başına ek XP
  const ek = name === 'teslim' && G && G.role === 'tag' ? ECO.meta.xp.teslim * (ECO.tag.xpCarpani - 1) * n : 0;
  afterGain(ek ? g.levels.concat(Mt.addXp(ek)) : g.levels, g.ready);
}
function afterGain(levels: number[], ready: [string, number][]) {
  for (const lv of levels) {
    const r = Mt.levelReward(lv);
    pay(r);
    setTimeout(() => {
      sfx('iyi');
      toast(T(D().seviyeAtladi, { seviye: lv, unvan: title(lv) }) + ' · ' + T(D().seviyeOdul, { odul: odulTxt(r) }));
    }, 1200);
  }
  for (const [id, k] of ready)
    setTimeout(() => toast(T(D().hazir, { ad: D().basarimlar[id].ad, kademe: ECO.meta.kademeAd[k] })), 2400);
  paintBadge();
}

/** ana ekrandaki profil rozeti: seviye, unvan, XP çubuğu; alt menüde hazır başarım işareti */
export function paintBadge() {
  const L = Mt.level();
  const el = document.getElementById('pXp');
  if (el) el.style.width = Math.round((100 * L.cur) / L.need) + '%';
  const lv = document.getElementById('pMeta');
  if (lv) lv.textContent = T(D().seviye, { seviye: L.n }) + ' · ' + title(L.n);
  const dot = document.getElementById('metaDot');
  if (dot) dot.hidden = !Mt.readyList().length;
}

export function paintMeta() {
  const L = Mt.level();
  const K = ECO.meta.kademeAd;
  const rows = Mt.defs()
    .map((d) => {
      const s = Mt.state(d);
      const tx = D().basarimlar[d.id];
      const pct = s.done ? 100 : Math.min(100, Math.round((100 * s.v) / s.hedef));
      const pips = d.hedef.map((_, i) => `<i class="pip k${i} ${i < s.k ? 'on' : ''}"></i>`).join('');
      const act = s.done
        ? `<span class="mdone">${esc(D().tamam)}</span>`
        : s.ready
          ? `<button class="sbtn buy" data-claim="${d.id}">${esc(D().al)}</button>`
          : `<span class="modul">${esc(odulTxt(s.odul))}</span>`;
      return `<div class="mrow ${s.ready ? 'ready' : ''} ${s.done ? 'done' : ''}"><div class="mtx"><b>${esc(tx.ad)}</b><span class="pips">${pips}</span>
        <small>${esc(T(tx.d, { hedef: tl(s.hedef) }))} · ${esc(K[Math.min(s.k, K.length - 1)])}</small>
        <div class="mbar"><i style="width:${pct}%"></i><em>${tl(Math.min(s.v, s.hedef))} / ${tl(s.hedef)}</em></div></div>${act}</div>`;
    })
    .join('');
  $('metaBody').innerHTML = `<div class="mlvl"><div class="mnum">${L.n}</div><div><b>${esc(title(L.n))}</b>
    <div class="mbar big"><i style="width:${Math.round((100 * L.cur) / L.need)}%"></i><em>${esc(T(D().xp, { xp: tl(L.cur), hedef: tl(L.need) }))}</em></div></div></div>
    <small class="shint">${esc(D().not)}</small><div class="mlist">${rows}</div>`;
}

export function initMeta() {
  $('metaBody').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button[data-claim]') as HTMLButtonElement | null;
    if (!b) return;
    const id = b.dataset.claim!;
    const r = Mt.claim(id);
    if (!r) return;
    pay(r.odul);
    sfx('para');
    toast(T(D().alindi, { ad: D().basarimlar[id].ad, kademe: ECO.meta.kademeAd[r.kademe], odul: odulTxt(r.odul) }));
    paintMeta();
    paintBadge();
  });
  paintBadge();
}

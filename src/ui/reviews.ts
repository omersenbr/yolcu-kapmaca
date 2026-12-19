/* ================= PUAN VE YOLCU YORUMLARI: ana ekranda rol başına ortalama yıldız, dağılım ve son yorumlar =================
   Yorumlar kariyer vardiyasında yazılır (src/sim/ridelife.ts → review), vardiya sonunda kariyere eklenir
   (src/sim/career.ts → yorumlar). Metinler dialoglar.json → yorumlar. */
import { $ } from '../core/dom';
import { DLG } from '../sim/content';
import { T, esc } from '../sim/util';
import { face } from '../dialog/portraits';
import { career } from './career';
import type { Role } from '../sim/career';

let tab: Role = 'taxi';
const stars = (y: number) => '★'.repeat(y) + '☆'.repeat(5 - y);

export function paintReviews() {
  const Y = DLG.yorumlar,
    c = career(),
    list = (c && c.yorumlar && c.yorumlar[tab]) || [];
  const tabs = (['taxi', 'tag'] as Role[])
    .map((r) => `<button type="button" data-rt="${r}" class="rt-${r}" aria-pressed="${r === tab}">${esc(Y.sekme[r])}</button>`)
    .join('');
  let body: string;
  if (!list.length) body = `<p class="rvnone">${esc(Y.yok)}</p>`;
  else {
    const avg = list.reduce((a, r) => a + r.y, 0) / list.length,
      dist = [5, 4, 3, 2, 1].map((s) => {
        const n = list.filter((r) => r.y === s).length;
        return `<div class="rvd"><span>${s}★</span><i><b style="width:${Math.round((n / list.length) * 100)}%"></b></i><em>${n}</em></div>`;
      });
    const rows = list
      .slice()
      .reverse()
      .map(
        (r) => `<li class="rvi s${r.y}">${r.prof ? face({ prof: r.prof, pidx: r.pidx || 0, name: r.ad } as never) : `<div class="pimg rvini">${esc((r.ad || '?').charAt(0))}</div>`}
        <div><div class="rvh"><b>${esc(r.ad)}</b><span class="rvs" aria-label="${r.y}/5">${stars(r.y)}</span></div>
        <p>${esc(r.metin)}</p>${r.gun ? `<small>${esc(T(Y.gun, { gun: r.gun }))}</small>` : ''}</div></li>`,
      )
      .join('');
    body = `<div class="rvtop"><div class="rvavg"><b>${avg.toFixed(1).replace('.', ',')}</b><span class="rvs">${stars(Math.round(avg))}</span>
      <small>${esc(T(Y.ortalama, { n: list.length }))}</small></div><div class="rvdist">${dist.join('')}</div></div>
      <ul class="rvlist">${rows}</ul>`;
  }
  $('sh-rev').classList.toggle('th-tag', tab === 'tag');
  $('revBody').innerHTML = `<div class="stabs">${tabs}</div>${body}<p class="rvnote">${esc(Y.hizliNot)}</p>`;
}

export function initReviews() {
  $('revTitle').textContent = DLG.yorumlar.baslik;
  $('revMenu').textContent = DLG.yorumlar.menu;
  $('revBody').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rt]');
    if (!b) return;
    tab = b.dataset.rt as Role;
    paintReviews();
  });
}
/** son oynanan role göre sekme */
export const setReviewTab = (r: Role) => (tab = r);

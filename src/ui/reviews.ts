/* ================= PUAN VE YOLCU YORUMLARI: ana ekranda rol başına ortalama yıldız, dağılım ve son yorumlar =================
   Yorumlar kariyer vardiyasında yazılır (src/sim/ridelife.ts → review), vardiya sonunda kariyere eklenir
   (src/sim/career.ts → yorumlar). Metinler dialoglar.json → yorumlar. */
import { $ } from '../core/dom';
import { DLG, ECO } from '../sim/content';
import { T, esc, hsh } from '../sim/util';
import { face } from '../dialog/portraits';
import { career, saveCareer } from './career';
import { yanitlanir, yorumYanitla } from '../sim/career';
import type { Role } from '../sim/career';
import type { YanitTur, Yorum } from '../sim/ridelife';
import { track } from './meta';
import { toast } from './hud';
import { sfx } from '../audio/sound';

let tab: Role = 'taxi';
const stars = (y: number) => '★'.repeat(y) + '☆'.repeat(5 - y);

/** yanıt seçenekleri açık olan yorumun sırası (listedeki yeri) */
let acikYorum = -1;
const TURLER: YanitTur[] = ['espri', 'yapici', 'ters'];
/** yoruma üç hazır yanıt: esprili, yapıcı, ters. Sayfa yeniden çizilince değişmesin diye yoruma göre sabit seçilir */
function secenekler(r: Yorum, i: number): { tur: YanitTur; metin: string }[] {
  const C = DLG.yorumlar.cevap,
    havuz = r.y >= 4 ? C.iyi : (r.etiket && C.etiket[r.etiket]) || C[tab],
    n = Math.floor(hsh(r.metin.length * 7 + (r.gun || 0), r.ad.length * 13 + i) * 997),
    kay = n % 3; // ters cevap hep aynı sırada durmasın
  return TURLER.map((_, k) => TURLER[(k + kay) % 3]).map((tur) => ({ tur, metin: havuz[tur][n % havuz[tur].length] }));
}
function yanitBolumu(r: Yorum, i: number) {
  const C = DLG.yorumlar.cevap;
  if (r.yanit) return `<div class="rvyanit"><b>${esc(C.baslik)}</b><p>${esc(r.yanit)}</p></div>`;
  if (!yanitlanir(r)) return '';
  if (i !== acikYorum) return `<button type="button" class="sbtn rvcevap" data-cevapla="${i}">${esc(C.dugme)}</button>`;
  return `<div class="rvsec"><b>${esc(C.soru)}</b>${secenekler(r, i)
    .map((o, k) => `<button type="button" data-yanit="${i}:${k}">${esc(o.metin)}</button>`)
    .join('')}<button type="button" class="vaz" data-cevapla="-1">${esc(C.vazgec)}</button></div>`;
}
function yanitla(i: number, k: number) {
  const C = DLG.yorumlar.cevap,
    c = career(),
    r = c && c.yorumlar[tab][i];
  if (!r) return;
  const o = secenekler(r, i)[k],
    s = yorumYanitla(c, tab, i, o.tur, o.metin);
  acikYorum = -1;
  if (!s) return paintReviews();
  saveCareer();
  sfx(o.tur === 'ters' ? 'kotu' : 'iyi');
  if (s.semt) toast(T(C.itibar, { semt: s.semt, n: ECO.puan.yanitItibar }));
  else if (s.xp) toast(T(o.tur === 'espri' ? C.xp : C.yapiciXp, { xp: ECO.meta.xp.yanit }));
  else toast(C.ters);
  if (s.xp) track('yanit');
  paintReviews();
}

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
      .map((r, i) => [r, i] as const)
      .reverse()
      .map(
        ([r, i]) => `<li class="rvi s${r.y}">${r.prof ? face({ prof: r.prof, pidx: r.pidx || 0, name: r.ad } as never) : `<div class="pimg rvini">${esc((r.ad || '?').charAt(0))}</div>`}
        <div><div class="rvh"><b>${esc(r.ad)}</b><span class="rvs" aria-label="${r.y}/5">${stars(r.y)}</span></div>
        <p>${esc(r.metin)}</p>${r.gun ? `<small>${esc(T(Y.gun, { gun: r.gun }))}</small>` : ''}${yanitBolumu(r, i)}</div></li>`,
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
    const el = e.target as HTMLElement,
      ac = el.closest<HTMLElement>('[data-cevapla]'),
      ya = el.closest<HTMLElement>('[data-yanit]');
    if (ac) {
      acikYorum = +ac.dataset.cevapla;
      return paintReviews();
    }
    if (ya) {
      const [i, k] = ya.dataset.yanit.split(':');
      return yanitla(+i, +k);
    }
    const b = el.closest<HTMLElement>('[data-rt]');
    if (!b) return;
    acikYorum = -1;
    tab = b.dataset.rt as Role;
    paintReviews();
  });
}
/** son oynanan role göre sekme */
export const setReviewTab = (r: Role) => {
  tab = r;
  acikYorum = -1;
};

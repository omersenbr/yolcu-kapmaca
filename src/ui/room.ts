// <auto-imports>
import { paintFis } from './fis';
import { $ } from '../core/dom';
import { assetUrl } from '../core/assets';
import { DLG, MANIFEST } from '../sim/content';
import { G, UNAME } from '../sim/state';
import { load, save } from '../sim/storage';
import { T, esc, tlFmt } from '../sim/util';
import { ODA, cevirmeHazir, layoutOf, layouts, ranking } from '../sim/room';
import type { RRole, SeatView } from '../sim/room';
import { face } from '../dialog/portraits';
import { LOOK } from '../sim/passengers';
// </auto-imports>
/* ================= ODA ARAYÜZÜ: lobi (düzen ve rol), oyun içi sıra çubuğu, oda tablosu, maç sonu =================
   Metinler data/dialoglar.json → oda. Odanın kuralları sim/room.ts’de. */
const O = () => DLG.oda;
let duzen: string = load('yk-oda-duzen', '');
let rol: RRole = (load('yk-oda-rol', 'taxi') as RRole) || 'taxi';
let starter: (r: RRole, duzen: string) => void = null;

const roleLook = (r: RRole) => (r === 'police' ? LOOK.police : r === 'tag' ? LOOK.tag : LOOK.taxi1);
const rolName = (r: string) => O().roller[r] || r;

export function initRoom(start: (r: RRole, duzen: string) => void) {
  starter = start;
  if (!layouts().some((l) => l.id === duzen)) duzen = ODA().varsayilan;
  $('modeOda').textContent = O().mod;
  $('roomTitle').textContent = O().baslik;
  $('roomTblTitle').textContent = O().tablo;
  $('rcPolTxt').textContent = O().rolAciklama.police;
  $('ckLbl').textContent = O().polis.cevirme;
  const pc = MANIFEST.cars.police1;
  if (pc) ($('rcPol') as HTMLImageElement).src = assetUrl(pc.file);
  $('roomBody').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement;
    if (!b || b.disabled) return;
    if (b.dataset.duzen) {
      duzen = b.dataset.duzen;
      save('yk-oda-duzen', duzen);
      if (!layoutOf(duzen)[rol]) rol = 'taxi';
      paintLobby();
    } else if (b.dataset.rol) {
      rol = b.dataset.rol as RRole;
      save('yk-oda-rol', rol);
      paintLobby();
    } else if (b.dataset.go) starter && starter(rol, duzen);
  });
  $('roomBar').addEventListener('click', () => openTable());
  $('roomTblX').addEventListener('click', () => ($('roomTable').hidden = true));
  $('roomTable').addEventListener('click', (e) => {
    if (e.target === $('roomTable')) $('roomTable').hidden = true;
  });
  // ana ekranda “Oda” seçiliyken polis düğmesi de görünür
  const sync = () => {
    const on = document.querySelector('#modeSel button[data-m="oda"]').getAttribute('aria-pressed') === 'true';
    ($('start').querySelector('.role.police') as HTMLElement).hidden = !on;
  };
  document.querySelectorAll('#modeSel button').forEach((b) => b.addEventListener('click', () => setTimeout(sync)));
  sync();
}

/** lobi: düzeni ve rolü seç; boş koltuklar bot */
export function openLobby(r?: string) {
  if (r === 'taxi' || r === 'tag' || r === 'police') rol = r;
  if (!layoutOf(duzen)[rol]) duzen = layouts().find((l) => l[rol] > 0).id;
  paintLobby();
}
function paintLobby() {
  const L = layoutOf(duzen),
    o = O();
  const lay = layouts()
    .map(
      (l) =>
        `<button data-duzen="${l.id}" aria-pressed="${l.id === L.id}"><b>${esc(l.id.replace(/-/g, ' · '))}</b><small>${esc(o.duzenAd[l.id] || l.id)}</small></button>`,
    )
    .join('');
  const roles = (['taxi', 'tag', 'police'] as RRole[])
    .map((r) => {
      const n = L[r] || 0;
      return `<button class="rcard r-${r}" data-rol="${r}" aria-pressed="${r === rol}" ${n ? '' : 'disabled'}>${face(roleLook(r), r === rol ? 'smile' : 'neutral')}<b>${esc(rolName(r))}</b><small>${esc(n ? T(o.bos, { n }) : o.dolu)}</small></button>`;
    })
    .join('');
  // 30 koltuk: rol renginde noktalar, senin yerin işaretli
  let dots = '',
    mine = false;
  for (const r of ['taxi', 'tag', 'police'] as RRole[])
    for (let i = 0; i < (L[r] || 0); i++) {
      const me = r === rol && !mine;
      if (me) mine = true;
      dots += `<i class="d-${r}${me ? ' me' : ''}"></i>`;
    }
  // sayfa seçilen rolün renginde: taksici sarı, Tag’ci yeşil, polis mavi
  $('sh-room').classList.toggle('th-tag', rol === 'tag');
  $('sh-room').classList.toggle('th-police', rol === 'police');
  $('roomBody').innerHTML = `<small class="shint">${esc(o.not)}</small>
    <h4>${esc(o.duzen)}</h4><div class="stabs rlay">${lay}</div>
    <div class="rseats" aria-hidden="true">${dots}</div>
    <h4>${esc(o.rolSec)}</h4><div class="rcards">${roles}</div>
    <small class="shint">${esc(o.rolAciklama[rol])}</small>
    <button class="btn" data-go="1">${esc(o.basla)}</button>`;
}

/* ---- oyun içi: sıra çubuğu ve çevirme düğmesi (her karede, ucuz) ---- */
let lastPaint = 0;
export function paintRoom() {
  const on = !!(G && G.room && !G.over);
  $('roomBar').hidden = !on;
  $('ckBtn').hidden = !(on && G.role === 'police');
  if (!on) return;
  const ck = cevirmeHazir();
  ($('ckBtn') as HTMLButtonElement).disabled = ck > 0 || !!G.out;
  $('ckLbl').textContent = ck > 0 ? Math.ceil(ck) + ' sn' : O().polis.cevirme;
  const now = performance.now();
  if (now - lastPaint < 400) return;
  lastPaint = now;
  const list = ranking(),
    i = list.findIndex((s) => s.ben),
    lead = list[0];
  $('roomRank').textContent = T(O().bar, { sira: i + 1, toplam: list.length });
  $('roomLead').textContent = T(O().lider, { ad: lead.ben ? O().sen : lead.ad, para: tlFmt(lead.para) });
  const out = $('roomOut');
  out.hidden = !G.out;
  if (G.out) out.textContent = T(O().outBar, { durum: O().durum[G.room.me.durum], sn: Math.ceil(G.out.t) });
  if (!$('roomTable').hidden) paintTable();
}
function rowHtml(s: SeatView, k: number) {
  const d = O().durum[s.durum];
  return `<li class="r-${s.rol}${s.ben ? ' me' : ''}"><em>${k + 1}</em><b>${esc(s.ben ? UNAME || O().sen : s.ad)}</b><small>${esc(rolName(s.rol))}${d ? ' · ' + esc(d) : ''}</small><span>${tlFmt(s.para)}</span></li>`;
}
function paintTable(list = ranking()) {
  $('roomTbl').innerHTML = list.map(rowHtml).join('');
}
function openTable() {
  paintTable();
  $('roomTable').hidden = false;
}

/** maç sonu: odanın sıralaması, rol birincileri, senin yerin */
export function roomEndScreen() {
  const S = O().son,
    list = ranking(),
    i = list.findIndex((s) => s.ben),
    me = list[i],
    top = list[0];
  $('roomBar').hidden = true;
  $('ckBtn').hidden = true;
  $('roomTable').hidden = true;
  $('endHead').textContent = T(S.sampiyon, {
    ad: top.ben ? UNAME || O().sen : top.ad,
    rol: rolName(top.rol),
    para: tlFmt(top.para),
  });
  $('endStamp').hidden = true;
  $('endTitle').textContent = S.baslik;
  $('endWhy').textContent = T(S.sen, { rol: rolName(me.rol), sira: i + 1, toplam: list.length });
  $('endMoney').textContent = tlFmt(me.para);
  paintFis(me.para);
  const best = (['taxi', 'tag', 'police'] as RRole[])
    .map((r) => list.find((s) => s.rol === r))
    .filter(Boolean)
    .map(
      (s) => `${S.rolBirinci.replace('{rol}', rolName(s.rol))}: ${s.ben ? UNAME || O().sen : s.ad} ${tlFmt(s.para)}`,
    );
  $('endBest').textContent = best.join(' · ');
  $('founder').hidden = true;
  $('lbEnd').innerHTML = `<ol class="roomtbl">${list.map(rowHtml).join('')}</ol>`;
  $('again').textContent = S.tekrar;
  $('swap').textContent = S.menu;
  $('end').hidden = false;
}

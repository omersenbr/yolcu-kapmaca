/* ================= MAĞAZA EKRANI: cüzdan, sekmeler, kartlar, günün sandığı, fırsat, döviz bürosu =================
   Kurallar src/sim/shop.ts; metinler dialoglar.json → shop.ui; fiyatlar ekonomi.json → magaza. */
import { $ } from '../core/dom';
import { assetUrl } from '../core/assets';
import { DLG, ECO, MANIFEST } from '../sim/content';
import { ORN, WPN, setOrn, setWpn } from '../sim/state';
import { T, esc, rnd } from '../sim/util';
import { wIcon } from '../dialog/portraits';
import * as S from '../sim/shop';
import * as K from '../sim/career';
import { career, saveCareer } from './career';
import { toast } from './hud';
import { hornSfx, sfx } from '../audio/sound';
import { track } from './meta';

type Tab = 'firsat' | S.Kind;
let tab: Tab = 'firsat';
const U = () => DLG.shop.ui;
const tl = (n: number) => Math.round(n).toLocaleString('tr-TR');

/* çizgi dilinde küçük simgeler (emoji yok) */
const HORN_SVG = `<svg viewBox="0 0 64 64" width="40" height="40" aria-hidden="true"><path d="M8 26h10l26-14v40L18 38H8z" fill="#f2c230" stroke="#1d1a16" stroke-width="3.5" stroke-linejoin="round"/><path d="M18 26v12" stroke="#1d1a16" stroke-width="3"/><path d="M50 22c4 5 4 15 0 20M55 16c7 9 7 23 0 32" fill="none" stroke="#1d1a16" stroke-width="3" stroke-linecap="round"/></svg>`;
const CHEST_SVG = `<svg viewBox="0 0 96 80" width="92" height="76" aria-hidden="true"><path d="M10 34h76v38H10z" fill="#b5622e" stroke="#1d1a16" stroke-width="4" stroke-linejoin="round"/><path d="M10 34c0-18 10-26 38-26s38 8 38 26z" fill="#d07a3c" stroke="#1d1a16" stroke-width="4" stroke-linejoin="round"/><path d="M24 12v60M72 12v60" stroke="#1d1a16" stroke-width="4"/><path d="M24 12v60M72 12v60" stroke="#f2c230" stroke-width="1.5"/><rect x="40" y="28" width="16" height="18" rx="3" fill="#f2c230" stroke="#1d1a16" stroke-width="3.5"/><circle cx="48" cy="37" r="2.5" fill="#1d1a16"/></svg>`;
const USD = `<i class="cur usd">$</i>`;
const TRY = `<i class="cur try">₺</i>`;

function icon(i: S.Item) {
  if (i.kind === 'korna') return HORN_SVG;
  if (i.kind === 'kavga') return i.id === 'none' ? '' : wIcon(i.id);
  const f = MANIFEST.items.ornaments[i.id];
  return f ? `<img alt="" src="${assetUrl(f)}">` : '';
}
const equipped = (i: S.Item) => (i.kind === 'sus' ? ORN : i.kind === 'kavga' ? WPN : S.horn()) === i.id;
function priceTag(i: S.Item, now: number) {
  const p = S.price(i, now);
  const old = p.off ? `<s>${i.tl ? '₺' + tl(i.tl) : '$' + i.usd}</s> ` : '';
  return old + (p.usd ? USD + tl(p.usd) : TRY + tl(p.tl));
}
function card(i: S.Item, now: number, big = false) {
  const c = career();
  const own = S.isOwned(i.id),
    on = equipped(i);
  const btn = own
    ? `<button class="sbtn ${on ? 'on' : ''}" data-tak="${i.id}" ${on ? 'disabled' : ''}>${esc(on ? U().takili : U().tak)}</button>`
    : `<button class="sbtn buy ${S.canBuy(c, i, now) ? '' : 'poor'}" data-al="${i.id}">${priceTag(i, now)}</button>`;
  const desc = i.kind === 'korna' ? DLG.shop.horns.find((h) => h.id === i.id)?.d : i.kind === 'kavga' ? weaponNote(i.id) : '';
  return `<div class="scard n-${i.n} ${own ? 'own' : ''} ${big ? 'big' : ''}">
    ${S.forSale(i) ? `<span class="rib">${esc(U().nadirlik[i.n] || '')}</span>` : ''}
    <div class="sic">${icon(i)}</div><b>${esc(i.t)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}
    ${i.kind === 'korna' ? `<button class="slisten" data-dinle="${i.id}">${esc(U().dinle)}</button>` : ''}${btn}</div>`;
}
function weaponNote(id: string) {
  const w = DLG.shop.weapons.find((x) => x.id === id);
  const oz = DLG.dovus && DLG.dovus.ozel && DLG.dovus.ozel[id];
  return (w && w.bonus ? `+%${Math.round(w.bonus * 100)} · ` : '') + (oz || '');
}

export function paintShop() {
  const c = career();
  const now = Date.now();
  const all = S.catalog().filter(S.forSale);
  const sahip = all.filter((i) => S.isOwned(i.id)).length;
  let body = '';
  if (tab === 'firsat') {
    const ready = S.chestReady(now);
    const d = S.dealId(now);
    const kur = c ? K.fx(c) : null;
    const step = ECO.magaza.kurAdim;
    body = `<div class="chest ${ready ? 'ready' : ''}" id="chest"><div class="chimg">${CHEST_SVG}</div><div><b>${esc(U().sandikBaslik)}</b><small>${esc(ready ? U().sandikNot : U().sandikYarin)}</small>
      <button class="sbtn buy" data-sandik ${ready ? '' : 'disabled'}>${esc(ready ? U().sandikAc : U().sandikYarin)}</button></div></div>
      <h4>${esc(U().firsatBaslik)}</h4>${d ? `<small class="shint">${esc(T(U().firsatNot, { indirim: ECO.magaza.firsatIndirim }))}</small><div class="sgrid one">${card(S.itemById(d)!, now, true)}</div>` : `<small class="shint">${esc(U().firsatYok)}</small>`}
      ${kur ? `<h4>${esc(U().kurBaslik)}</h4><small class="shint">${esc(T(U().kurNot, { kur: kur.alis.toFixed(2) }))}</small>
      <div class="kurrow"><button class="sbtn" data-kur="al" ${c!.kasa >= step * kur.alis ? '' : 'disabled'}>${esc(T(U().kurAl, { usd: step }))}</button><button class="sbtn" data-kur="sat" ${c!.dolar >= step ? '' : 'disabled'}>${esc(T(U().kurSat, { usd: step }))}</button></div>` : ''}`;
  } else {
    const order = { siradan: 0, nadir: 1, efsane: 2 } as Record<string, number>;
    const list = S.catalog(tab).sort(
      (a, b) => (S.forSale(a) ? 1 : 0) - (S.forSale(b) ? 1 : 0) || order[a.n] - order[b.n] || (a.tl || a.usd! * 1000) - (b.tl || b.usd! * 1000),
    );
    const title = tab === 'sus' ? DLG.shop.ornTitle : tab === 'kavga' ? DLG.shop.wpnTitle : DLG.shop.hornTitle;
    body = `<small class="shint">${esc(title)}</small><div class="sgrid">${list.map((i) => card(i, now)).join('')}</div>`;
  }
  const tabs = (['firsat', 'sus', 'kavga', 'korna'] as Tab[])
    .map((t) => `<button data-tab="${t}" aria-pressed="${t === tab}">${esc(U().sekmeler[t])}${t === 'firsat' && S.chestReady(now) ? '<em></em>' : ''}</button>`)
    .join('');
  $('shopBody').innerHTML = `<div class="wallet"><span title="${esc(U().kasa)}">${TRY}<b>${tl(c ? c.kasa : 0)}</b></span><span title="${esc(U().dolar)}">${USD}<b>${tl(c ? c.dolar : 0)}</b></span>
    <small>${esc(T(U().koleksiyon, { sahip, toplam: all.length }))}</small></div>
    <small class="shint">${esc(DLG.shop.note)}</small><div class="stabs">${tabs}</div><div class="spage">${body}</div>`;
}

function equip(i: S.Item) {
  if (i.kind === 'sus') setOrn(i.id);
  else if (i.kind === 'kavga') setWpn(i.id);
  else {
    S.setHorn(i.id);
    hornSfx(i.id);
  }
}

function onClick(e: Event) {
  const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  if (!b || b.disabled) return;
  const c = career();
  const now = Date.now();
  const d = b.dataset;
  if (d.tab) tab = d.tab as Tab;
  else if (d.dinle) hornSfx(d.dinle);
  else if (d.tak) {
    const i = S.itemById(d.tak);
    if (i && S.isOwned(i.id)) equip(i);
  } else if (d.al && c) {
    const i = S.itemById(d.al)!;
    if (S.buy(c, i, now)) {
      saveCareer();
      equip(i);
      track('satinAlma');
      sfx('para');
      toast(T(rnd(U().aldinListe), { esya: i.t }));
      pop(b);
    } else {
      sfx('kotu');
      toast(rnd(U().yetmezListe), true);
      b.classList.remove('nope');
      void b.offsetWidth;
      b.classList.add('nope');
      return;
    }
  } else if (d.sandik !== undefined && c) {
    const box = $('chest');
    box.classList.add('opening');
    sfx('korna');
    setTimeout(() => {
      const r = S.openChest(c, now, Math.random);
      if (!r) return;
      saveCareer();
      sfx('para');
      const it = r.id ? S.itemById(r.id) : null;
      toast(
        r.tur === 'esya' ? T(U().sandikEsya, { esya: it ? it.t : '' }) : T(r.tur === 'usd' ? U().sandikUSD : U().sandikTL, { tutar: tl(r.tutar!) }),
      );
      paintShop();
    }, 700);
    return;
  } else if (d.kur && c) {
    const step = ECO.magaza.kurAdim;
    if (d.kur === 'al') K.buyDollars(c, step);
    else K.sellDollars(c, step);
    saveCareer();
    sfx('para');
  } else return;
  paintShop();
}
function pop(b: HTMLElement) {
  const r = b.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'spop';
  el.style.left = r.left + r.width / 2 + 'px';
  el.style.top = r.top + 'px';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 700);
}

/** hızlı gün sonunda kârın bir kısmı kariyer kasasına kumbara olarak düşer */
export function piggyBank(kar: number): number {
  const c = career();
  if (!c || kar <= 0) return 0;
  const t = Math.round(kar * ECO.magaza.hizliPay);
  c.kasa += t;
  saveCareer();
  return t;
}

export function initShop() {
  $('shopBody').addEventListener('click', onClick);
}

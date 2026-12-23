// <auto-imports>
import { DLG } from '../sim/content';
import { ST, tutar } from './sahne';
import { G } from '../sim/state';
import { T, dist, esc, rnd } from '../sim/util';
import { rescue } from './ads';
import { ask, closePanel, openPanel, setCast, ui } from './comic';
import { baseVars, interrogate, rollEnemyWeapon, sayL } from './engine';
import { burstSVG, charImg, face } from './portraits';
import { fight } from '../fight/fight';
import { endGame } from '../ui/endscreen';
import { toast, updHud } from '../ui/hud';
import { clearChases, onPlayer, startChase } from '../sim/ai';
import { inHome } from '../sim/game';
import { LOOK } from '../sim/passengers';
import type { Vars } from '../sim/types';
import { juice } from '../ui/juice';
import { creditChasers } from '../sim/room';
import { kasa, ozet } from '../sim/fis';
import { sigorta } from '../sim/karar';
// </auto-imports>
/* ================= TAG’Cİ SAHNELERİ ================= */
/* ---- Tag sürücüsü taksicilere yakalandı ---- */
export async function tagVsTaxi(n) {
  const S = DLG.tagTaxi,
    O = S.outcomes,
    P = G.player,
    p = P.carry,
    v = baseVars(p),
    EW = rollEnemyWeapon();
  v.kesen = n > 1 ? T(ST().onunuKestiler, { n }) : ST().onunuKesti;
  const cast = [
    { svg: face({ ...LOOK.taxi1, weapon: EW ? EW.id : null }, 'angry'), name: n > 1 ? DLG.sahne.ad.taksiciler : DLG.sahne.ad.taksici },
    { svg: face(LOOK.tag, 'nervous'), name: DLG.sahne.ad.sen },
  ];
  if (p) cast.push({ svg: face(p.look, 'shock'), name: DLG.sahne.ad.yolcu });
  openPanel('taxi', T(S.caption, v), cast, true);
  const B = p ? S.withPax : S.noPax;
  const res = await interrogate({
    speaker: S.speaker,
    react: S.react,
    start: S.start + S.perExtra * (n - 1),
    nodes: B.nodes,
    relLines: B.relLines,
    v,
    ctx: p ? { name: p.look.name, fem: p.look.fem } : {},
  });
  const chasers = G.ents.filter((e) => onPlayer(e) && e.kind === 'taxi');
  if (res === 'escape') {
    juice('kactin');
    for (const e of chasers) e.stun = 1.8;
    G.invuln = 2.6;
    await sayL(O.escape, v);
    closePanel();
    toast(ST().kactin, true);
    return;
  }
  if (res === 'pass') {
    juice('yuttular');
    ozet('polisAtlat');
    ui.panel.className = 'panel taxi';
    setCast([
      { svg: face(LOOK.taxi1, 'smile'), name: DLG.sahne.ad.taksici },
      { svg: face(LOOK.tag, 'smile'), name: DLG.sahne.ad.sen },
    ]);
    await sayL(O.pass, v);
    clearChases();
    G.invuln = 2.5;
    closePanel();
    toast(ST().inandi);
    return;
  }
  if (res === 'pretext') await sayL(O.pretext, v);
  const home = inHome();
  const r = await fight(
    n,
    [LOOK.taxi1, LOOK.taxi2, LOOK.taxi3],
    LOOK.tag,
    DLG.sahne.ad.taksici,
    home ? { bonus: 0.25, ally: LOOK.komsu, note: O.homeNote, enemyWeapon: EW } : { enemyWeapon: EW },
  );
  const fv: Vars = { ...v, hız: r.rate.toFixed(1).replace('.', ','), şans: Math.round(r.ch * 100), vurus: r.hits, savus: r.parries || 0 };
  if (r.win) {
    ui.panel.className = 'panel taxi';
    setCast([
      { svg: face(LOOK.tag, 'smile'), name: DLG.sahne.ad.sen },
      { svg: face(LOOK.taxi1, 'hurt'), name: n > 1 ? DLG.sahne.ad.taksiciler : DLG.sahne.ad.taksici },
    ]);
    await sayL(O.win, fv);
    for (const e of chasers) e.stun = 3;
    clearChases();
    G.invuln = 3;
    closePanel();
    toast(ST().kurtuldun);
    return;
  }
  ui.cast.innerHTML = burstSVG();
  const loss = p ? p.fare : tutar('bosDayak');
  fv.kayıp = loss;
  await sayL(p ? O.loseWithPax : O.loseNoPax, fv);
  if (EW && EW.id === 'haydar') {
    setCast([
      { svg: face({ ...LOOK.taxi1, weapon: 'haydar' }, 'smile'), name: DLG.sahne.ad.taksici },
      { svg: face(LOOK.tag, 'hurt'), name: DLG.sahne.ad.sen },
    ]);
    await sayL(O.haydar, fv);
  }
  setCast([{ svg: face(LOOK.tag, 'hurt'), name: DLG.sahne.ad.sen }]);
  if (p) {
    G.pax = G.pax.filter((q) => q !== p);
    P.carry = null;
  }
  kasa('ceza', -loss);
  creditChasers(chasers);
  await sayL(p ? O.summaryWithPax : O.summaryNoPax, fv);
  clearChases();
  G.invuln = 3;
  closePanel();
}
/* ---- Tag sürücüsü polise yakalandı: çapraz sorgu + avukat ---- */
export async function tagVsPolice(sivil) {
  const S = DLG.tagPolice,
    O = S.outcomes,
    P = G.player,
    p = P.carry,
    v = baseVars(p);
  v.polis = sivil ? S.speakerSivil : S.speaker;
  const castBase = (m) => {
    const c = [
      { svg: face(LOOK.police, 'neutral'), name: v.polis },
      { svg: face(LOOK.tag, m), name: DLG.sahne.ad.sen },
    ];
    if (p) c.push({ svg: face(p.look, 'nervous'), name: DLG.sahne.ad.yolcu });
    return c;
  };
  // okutulan eşya yüzünden takip (sim/mikro.ts): sorular kayıp eşya üstüne
  const E = G.suc === 'esya' ? DLG.taxiPolice.esya : null;
  G.suc = null;
  openPanel('police', T(E ? E.caption : sivil ? S.captionSivil : S.caption, v), castBase('nervous'), true);
  const B = E ? { nodes: E.nodes, relLines: undefined } : p ? S.withPax : S.noPax;
  const res = await interrogate({
    speaker: '{polis}',
    react: S.react,
    start: S.start,
    nodes: B.nodes,
    relLines: B.relLines,
    v,
    ctx: p ? { name: p.look.name, fem: p.look.fem } : {},
  });
  if (res === 'pass') {
    juice('yuttular');
    setCast([
      { svg: face(LOOK.police, 'neutral'), name: v.polis },
      { svg: face(LOOK.tag, 'smile'), name: DLG.sahne.ad.sen },
    ]);
    await sayL(E ? E.outcomes.pass : O.pass, v);
    clearChases();
    G.invuln = 3;
    closePanel();
    toast(ST().serbest);
    return;
  }
  ui.meter.hidden = true;
  if (res === 'pretext') {
    setCast(castBase('shock'));
    if (E) await sayL(E.outcomes.pretext, v);
    else {
      await sayL(O.pretext, { ...v, bahane: rnd(DLG.pretexts) });
      await sayL(O.pretextReply, v);
    }
  }
  // günün kararı: avukat sigortası ilk bağlanmayı küçük cezayla kapatır
  const ceza = sigorta();
  if (ceza) {
    const K = DLG.gununKarari;
    setCast([
      { svg: charImg('avukat', 'smile'), name: K.sigorta[0] },
      { svg: face(LOOK.police, 'neutral'), name: v.polis },
      { svg: face(LOOK.tag, 'smile'), name: DLG.sahne.ad.sen },
    ]);
    await sayL(K.sigorta, v);
    kasa('ceza', -ceza);
    clearChases();
    G.invuln = 3;
    closePanel();
    toast(T(K.sigortaToast, { ceza }));
    updHud();
    return;
  }
  const L = S.lawyer;
  const son = await rescue('lawyer', L, v, () => castBase('nervous'));
  if (son) {
    if (son === 'temiz') {
      kasa('masraf', -L.fee);
      toast(T(L.feeToast, { ücret: L.fee }));
    }
    clearChases();
    G.invuln = 3;
    closePanel();
    updHud();
    return;
  }
  ui.cast.innerHTML = `<div class="stamp">${esc(O.stamp)}</div>`;
  await sayL(O.final, v, DLG.sahne.sonuc);
  ui.comic.hidden = true;
  endGame('baglandi');
}
/* ---- Tag: gizli taksici yolcu ---- */
export async function stingDialog(p) {
  const S = DLG.sting,
    P = G.player,
    v = baseVars(p);
  openPanel('fight', S.caption, [
    { svg: face(LOOK.tag, 'shock'), name: DLG.sahne.ad.sen },
    { svg: face(p.look, 'angry'), name: DLG.sahne.ad.yolcu },
  ]);
  const o = await ask(S.line[0], S.line[1], [
    { t: S.run, k: 'run' },
    { t: S.beg, k: 'beg' },
  ]);
  G.pax = G.pax.filter((q) => q !== p);
  P.carry = null;
  const near = G.ents
    .filter((e) => e.kind === 'taxi' && !e.isPlayer && !e.carry)
    .sort((a, b) => dist(a, P) - dist(b, P))
    .slice(0, 3);
  if (o.k === 'beg' && Math.random() < S.begChance) {
    await sayL(S.begOk, v);
    closePanel();
    toast(ST().gizliBirakti, true);
    return;
  }
  await sayL(o.k === 'beg' ? S.begNo : S.runLine, v);
  for (const e of near) startChase(e, P);
  G.invuln = 1.2;
  closePanel();
  toast(ST().gizliCagirdi, true);
}

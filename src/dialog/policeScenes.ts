// <auto-imports>
import { DLG, ECO } from '../sim/content';
import { G } from '../sim/state';
import { T, clamp, rnd, shuffle } from '../sim/util';
import { ask, closePanel, openPanel, say, setCast, ui } from './comic';
import { baseVars, sayL } from './engine';
import { burstSVG, face } from './portraits';
import { DAT, DISTS } from '../sim/grid';
import { toast } from '../ui/hud';
import { fx } from '../sim/game';
import { LOOK } from '../sim/passengers';
import { juice } from '../ui/juice';
import { releaseStop, seatCaught } from '../sim/room';
import type { Ent } from '../sim/types';
import { kasa } from '../sim/fis';
// </auto-imports>
/* ================= POLİS SAHNELERİ (yalnız odada; oyuncu polis) =================
   Metinler data/dialoglar.json → oda.polis, sayılar ekonomi.json → oda.polis. */
const PZ = () => ECO.oda.polis;
const earn = (n: number) => {
  kasa(n >= 0 ? 'bahsis' : 'ceza', n);
  fx(G.player.x, G.player.y, (n >= 0 ? '+₺' : '−₺') + Math.abs(n), n >= 0 ? '#2f9e44' : '#d6402b');
};

/** Tag aracını kenara çektin: sorgula, sonra bağla / ceza yaz / bırak */
export async function policeStop(t: Ent) {
  const S = DLG.oda.polis.stop,
    p = t.carry,
    real = !t.innocent,
    v = baseVars(p);
  if (p) {
    const w = rnd(DISTS.filter((d) => d !== p.dest));
    v.yerDat = DAT[w] || w;
  }
  const cast = (m: string, pm = 'nervous') => {
    const c = [
      { svg: face(LOOK.police, 'neutral'), name: S.speaker },
      { svg: face(LOOK.tagNpc, m), name: t.seat ? t.seat.ad : S.surucu },
    ];
    if (p) c.push({ svg: face(p.look, pm), name: p.look.name });
    return c;
  };
  openPanel('police', T(S.caption, v), cast('nervous'));
  let sure = S.start;
  const setSure = (x: number) => {
    sure = clamp(x, 0, 1);
    ui.meter.hidden = false;
    ui.meter.querySelector('span').textContent = S.meter;
    ui.bar.style.width = Math.round(sure * 100) + '%';
  };
  setSure(sure);
  const asked = new Set<string>();
  for (let round = 0; round < 3; round++) {
    const left = S.pool.filter((q) => !asked.has(q.t));
    if (!left.length) break;
    const opts: any[] = shuffle(left)
      .slice(0, 3)
      .map((q) => ({ t: T(q.t, v), q }));
    opts.push({ t: S.done, decide: true });
    const o = await ask(S.speaker, round === 0 ? S.open : S.again, opts);
    if (o.decide) break;
    asked.add(o.q.t);
    for (const l of real ? o.q.real : o.q.innocent) await sayL(l, v);
    setSure(sure + (real ? o.q.dReal : o.q.dInnocent));
  }
  const D = S.decisions;
  const d = await ask(S.speaker, T(S.decide, { eminlik: Math.round(sure * 100) }), [
    { t: D.bagla, k: 'bagla' },
    { t: D.ceza, k: 'ceza' },
    { t: D.birak, k: 'birak' },
  ]);
  ui.meter.hidden = true;
  const O = S.sonuc,
    TT = S.toast;
  if (d.k === 'bagla') {
    if (real) {
      ui.cast.innerHTML = burstSVG();
      await sayL(O.baglaReal, v);
      earn(PZ().baglaOdul);
      juice('teslim');
      seatCaught(t, 'bagli');
      closePanel();
      toast(T(TT.baglaReal, { odul: PZ().baglaOdul }));
      return;
    }
    setCast(cast('angry', 'angry'));
    await sayL(O.baglaInnocent, v);
    earn(-PZ().yanlisCeza);
    juice('sikayet');
    releaseStop(t);
    closePanel();
    toast(T(TT.baglaInnocent, { ceza: PZ().yanlisCeza }), true);
    return;
  }
  if (d.k === 'ceza') {
    if (real) {
      await sayL(O.cezaReal, v);
      earn(PZ().cezaOdul);
      if (t.seat) t.seat.para -= PZ().cezaOdul;
      releaseStop(t);
      closePanel();
      toast(T(TT.cezaReal, { odul: PZ().cezaOdul }));
      return;
    }
    setCast(cast('angry'));
    await sayL(O.cezaInnocent, v);
    earn(-Math.round(PZ().yanlisCeza / 2));
    releaseStop(t);
    closePanel();
    toast(T(TT.cezaInnocent, { ceza: Math.round(PZ().yanlisCeza / 2) }), true);
    return;
  }
  setCast(cast('smile', 'smile'));
  await sayL(O.birak, v);
  releaseStop(t);
  closePanel();
  toast(TT.birak);
}

/** kavgaya karışmış taksiciyi durdurdun: gözaltı ya da uyarı */
export async function policeArrest(t: Ent) {
  const S = DLG.oda.polis.arrest,
    v = baseVars(null);
  const nm = t.seat ? t.seat.ad : S.surucu;
  const cast = (m: string) => [
    { svg: face(LOOK.police, 'neutral'), name: S.speaker },
    { svg: face(LOOK.taxi1, m), name: nm },
  ];
  openPanel('police', T(S.caption, v), cast('angry'));
  await say(S.speaker, S.open);
  await sayL(rnd(S.lines), v);
  const d = await ask(S.speaker, S.decide, [
    { t: S.decisions.gozalti, k: 'gozalti' },
    { t: S.decisions.uyar, k: 'uyar' },
  ]);
  if (d.k === 'gozalti') {
    setCast(cast('hurt'));
    await sayL(S.sonuc.gozalti, v);
    earn(PZ().gozaltiOdul);
    juice('teslim');
    t.kavgaT = 0;
    seatCaught(t, 'hapis');
    closePanel();
    toast(T(S.toast.gozalti, { odul: PZ().gozaltiOdul }));
    return;
  }
  setCast(cast('smile'));
  await sayL(S.sonuc.uyar, v);
  t.kavgaT = 0;
  releaseStop(t);
  closePanel();
  toast(S.toast.uyar);
}

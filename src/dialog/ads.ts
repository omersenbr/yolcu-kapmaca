// <auto-imports>
import { DLG } from '../sim/content';
import { $ } from '../core/dom';
import { G, oturum } from '../sim/state';
import { T } from '../sim/util';
import { kasa } from '../sim/fis';
import { odulluReklam } from './adProvider';
import { tutar } from './sahne';
import { buttons, setBubble, setCast, ui } from './comic';
import { sayL } from './engine';
import { charImg } from './portraits';
import { toast } from '../ui/hud';
// </auto-imports>
/* ================= ÖDÜLLÜ REKLAM: telsiz istihbaratı, benzin kartı, avukat/torpil son şans ================= */
export async function hudAd(kind) {
  if (!G || G.over || G.busy || G.paused) return;
  if (kind === 'intel' && G.intelT > 0) return;
  if (kind === 'fuel' && G.freeFuel > 0) return;
  const was = G.paused;
  G.paused = true;
  $('adOv').hidden = false;
  const izlendi = await playAd($('adCard'));
  $('adOv').hidden = true;
  G.paused = was;
  if (!izlendi) return toast(DLG.ads.olmadi, true);
  if (kind === 'intel') {
    G.intelT = 60;
    $('intelBtn').classList.add('on');
    toast(DLG.intel.active);
  } else {
    G.freeFuel = 60;
    $('fuelBtn').classList.add('on');
    toast(DLG.fuel.active);
  }
}

/** ödüllü reklam gösterir (sağlayıcı: adProvider.ts). true: sonuna kadar izlendi. */
export function playAd(target): Promise<boolean> {
  const canli = oturum();
  // reklam sürerken oyun bitti ya da değişti: sonuç yeni oyuna işlenmez (söz hiç çözülmez)
  return new Promise((res) => odulluReklam(target).then((ok) => canli() && res(ok)));
}
/** son şans. Reklamı izleyen kaybetmez: avukat/torpil tutmazsa araç bağlanmaz, nezaret olmaz; yalnız küçük ceza kesilir.
 *  temiz: kurtuldu (bedeli çağıranda: avukat ücreti, torpil borcu); ceza: ceza kesildi, ek bedel yok; false: istemedi */
export async function rescue(kind, R, v, castBack): Promise<false | 'temiz' | 'ceza'> {
  if (G.adUsed[kind]) return false;
  setBubble('', R.prompt);
  for (;;) {
    const o = await buttons([
      { t: R.offer, go: true, k: 'ad' },
      { t: R.skip, k: 'no' },
    ]);
    if (o.k !== 'ad') return false;
    ui.meter.hidden = true;
    ui.answers.innerHTML = '';
    ui.bubble.hidden = true;
    if (await playAd(ui.cast)) break;
    // reklam açılmadı ya da yarıda kaldı: hak harcanmaz, yeniden sorulur
    ui.bubble.hidden = false;
    setCast(castBack());
    setBubble('', DLG.ads.olmadi);
  }
  G.adUsed[kind] = true;
  ui.bubble.hidden = false;
  setCast([
    ...castBack(),
    {
      svg: charImg(kind === 'lawyer' ? 'avukat' : 'patron', 'smile'),
      name: kind === 'lawyer' ? DLG.sahne.ad.avukat : v.torpil || DLG.sahne.ad.patron,
    },
  ]);
  await sayL(R.intro, v);
  await sayL(R.call, v);
  if (Math.random() < R.chance) {
    await sayL(R.success, v);
    return 'temiz';
  }
  if (kind === 'lawyer') setCast([...castBack(), { svg: charImg('avukat', 'nervous'), name: DLG.sahne.ad.avukat }]);
  await sayL(R.fail, v);
  if (G.proto) return false; // prototipte şans kaybedilebiliyordu
  const ceza = tutar(kind === 'lawyer' ? 'avukatCeza' : 'torpilCeza');
  await sayL(R.failSon, { ...v, ceza });
  kasa('ceza', -ceza);
  toast(T(R.cezaToast, { ceza }), true);
  return 'ceza';
}

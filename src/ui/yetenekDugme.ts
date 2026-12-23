/* ================= ROL YETENEĞİ DÜĞMESİ: bekleme sayacı, işe yarayacağı an yanma, ilk kullanım ipucu =================
   Kurallar sim/yetenek.ts, metinler dialoglar.json → yetenek (ipucu rol başına bir kez: yk-ipucu-yetenek-<rol>). */
import { $ } from '../core/dom';
import { DLG } from '../sim/content';
import { G } from '../sim/state';
import { load, save } from '../sim/storage';
import { yetenekIseYarar, yetenekSuren } from '../sim/yetenek';

const ARALIK = 0.25; // sn: koşul bütün araçları taradığı için her karede bakılmaz
const TIP_SN = 7;
const anahtar = (r: string) => 'yk-ipucu-yetenek-' + r;
let bakis = -1,
  oturumNo = -1,
  yarar = false,
  tipBitis = 0;

export function ipucuSifirla() {
  for (const r of ['taxi', 'tag', 'police']) save(anahtar(r), '0');
}
export function yetenekKare() {
  if (G.proto) return;
  const b = $('yetBtn'),
    suren = yetenekSuren(),
    hazir = !(G.yetenekCD > 0);
  if (oturumNo !== G.sessionId || G.clock - bakis >= ARALIK) {
    oturumNo = G.sessionId;
    bakis = G.clock;
    yarar = hazir && yetenekIseYarar();
  }
  const yanar = hazir && yarar;
  b.disabled = !hazir && !suren;
  b.classList.toggle('acik', suren > 0);
  // hazır ama işe yaramıyor: gri durur, basılınca nedenini yine söyler
  b.classList.toggle('sonuk', hazir && !yarar);
  b.classList.toggle('yanar', yanar);
  $('yetLbl').textContent = G.yetenekCD > 0 ? Math.ceil(suren || G.yetenekCD) + ' sn' : DLG.yetenek[G.role].dugme;
  const tip = $('yetTip');
  if (!tip.hidden) {
    if (G.clock > tipBitis || !hazir || G.busy) tip.hidden = true;
  } else if (
    yanar &&
    !G.busy &&
    $('tutor').hidden &&
    $('countdown').hidden &&
    load('yk-ogretici', '1') !== '0' &&
    load(anahtar(G.role), '0') !== '1'
  ) {
    save(anahtar(G.role), '1');
    tip.textContent = DLG.yetenek[G.role].ipucu;
    tip.hidden = false;
    tipBitis = G.clock + TIP_SN;
  }
}
